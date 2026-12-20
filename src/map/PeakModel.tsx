import { ActionIcon, Center, Loader } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { IconPlayerPause, IconPlayerPlay } from '@tabler/icons-react';
import { useLanguage } from '@joewdavies/minigame-kit';
import { useEffect, useRef, useState } from 'react';
import type { CountryData } from '../lib/types';
import { createTerrain, SIZE, type Draw } from './terrain';

/** Radians a millisecond: once round in half a minute. */
const SPEED = (2 * Math.PI) / 30_000;
/** A frame slower than this, as without a GPU, would hold up the page. */
const SLOW_MS = 30;

type Props = {
  data: CountryData;
  /** Kept in the page while the map shows, so it comes back as it was. */
  hidden: boolean;
  /** No file, or no WebGL. */
  onFail: () => void;
};

/** The land around the summit in 3D, turning until it is paused or dragged. */
export function PeakModel({ data, hidden, onFail }: Props) {
  const { t, language } = useLanguage();
  const canvas = useRef<HTMLCanvasElement>(null);
  const draw = useRef<Draw | null>(null);
  const angle = useRef(0);
  const dragged = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [slow, setSlow] = useState(false);
  // Until the player chooses, the system decides.
  const reducedMotion = useReducedMotion();
  const [chosen, setChosen] = useState<boolean | null>(null);
  const turning = chosen ?? !(reducedMotion || slow);

  const { code, summit } = data;
  useEffect(() => {
    const element = canvas.current!;
    let gone = false;
    const fail = () => {
      if (!gone) onFail();
    };
    element.addEventListener('webglcontextlost', fail);
    const fit = () => {
      if (!element.clientWidth) return;
      const ratio = Math.min(devicePixelRatio, 2);
      element.width = Math.round(element.clientWidth * ratio);
      element.height = Math.round(element.clientHeight * ratio);
      draw.current?.(angle.current);
    };
    const resize = new ResizeObserver(fit);
    const seen = new IntersectionObserver((entries) =>
      setOnScreen(entries.at(-1)!.isIntersecting),
    );

    fetch(`${import.meta.env.BASE_URL}data/terrain/${code}.bin`)
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const heights = new Int16Array(await response.arrayBuffer());
        if (gone) return;
        if (heights.length !== SIZE * SIZE) throw new Error('wrong size');
        draw.current = createTerrain(element, heights, summit.lat);
        if (!draw.current) throw new Error('no WebGL');
        // The first frame also sets up, so time the second.
        fit();
        draw.current(angle.current, true);
        const start = performance.now();
        draw.current(angle.current, true);
        setSlow(performance.now() - start > SLOW_MS);
        resize.observe(element);
        seen.observe(element);
        setReady(true);
      })
      .catch(fail);
    return () => {
      gone = true;
      element.removeEventListener('webglcontextlost', fail);
      resize.disconnect();
      seen.disconnect();
    };
  }, [code, summit, onFail]);

  useEffect(() => {
    if (!ready || !onScreen || !turning) return;
    let last = performance.now();
    let request = requestAnimationFrame(function step(now) {
      if (dragged.current === null) {
        angle.current += (now - last) * SPEED;
        // Waiting keeps frames from queuing up faster than they are drawn.
        draw.current?.(angle.current, true);
      }
      last = now;
      request = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(request);
  }, [ready, onScreen, turning]);

  const onPointerMove = (event: React.PointerEvent) => {
    if (dragged.current === null) return;
    angle.current += (event.clientX - dragged.current) * 0.01;
    dragged.current = event.clientX;
    draw.current?.(angle.current);
  };
  const release = () => {
    dragged.current = null;
  };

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
          dragged.current = event.clientX;
        }}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
      />
      {ready ? (
        <ActionIcon
          className="peak-buttons"
          size="lg"
          variant="default"
          aria-label={t(turning ? 'Pause rotation' : 'Start rotation')}
          onClick={() => setChosen(!turning)}
        >
          {turning ? (
            <IconPlayerPause stroke={1.5} />
          ) : (
            <IconPlayerPlay stroke={1.5} />
          )}
        </ActionIcon>
      ) : (
        <Center pos="absolute" inset={0}>
          <Loader aria-label={t('Loading…')} />
        </Center>
      )}
    </div>
  );
}
