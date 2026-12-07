// TEMPORARY SHIM — kit issue https://github.com/joewdavies/minigame-kit/issues/4
// A crosshair for playing a map game by keyboard and screen reader. Delete when
// the kit offers it.
import { announce } from '@joewdavies/minigame-kit';
import { useState } from 'react';

const STEP = 8;
const BIG_STEP = 40;

type Options = {
  /** The map's size in CSS pixels. */
  width: number;
  height: number;
  /** The rough position at a point, already translated. */
  describe: (x: number, y: number) => string;
  onPlace: (x: number, y: number) => void;
};

const MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export function useMapCrosshair({ width, height, describe, onPlace }: Options) {
  const [position, setPosition] = useState<{ x: number; y: number } | null>(
    null,
  );
  const centre = { x: width / 2, y: height / 2 };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const move = MOVES[event.key];
    if (move) {
      event.preventDefault();
      const step = event.shiftKey ? BIG_STEP : STEP;
      const from = position ?? centre;
      const next = position
        ? {
            x: Math.min(width, Math.max(0, from.x + move[0] * step)),
            y: Math.min(height, Math.max(0, from.y + move[1] * step)),
          }
        : centre;
      setPosition(next);
      announce(describe(next.x, next.y));
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (position) onPlace(position.x, position.y);
      else {
        setPosition(centre);
        announce(describe(centre.x, centre.y));
      }
    } else if (event.key === 'Escape') {
      setPosition(null);
    }
  };

  return {
    position,
    onKeyDown,
    /** A pointer user needs no crosshair. */
    hide: () => setPosition(null),
  };
}

/** Drawn in screen pixels, over the map. */
export function Crosshair({ x, y }: { x: number; y: number }) {
  const arms = `M${x - 16},${y}H${x - 4}M${x + 4},${y}H${x + 16}M${x},${y - 16}V${y - 4}M${x},${y + 4}V${y + 16}`;
  return (
    <g className="mgk-crosshair" data-testid="crosshair" aria-hidden="true">
      <path
        d={arms}
        fill="none"
        stroke="var(--mantine-color-body)"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <circle
        cx={x}
        cy={y}
        r={4}
        fill="none"
        stroke="var(--mantine-color-text)"
        strokeWidth={1.5}
      />
      <path
        d={arms}
        fill="none"
        stroke="var(--mantine-color-text)"
        strokeWidth={2}
        strokeLinecap="round"
      />
    </g>
  );
}
