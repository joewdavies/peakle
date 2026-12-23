// The land and lakes around a country, as pipeline/around.py writes them: one
// entry per frame, rings in whole `unit`s of km east and north of its centre,
// each as x, y and then steps.
import type { Placed } from './layout';

export type Around = { unit: number; land: number[][]; lakes: number[][] };

/** Rings in the drawing's pixels, for the even-odd or the nonzero rule. */
export function ringsPath(
  rings: number[][],
  unit: number,
  { frame, projection, scale }: Placed,
): Path2D {
  const [centreX, centreY] = projection(frame.center)!;
  const by = unit * scale;
  const path = new Path2D();
  for (const ring of rings) {
    let x = 0;
    let y = 0;
    for (let i = 0; i < ring.length; i += 2) {
      x += ring[i]!;
      y += ring[i + 1]!;
      if (i === 0) path.moveTo(centreX + x * by, centreY - y * by);
      else path.lineTo(centreX + x * by, centreY - y * by);
    }
    path.closePath();
  }
  return path;
}

export const loadAround = (code: string): Promise<Around[]> =>
  fetch(`${import.meta.env.BASE_URL}data/around/${code}.json`).then(
    (response) => {
      if (!response.ok) throw new Error(`around ${code}: ${response.status}`);
      return response.json() as Promise<Around[]>;
    },
  );
