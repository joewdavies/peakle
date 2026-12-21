import { ActionIcon } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconMaximize,
  IconMinimize,
  IconMinus,
  IconPlus,
  IconRefresh,
} from '@tabler/icons-react';
import {
  announce,
  Crosshair,
  useLanguage,
  useMapCrosshair,
} from '@joewdavies/minigame-kit';
import { geoPath } from 'd3-geo';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { distanceKm, winRadiusKm, type Clues } from '../lib/rules';
import type { CountryData, LatLon, Surroundings } from '../lib/types';
import {
  arrange,
  BUTTON_GUTTER,
  frameFor,
  imageBox,
  locate,
  project,
  TAP_SLACK,
} from './layout';
import { appearsAt, townName, visibleTowns, type Town } from './towns';
import { clampView, HOME, toDrawing, zoomAt, type View } from './view';

/** Half the 3D model's square, and the length of a degree of latitude. */
const HALF_KM = 10;
const KM_A_DEGREE = 111.19;

/** A press that moves further than this is a drag, not a tap. */
const DRAG_PX = 8;

export type Tap = LatLon & { correct: boolean };

type Props = {
  data: CountryData;
  /** The country's name in the player's language. */
  country: string;
  taps: Tap[];
  /** Placed but not yet guessed. */
  pin?: LatLon | null;
  clues: Clues;
  /** Game over: show the summit, and stop taking taps. */
  result?: boolean;
  onTap?: (place: LatLon) => void;
};

export function PeakMap({
  data,
  country,
  taps,
  pin,
  clues,
  result,
  onTap,
}: Props) {
  const { t, language } = useLanguage();
  const id = useId().replace(/:/g, '');
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<View>(HOME);
  // Not the browser's own full screen, which iPhones only allow for video.
  const [full, setFull] = useState(false);
  const playing = !result && !!onTap;
  // Playing, the map is the board; at the end it can still be explored.
  const zoomable = playing || !!result;
  const [names, setNames] = useState<{
    towns: Town[];
    around: Surroundings['places'];
  }>({ towns: [], around: [] });

  useEffect(() => {
    if (!result) return;
    let gone = false;
    const get = <T,>(path: string, none: T): Promise<T> =>
      fetch(`${import.meta.env.BASE_URL}data/${path}/${data.code}.json`)
        .then((response) => (response.ok ? response.json() : none))
        .catch(() => none);
    Promise.all([
      get<Town[]>('towns', []),
      get<Partial<Surroundings>>('terrain', {}),
    ]).then(
      ([towns, around]) =>
        !gone && setNames({ towns, around: around.places ?? [] }),
    );
    return () => {
      gone = true;
    };
  }, [result, data.code]);

  useEffect(() => {
    const element = box.current!;
    const observer = new ResizeObserver(() => {
      setSize({ width: element.clientWidth, height: element.clientHeight });
      setView(HOME);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(
    () =>
      width && height
        ? arrange(data.frames, width - (result ? 0 : BUTTON_GUTTER), height)
        : [],
    [data, width, height, result],
  );
  const shapes = useMemo(
    () =>
      layout.map((placed) => {
        const path = geoPath(placed.projection);
        return {
          placed,
          outline: path(placed.frame.outline) ?? '',
          rivers: path(placed.frame.rivers) ?? '',
          image: imageBox(placed),
        };
      }),
    [layout],
  );

  /** A screen point of the map, placed if it is somewhere to guess. */
  const choose = (screen: [number, number]) => {
    const at = locate(layout, toDrawing(view, screen), TAP_SLACK / view.k);
    // A winning tap counts even just outside a coarse border.
    const wins =
      at &&
      distanceKm(at, data.summit) <=
        winRadiusKm(data.frames[data.frames.length - 1]!);
    if (at && (at.onLand || wins)) {
      onTap?.({ lat: at.lat, lon: at.lon });
      announce(`${t('Pin placed')}: ${describe(...screen)}.`);
      return;
    }
    // One id, so repeated taps do not pile up toasts over the map.
    notifications.show({
      id: 'outside',
      color: 'red',
      message: t('Tap inside the country.'),
    });
    announce(t('Tap inside the country.'));
  };

  /** Where a screen point is, in words. */
  const describe = (x: number, y: number) => {
    const drawing = toDrawing(view, [x, y]);
    const at = locate(layout, drawing, TAP_SLACK / view.k);
    if (!at) return t('outside the country');
    const { frame } = at.placed;
    const land = imageBox(at.placed);
    const third = (value: number) =>
      value < 1 / 3 ? 0 : value > 2 / 3 ? 2 : 1;
    const part = [
      ['north-west', 'north', 'north-east'],
      ['west', 'centre', 'east'],
      ['south-west', 'south', 'south-east'],
    ][third((drawing[1] - land.y) / land.height)]![
      third((drawing[0] - land.x) / land.width)
    ]!;
    return [
      frame.name?.[language],
      t(part),
      at.onLand ? null : t('outside the country'),
    ]
      .filter(Boolean)
      .join(', ');
  };

  const crosshair = useMapCrosshair({
    width,
    height,
    describe,
    onPlace: (x, y) => choose([x, y]),
  });

  const position = (event: { clientX: number; clientY: number }) => {
    const rect = svg.current!.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top] as [
      number,
      number,
    ];
  };
  const move = (next: View) => setView(clampView(next, width, height));
  const zoom = (factor: number) =>
    move(zoomAt(view, factor, width / 2, height / 2));

  // One finger taps or pans; two pinch.
  const pointers = useRef(new Map<number, [number, number]>());
  const gesture = useRef({ start: [0, 0] as [number, number], tap: false });

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // At the end, one finger scrolls the page; two zoom the map.
    if (
      !playing &&
      event.pointerType === 'touch' &&
      pointers.current.size === 0
    ) {
      pointers.current.set(event.pointerId, position(event));
      return;
    }
    svg.current!.setPointerCapture(event.pointerId);
    const at = position(event);
    gesture.current =
      pointers.current.size === 0
        ? { start: at, tap: true }
        : { ...gesture.current, tap: false };
    pointers.current.set(event.pointerId, at);
    crosshair.hide();
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const next = position(event);
    pointers.current.set(event.pointerId, next);
    const other = [...pointers.current].find(([p]) => p !== event.pointerId);
    if (other) {
      const [, fixed] = other;
      const before = Math.hypot(previous[0] - fixed[0], previous[1] - fixed[1]);
      const after = Math.hypot(next[0] - fixed[0], next[1] - fixed[1]);
      setView((current) => {
        const zoomed = zoomAt(
          current,
          before > 0 ? after / before : 1,
          (next[0] + fixed[0]) / 2,
          (next[1] + fixed[1]) / 2,
        );
        return clampView(
          {
            k: zoomed.k,
            x: zoomed.x + (next[0] - previous[0]) / 2,
            y: zoomed.y + (next[1] - previous[1]) / 2,
          },
          width,
          height,
        );
      });
      return;
    }
    if (!playing && !full && event.pointerType === 'touch') return;
    const { start } = gesture.current;
    if (Math.hypot(next[0] - start[0], next[1] - start[1]) > DRAG_PX) {
      gesture.current.tap = false;
    }
    if (!gesture.current.tap) {
      setView((current) =>
        clampView(
          {
            k: current.k,
            x: current.x + next[0] - previous[0],
            y: current.y + next[1] - previous[1],
          },
          width,
          height,
        ),
      );
    }
  };

  const onPointerUp = (event: React.PointerEvent) => {
    if (!pointers.current.delete(event.pointerId)) return;
    if (playing && event.type === 'pointerup' && gesture.current.tap) {
      gesture.current.tap = false;
      choose(position(event));
    }
  };

  useEffect(() => {
    const element = svg.current;
    if (!element || !zoomable) return;
    // Two fingers belong to the map, whatever else the page would do with them.
    const keep = (event: TouchEvent) => {
      if ((full || event.touches.length > 1) && event.cancelable)
        event.preventDefault();
    };
    element.addEventListener('touchstart', keep, { passive: false });
    element.addEventListener('touchmove', keep, { passive: false });
    // Not passive, so the page does not scroll while zooming.
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const [x, y] = position(event);
      setView((current) =>
        clampView(
          zoomAt(current, Math.exp(-event.deltaY / 400), x, y),
          width,
          height,
        ),
      );
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('touchstart', keep);
      element.removeEventListener('touchmove', keep);
    };
  }, [zoomable, width, height, full]);

  useEffect(() => {
    if (!full) return;
    const root = document.documentElement;
    const { overflow } = root.style;
    root.style.overflow = 'hidden';
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFull(false);
    };
    window.addEventListener('keydown', onEscape);
    return () => {
      root.style.overflow = overflow;
      window.removeEventListener('keydown', onEscape);
    };
  }, [full]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === '+' || event.key === '=') zoom(1.6);
    else if (event.key === '-') zoom(1 / 1.6);
    else if (event.key === '0') setView(HOME);
    else crosshair.onKeyDown(event);
  };

  // A new layer of clue draws the eye, as the kit's clues do.
  const shown = [clues.rivers && 'rivers', clues.relief && 'relief']
    .filter(Boolean)
    .join(' ');
  const [first] = useState(shown);
  const fresh = !result && shown !== first;

  const summit = layout.length ? project(layout, data.summit) : null;
  const holder = layout[layout.length - 1];
  const unscale = `scale(${1 / view.k})`;

  // Names of the biggest towns, more of them the closer the map is zoomed.
  const named = useMemo(() => {
    if (!result || !layout.length) return [];
    // The places around the summit are on the 3D model's square, 20 km across.
    const { lat: south, lon: west } = data.summit;
    const nearby = names.around.map(
      ({ names: name, at, peak }): [Town, number] => [
        [
          south - (at[1] * HALF_KM) / KM_A_DEGREE,
          west +
            (at[0] * HALF_KM) /
              (KM_A_DEGREE * Math.cos((south * Math.PI) / 180)),
          name.en,
          name.es,
          name.fr,
          name.de,
        ],
        peak ? 4 : 3,
      ],
    );
    const known = new Set(names.towns.map((town) => town[2]));
    const all: [Town, number][] = [
      ...names.towns.map((town, i): [Town, number] => [town, appearsAt(i)]),
      ...nearby.filter(([town]) => !known.has(town[2])),
    ];
    const placed = all.flatMap(([town, from]) => {
      const [lat, lon] = town;
      const at = project(layout, { lat, lon });
      const { box: area } = frameFor(layout, { lat, lon });
      const inside =
        at[0] >= area.x &&
        at[0] <= area.x + area.width &&
        at[1] >= area.y &&
        at[1] <= area.y + area.height;
      return inside ? [{ at, name: townName(town, language), from }] : [];
    });
    const avoid = [...taps, ...(summit ? [data.summit] : [])].flatMap(
      (spot): [number, number][] => {
        const [x, y] = project(layout, spot);
        const at: [number, number] = [view.k * x + view.x, view.k * y + view.y];
        // The summit's spike stands 46 pixels tall above it.
        return spot === data.summit
          ? [at, [at[0], at[1] - 16], [at[0], at[1] - 32]]
          : [at];
      },
    );
    return visibleTowns(placed, view, width, height, avoid);
  }, [
    result,
    names,
    layout,
    language,
    view,
    width,
    height,
    taps,
    data,
    summit,
  ]);

  const label = result
    ? `${t('Map showing the highest point and your guesses:')} ${country}`
    : `${t('Map of')} ${country}. ${t('Use the arrow keys to move the crosshair and Enter to place the pin.')}`;

  const button = (name: string, icon: React.ReactNode, run: () => void) => (
    <ActionIcon size="lg" variant="default" aria-label={t(name)} onClick={run}>
      {icon}
    </ActionIcon>
  );

  return (
    <div
      className={`${result ? 'peak-map peak-map-result' : 'peak-map'}${full ? ' peak-map-full' : ''}`}
      {...(full && {
        role: 'dialog',
        'aria-modal': true,
        'aria-label': t('Full screen map'),
      })}
      ref={box}
      data-testid="map"
      data-clues={shown}
    >
      {fresh && <div key={shown} className="peak-pulse new-clue" />}
      <svg
        ref={svg}
        width={width}
        height={height}
        role={playing ? 'application' : 'img'}
        aria-label={label}
        tabIndex={playing ? 0 : undefined}
        {...(playing && { onKeyDown, onBlur: crosshair.hide })}
        {...(zoomable && {
          onPointerDown,
          onPointerMove,
          onPointerUp,
          onPointerCancel: onPointerUp,
        })}
      >
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          {shapes.map(({ placed, outline, rivers, image }) => {
            const { frame, box: area } = placed;
            const clip = `${id}-${frame.id}`;
            return (
              <g key={frame.id} data-frame={frame.id}>
                {frame.name && (
                  <>
                    <rect
                      className="peak-inset"
                      x={area.x + 2}
                      y={area.y + 2}
                      width={area.width - 4}
                      height={area.height - 4}
                      rx={4}
                    />
                    <text
                      className="peak-inset-name"
                      x={area.x + area.width / 2}
                      y={area.y + 16}
                    >
                      {frame.name[language]}
                    </text>
                  </>
                )}
                <clipPath id={clip}>
                  <path d={outline} />
                </clipPath>
                <path className="peak-land" d={outline} />
                {(clues.relief || result) && (
                  <image
                    className="peak-relief"
                    href={`${import.meta.env.BASE_URL}data/${frame.relief}`}
                    {...image}
                    preserveAspectRatio="none"
                    clipPath={`url(#${clip})`}
                  />
                )}
                <path className="peak-coast" d={outline} />
                {(clues.rivers || result) && (
                  <path
                    className="peak-rivers"
                    d={rivers}
                    clipPath={`url(#${clip})`}
                  />
                )}
              </g>
            );
          })}

          {result && summit && holder && (
            <circle
              className="peak-radius"
              cx={summit[0]}
              cy={summit[1]}
              r={winRadiusKm(holder.frame) * holder.scale}
            />
          )}

          {named.map(({ x, y, name, flip }) => (
            <g
              key={name}
              className="peak-town"
              transform={`translate(${x},${y}) ${unscale}`}
            >
              <circle r={2.5} />
              <text
                x={flip ? -6 : 6}
                dy="0.35em"
                textAnchor={flip ? 'end' : 'start'}
              >
                {name}
              </text>
            </g>
          ))}

          {layout.length > 0 &&
            taps.map((tap, i) => {
              const [x, y] = project(layout, tap);
              return (
                <g
                  key={i}
                  className={
                    tap.correct ? 'peak-marker correct' : 'peak-marker'
                  }
                  transform={`translate(${x},${y}) ${unscale}`}
                  data-testid="marker"
                >
                  <circle r={9} />
                  <text dy="0.35em">{i + 1}</text>
                </g>
              );
            })}

          {playing && pin && layout.length > 0 && (
            <g
              className="peak-pin"
              transform={`translate(${project(layout, pin).join(',')}) ${unscale}`}
              data-testid="pin"
            >
              <path d="M0,0C-3,-7 -9,-10 -9,-17a9,9 0 1 1 18,0C9,-10 3,-7 0,0Z" />
              <circle cy={-17} r={3} />
            </g>
          )}

          {result && summit && (
            <g
              transform={`translate(${summit[0]},${summit[1]}) ${unscale}`}
              data-testid="spike"
            >
              <g className="peak-spike">
                <path className="peak-spike-lit" d="M-10,0L0,-46L0,5Z" />
                <path className="peak-spike-shade" d="M0,-46L10,0L0,5Z" />
              </g>
            </g>
          )}
        </g>
        {playing && crosshair.position && <Crosshair {...crosshair.position} />}
      </svg>
      {zoomable && (
        <ActionIcon.Group orientation="vertical" className="peak-buttons">
          {button('Zoom in', <IconPlus stroke={1.5} />, () => zoom(1.6))}
          {button('Zoom out', <IconMinus stroke={1.5} />, () => zoom(1 / 1.6))}
          {full
            ? button('Exit full screen', <IconMinimize stroke={1.5} />, () =>
                setFull(false),
              )
            : button('Full screen', <IconMaximize stroke={1.5} />, () =>
                setFull(true),
              )}
          {view.k > 1 &&
            button('Reset view', <IconRefresh stroke={1.5} />, () =>
              setView(HOME),
            )}
        </ActionIcon.Group>
      )}
    </div>
  );
}
