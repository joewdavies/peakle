// Where Peakle's map starts, and how far it zooms and pans.
import type { MapView } from '@joewdavies/minigame-kit';

/** Out far enough to see the neighbours, in to the summit's own valley. */
export const ZOOM = [0.6, 8] as const;

/**
 * The country fills the board while playing, with a little of its neighbours;
 * at the end the map steps back, as Trainle's does. With an inset the two
 * panels already fill the frame.
 */
export function homeFor(
  inset: boolean,
  result: boolean,
  width: number,
  height: number,
): MapView {
  if (inset) return { k: 1, x: 0, y: 0 };
  const k = result ? 0.75 : 0.9;
  return { k, x: (width * (1 - k)) / 2, y: (height * (1 - k)) / 2 };
}

/** The middle of the screen stays on the country's part of the map. */
export function clampView(
  view: MapView,
  width: number,
  height: number,
): MapView {
  const clamp = (value: number, size: number) =>
    Math.min(size / 2, Math.max(size / 2 - size * view.k, value));
  return { k: view.k, x: clamp(view.x, width), y: clamp(view.y, height) };
}
