// Zoom and pan: a point p of the drawing is seen at k * p + (x, y).

export type View = { k: number; x: number; y: number };

export const HOME: View = { k: 1, x: 0, y: 0 };
export const MAX_ZOOM = 8;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** Never zoomed out past the whole drawing, nor panned off it. */
export function clampView(view: View, width: number, height: number): View {
  const k = clamp(view.k, 1, MAX_ZOOM);
  return {
    k,
    x: clamp(view.x, width * (1 - k), 0),
    y: clamp(view.y, height * (1 - k), 0),
  };
}

/** Zoom by `factor`, keeping the screen point (px, py) still. */
export function zoomAt(
  view: View,
  factor: number,
  px: number,
  py: number,
): View {
  const k = clamp(view.k * factor, 1, MAX_ZOOM);
  const by = k / view.k;
  return { k, x: px - (px - view.x) * by, y: py - (py - view.y) * by };
}

export const toDrawing = (
  view: View,
  [x, y]: [number, number],
): [number, number] => [(x - view.x) / view.k, (y - view.y) / view.k];
