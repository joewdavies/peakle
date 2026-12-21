import { ActionIcon, Anchor, Center, Loader } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import {
  IconMinus,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlus,
} from '@tabler/icons-react';
import {
  countriesMap,
  getCountryName,
  useLanguage,
} from '@joewdavies/minigame-kit';
import { useEffect, useRef, useState } from 'react';
import type { CountryData, Surroundings } from '../lib/types';
import {
  createTerrain,
  SIZE,
  type Draw,
  type ModelView,
  type Spot,
} from './terrain';

/** Radians a millisecond: once round in half a minute. */
const SPEED = (2 * Math.PI) / 30_000;
/** A frame slower than this, as without a GPU, would hold up the page. */
const SLOW_MS = 30;
const MAX_ZOOM = 4;

type Props = {
  data: CountryData;
  /** Kept in the page while the map shows, so it comes back as it was. */
  hidden: boolean;
  /** No file, or no WebGL. */
  onFail: () => void;
};

/** How long a country's place stays blocked before its name moves on. */
const PATIENCE_MS = 600;
/** Which of its places each country's name is at, and since when it is blocked. */
/** A name must be clear this long to appear, and covered this long to go. */
const APPEAR_MS = 700;
const VANISH_MS = 250;
const showing = new WeakMap<
  HTMLElement,
  { on: boolean; since: number | null }
>();
const stays = new WeakMap<
  HTMLElement,
  { at: number; blocked: number | null }
>();

/**
 * Moves each label to its place. The summit's is first and always shows. A
 * country's name stays at its place, the way a map keeps a name where it is
 * set: if something covers the place it fades out, and only if that lasts does
 * it fade in at the next place. A name comes only once clear for a while and
 * goes only once covered for a moment, so a near miss does not make it flicker. Any other label shows if it is in view and
 * clear. Fading, not jumping, is how a label comes and goes.
 */
function moveLabels(box: HTMLElement, spots: Spot[], moving: boolean) {
  const { clientWidth, clientHeight } = box;
  const labels = [...box.children] as HTMLElement[];
  const sizes = labels.map((label) => [label.offsetWidth, label.offsetHeight]);
  const shown: [number, number, number, number][] = [];
  const now = performance.now();
  // Still, there is no turning to hop through, so it need not wait.
  const patience = moving ? PATIENCE_MS : 0;
  let next = 0;
  labels.forEach((label, i) => {
    const [width, height] = sizes[i] as [number, number];
    const count = Number(label.dataset.spots ?? 1);
    const choices = spots.slice(next, next + count);
    next += count;
    const fits = (spot: Spot) => {
      const left = spot.x * clientWidth - width / 2;
      const top = spot.y * clientHeight - height;
      const box = [left, top, left + width, top + height] as const;
      const clear =
        left >= 0 &&
        top >= 0 &&
        box[2] <= clientWidth &&
        box[3] <= clientHeight &&
        // A country's name yields only to the summit's: names of the two sides
        // are far apart on the land, and must not blink as their boxes graze.
        (count > 1 ? shown.slice(0, 1) : shown).every(
          ([l, t, r, b]) =>
            box[0] > r || box[2] < l || box[1] > b || box[3] < t,
        );
      return { box, clear };
    };
    let placed;
    if (count > 1) {
      const stay = stays.get(label) ?? { at: 0, blocked: null };
      stays.set(label, stay);
      placed = fits(choices[stay.at]!);
      if (placed.clear) stay.blocked = null;
      else {
        stay.blocked ??= now;
        const other = choices.findIndex(
          (spot, k) => k !== stay.at && fits(spot).clear,
        );
        if (other >= 0 && now - stay.blocked >= patience) {
          stay.at = other;
          stay.blocked = null;
        }
      }
      placed = fits(choices[stay.at]!);
    } else {
      placed = fits(choices[0]!);
      if (i > 0 && choices[0]!.hidden) placed.clear = false;
    }
    const want = i === 0 || placed.clear;
    const state = showing.get(label) ?? { on: false, since: null };
    showing.set(label, state);
    if (want === state.on) state.since = null;
    else {
      state.since ??= now;
      const wait = moving ? (want ? APPEAR_MS : VANISH_MS) : 0;
      if (now - state.since >= wait) {
        state.on = want;
        state.since = null;
      }
    }
    // A name on view keeps its room, whatever is about to appear.
    const show = state.on;
    if (show) {
      const [l, t, r, b] = placed.box;
      // The summit's stem is a line, so names may pass under it.
      shown.push([
        l,
        t,
        r,
        i === 0 ? t + label.firstElementChild!.clientHeight : b,
      ]);
    }
    const [left, top] = placed.box;
    label.style.transform = `translate(${left}px, ${top}px)`;
    label.style.opacity = show ? '1' : '0';
  });
}

async function load(code: string) {
  const path = `${import.meta.env.BASE_URL}data/terrain/${code}`;
  const [ground, around] = await Promise.all(
    [`${path}.bin`, `${path}.json`].map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return response;
    }),
  );
  const heights = new Int16Array(await ground!.arrayBuffer());
  if (heights.length !== SIZE * SIZE) throw new Error('wrong size');
  return { heights, around: (await around!.json()) as Surroundings };
}

/** The land around the summit in 3D, turning until it is paused or held. */
export function PeakModel({ data, hidden, onFail }: Props) {
  const { t, language } = useLanguage();
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const draw = useRef<Draw | null>(null);
  const view = useRef<ModelView>({ angle: 0, zoom: 1 });
  const pointers = useRef(new Map<number, [number, number]>());
  const [around, setAround] = useState<Surroundings | null>(null);
  const ready = around !== null;
  const [onScreen, setOnScreen] = useState(false);
  const [slow, setSlow] = useState(false);
  // Until the player chooses, the system decides.
  const reducedMotion = useReducedMotion();
  const [chosen, setChosen] = useState<boolean | null>(null);
  const turning = chosen ?? !(reducedMotion || slow);
  const turningRef = useRef(turning);
  turningRef.current = turning;

  const { code, summit } = data;
  useEffect(() => {
    const element = canvas.current!;
    let gone = false;
    const fail = () => {
      if (!gone) onFail();
    };
    element.addEventListener('webglcontextlost', fail);
    // One finger up or down scrolls the page, but two belong to the model.
    const keep = (event: TouchEvent) => {
      if (event.touches.length > 1) event.preventDefault();
    };
    // The wheel zooms; the page has wide margins to scroll by, so no key is needed.
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const lines = event.deltaMode === 1 ? 33 : 1;
      const next = view.current.zoom * Math.exp((-event.deltaY * lines) / 400);
      view.current.zoom = Math.min(MAX_ZOOM, Math.max(1, next));
      draw.current?.(view.current);
    };
    element.addEventListener('wheel', wheel, { passive: false });
    element.addEventListener('touchstart', keep, { passive: false });
    element.addEventListener('touchmove', keep, { passive: false });
    const fit = () => {
      if (!element.clientWidth) return;
      const ratio = Math.min(devicePixelRatio, 2);
      element.width = Math.round(element.clientWidth * ratio);
      element.height = Math.round(element.clientHeight * ratio);
      draw.current?.(view.current);
    };
    const resize = new ResizeObserver(fit);
    const seen = new IntersectionObserver((entries) =>
      setOnScreen(entries.at(-1)!.isIntersecting),
    );

    load(code)
      .then(({ heights, around }) => {
        if (gone) return;
        const paint = createTerrain(
          element,
          heights,
          summit.lat,
          around,
          // In the order of the labels below.
          [
            ...around.countries.flatMap((country) => country.at),
            ...around.places.map((place) => place.at),
          ],
        );
        if (!paint) throw new Error('no WebGL');
        // The first frame also sets up, so time the second.
        fit();
        paint(view.current, true);
        const start = performance.now();
        paint(view.current, true);
        setSlow(performance.now() - start > SLOW_MS);
        draw.current = (...how) => {
          const spots = paint(...how);
          moveLabels(
            labels.current!,
            spots,
            turningRef.current || pointers.current.size > 0,
          );
          return spots;
        };
        resize.observe(element);
        seen.observe(element);
        setAround(around);
      })
      .catch(fail);
    return () => {
      gone = true;
      element.removeEventListener('webglcontextlost', fail);
      element.removeEventListener('wheel', wheel);
      element.removeEventListener('touchstart', keep);
      element.removeEventListener('touchmove', keep);
      resize.disconnect();
      seen.disconnect();
    };
  }, [code, summit, onFail]);

  // New labels, or longer names in another language, need placing.
  useEffect(() => {
    draw.current?.(view.current);
  }, [around, language]);

  useEffect(() => {
    if (!ready || !onScreen || !turning) return;
    let last = performance.now();
    let request = requestAnimationFrame(function step(now) {
      if (pointers.current.size === 0) {
        view.current.angle += (now - last) * SPEED;
        // Waiting keeps frames from queuing up faster than they are drawn.
        draw.current?.(view.current, true);
      }
      last = now;
      request = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(request);
  }, [ready, onScreen, turning]);

  const zoom = (factor: number) => {
    const next = view.current.zoom * factor;
    view.current.zoom = Math.min(MAX_ZOOM, Math.max(1, next));
    draw.current?.(view.current);
  };

  // One finger turns the model; two zoom it.
  const onPointerMove = (event: React.PointerEvent) => {
    const before = pointers.current.get(event.pointerId);
    if (!before) return;
    const now: [number, number] = [event.clientX, event.clientY];
    pointers.current.set(event.pointerId, now);
    const other = [...pointers.current].find(([p]) => p !== event.pointerId);
    if (other) {
      const [x, y] = other[1];
      const apart = Math.hypot(before[0] - x, before[1] - y);
      if (apart > 0) zoom(Math.hypot(now[0] - x, now[1] - y) / apart);
      return;
    }
    view.current.angle += ((now[0] - before[0]) * 0.01) / view.current.zoom;
    draw.current?.(view.current);
  };
  const release = (event: React.PointerEvent) => {
    pointers.current.delete(event.pointerId);
  };

  const button = (name: string, icon: React.ReactNode, run: () => void) => (
    <ActionIcon size="lg" variant="default" aria-label={t(name)} onClick={run}>
      {icon}
    </ActionIcon>
  );

  return (
    <div
      className="peak-map peak-map-result"
      data-testid="model"
      data-ready={ready}
      hidden={hidden}
    >
      <canvas
        ref={canvas}
        className="peak-model"
        role="img"
        aria-label={`${t('3D model of')} ${summit.names[language]}`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
      />
      {/* The picture's own name is what a screen reader says. */}
      <div ref={labels} className="peak-labels" aria-hidden>
        {ready && (
          <div className="peak-label" data-testid="peak-label">
            <span>{summit.names[language]}</span>
          </div>
        )}
        {around?.countries.map(({ code, at }) => {
          const country = countriesMap.get(code);
          return (
            <div
              key={code}
              className="peak-country"
              data-country={code}
              data-spots={at.length}
            >
              {country ? getCountryName(country, language) : code}
            </div>
          );
        })}
        {around?.places.map(({ names, peak }, i) => (
          <div key={i} className={peak ? 'peak-place summit' : 'peak-place'}>
            {names[language]}
          </div>
        ))}
      </div>
      {ready ? (
        <>
          <ActionIcon.Group orientation="vertical" className="peak-buttons">
            {button(
              turning ? 'Pause rotation' : 'Start rotation',
              turning ? (
                <IconPlayerPause stroke={1.5} />
              ) : (
                <IconPlayerPlay stroke={1.5} />
              ),
              () => setChosen(!turning),
            )}
            {button('Zoom in', <IconPlus stroke={1.5} />, () => zoom(1.6))}
            {button('Zoom out', <IconMinus stroke={1.5} />, () =>
              zoom(1 / 1.6),
            )}
          </ActionIcon.Group>
          <Anchor
            className="peak-credit"
            size="xs"
            c="dimmed"
            href="https://www.openstreetmap.org/copyright"
          >
            © OpenStreetMap
          </Anchor>
        </>
      ) : (
        <Center pos="absolute" inset={0}>
          <Loader aria-label={t('Loading…')} />
        </Center>
      )}
    </div>
  );
}
