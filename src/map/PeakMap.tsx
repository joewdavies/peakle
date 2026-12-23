import { useComputedColorScheme } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  announce,
  Crosshair,
  GameMap,
  toDrawing,
  useLanguage,
  useMapCrosshair,
  type MapPainter,
  type MapView,
} from '@joewdavies/minigame-kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { distanceKm, winRadiusKm, type Clues } from '../lib/rules';
import type { CountryData, LatLon, Surroundings } from '../lib/types';
import { loadAround, type Around } from './around';
import { draw, readColours, shapesOf } from './draw';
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
import { clampView, homeFor, ZOOM } from './view';

/** Half the 3D model's square, and the length of a degree of latitude. */
const HALF_KM = 10;
const KM_A_DEGREE = 111.19;

/** A clue fades in, as the kit's pulse does around it. */
const FADE_MS = 1200;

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
  /** Null takes the pin away again. */
  onTap?: (place: LatLon | null) => void;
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
  const colorScheme = useComputedColorScheme('light');
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const playing = !result && !!onTap;
  const home = useMemo(
    () => homeFor(data.frames.length > 1, !!result, width, height),
    [data, result, width, height],
  );
  /** The view last drawn; the pins and names follow it. */
  const [view, setView] = useState<MapView>(home);
  const [around, setAround] = useState<{ code: string; at: Around[] }>();
  const [shades, setShades] = useState<HTMLImageElement[]>([]);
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
    let gone = false;
    loadAround(data.code).then(
      (at) => !gone && setAround({ code: data.code, at }),
      () => {}, // Offline: the map is complete without it.
    );
    return () => {
      gone = true;
    };
  }, [data.code]);

  const withRelief = clues.relief || !!result;
  useEffect(() => {
    if (!withRelief) return;
    let gone = false;
    const load = data.frames.map(async (frame) => {
      const image = new Image();
      image.src = `${import.meta.env.BASE_URL}data/${frame.relief}`;
      await image.decode();
      return image;
    });
    Promise.all(load).then(
      (images) => !gone && setShades(images),
      () => {}, // The hillshade is a clue, not the board.
    );
    return () => {
      gone = true;
    };
  }, [withRelief, data]);

  const layout = useMemo(
    () =>
      width && height
        ? arrange(data.frames, width - (result ? 0 : BUTTON_GUTTER), height)
        : [],
    [data, width, height, result],
  );
  const shapes = useMemo(
    () => shapesOf(layout, around?.code === data.code ? around.at : null),
    [layout, around, data.code],
  );

  // When each clue came; those there from the start do not fade in.
  const came = useRef<{ rivers?: number; relief?: number } | null>(null);
  const withRivers = clues.rivers || !!result;
  const paint = useCallback<MapPainter>(
    (context, frame) => {
      const colours = readColours(box.current!);
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const start = came.current ? frame.now : -Infinity;
      came.current ??= {};
      const at = came.current;
      if (withRivers) at.rivers ??= start;
      if (withRelief && shades.length) at.relief ??= start;
      const shown = (since?: number) =>
        since === undefined
          ? 0
          : still
            ? 1
            : Math.min(1, (frame.now - since) / FADE_MS);
      const [rivers, relief] = [shown(at.rivers), shown(at.relief)];
      draw(context, shapes, frame, { colours, rivers, relief, shades });
      return (
        (withRivers && rivers < 1) || (at.relief !== undefined && relief < 1)
      );
    },
    // The colours are read anew when the scheme changes.
    [shapes, shades, withRivers, withRelief, colorScheme],
  );
  // Before this frame is shown, so that the pins never trail the map.
  const follow = useCallback<MapPainter>((_, { view: now }) => {
    queueMicrotask(() => flushSync(() => setView(now)));
  }, []);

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

  /** Placed at once; a double tap zooms, and puts the pin back where it was. */
  const tap = ({ x, y }: { x: number; y: number }) => {
    const before = pin ?? null;
    choose([x, y]);
    return () => {
      notifications.hide('outside');
      onTap?.(before);
    };
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    crosshair.onKeyDown(event);
    return event.defaultPrevented;
  };

  // A new layer of clue draws the eye, as the kit's clues do.
  const shown = [clues.rivers && 'rivers', clues.relief && 'relief']
    .filter(Boolean)
    .join(' ');
  const [first] = useState(shown);
  const fresh = !result && shown !== first;

  const summit = layout.length ? project(layout, data.summit) : null;
  const holder = layout[layout.length - 1];
  const main = layout[0];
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
      // Counted from where the map starts.
      return inside
        ? [{ at, name: townName(town, language), from: from * home.k }]
        : [];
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
    home,
  ]);

  const label = result
    ? `${t('Map showing the highest point and your guesses:')} ${country}`
    : `${t('Map of')} ${country}. ${t('Use the arrow keys to move the crosshair and Enter to place the pin.')}`;

  return (
    <div
      ref={box}
      className={result ? 'peak-map peak-map-result' : 'peak-map'}
      data-clues={shown}
    >
      {fresh && <div key={shown} className="peak-pulse new-clue" />}
      <GameMap
        paint={paint}
        over={follow}
        onSize={setSize}
        home={home}
        subject={data.code}
        projection={main?.projection}
        zoom={ZOOM}
        clamp={clampView}
        oneFinger={playing ? 'map' : 'page'}
        onTap={playing ? tap : undefined}
        onPress={crosshair.hide}
        onKeyDown={playing ? onKeyDown : undefined}
        onBlur={crosshair.hide}
        role={playing ? 'application' : 'img'}
        label={label}
        data-testid="map"
      >
        <svg
          className="peak-over"
          width={width}
          height={height}
          aria-hidden="true"
        >
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {layout.map((placed) => (
              <g key={placed.frame.id}>
                {/* Not seen: where the country is, for the tests. */}
                <rect
                  fill="none"
                  {...imageBox(placed)}
                  data-testid="land"
                  data-around={around ? true : undefined}
                  data-relief={shades.length > 0 || undefined}
                />
                {placed.frame.name && (
                  <text
                    className="peak-inset-name"
                    x={placed.box.x + placed.box.width / 2}
                    y={placed.box.y + 16}
                  >
                    {placed.frame.name[language]}
                  </text>
                )}
              </g>
            ))}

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
          {playing && crosshair.position && (
            <Crosshair {...crosshair.position} />
          )}
        </svg>
      </GameMap>
    </div>
  );
}
