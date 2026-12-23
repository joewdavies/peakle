import type { Names } from '../lib/types';
import type { MapView } from '@joewdavies/minigame-kit';

/** latitude, longitude, then the name in English, Spanish, French, German. */
export type Town = [number, number, string, string, string, string];

const NAME: Record<keyof Names, 2 | 3 | 4 | 5> = { en: 2, es: 3, fr: 4, de: 5 };
export const townName = (town: Town, language: keyof Names) =>
  town[NAME[language]];

/** Width of a letter, and height of a line, of a town's name in pixels. */
const CHAR = 6.6;
const LINE = 14;
/** From the dot to the name. */
const GAP = 6;

export type Shown = { x: number; y: number; name: string; flip: boolean };

/** The zoom at which the nth biggest town (from 0) is named: five at first. */
export const appearsAt = (n: number) => Math.max(1, ((n + 1) / 5) ** (1 / 1.6));

/**
 * The names to show at this zoom: those whose `from` zoom has come, in the
 * order given (the most important first), never two over each other, and none
 * over the places in `avoid` or off the screen. Positions are in the drawing.
 */
export function visibleTowns(
  towns: { at: [number, number]; name: string; from: number }[],
  view: MapView,
  width: number,
  height: number,
  avoid: [number, number][],
): Shown[] {
  const taken: [number, number, number, number][] = avoid.map(([x, y]) => [
    x - 14,
    y - 14,
    x + 14,
    y + 14,
  ]);
  const shown: Shown[] = [];
  for (const { at, name, from } of towns) {
    if (view.k < from) continue;
    const x = view.k * at[0] + view.x;
    const y = view.k * at[1] + view.y;
    const length = name.length * CHAR;
    // On the left of the dot if there is no room on the right.
    const flip = x + GAP + length > width;
    const left = flip ? x - GAP - length : x - 4;
    const box: [number, number, number, number] = [
      left,
      y - LINE / 2,
      flip ? x + 4 : x + GAP + length,
      y + LINE / 2,
    ];
    if (box[0] < 0 || box[1] < 0 || box[2] > width || box[3] > height) continue;
    if (
      taken.some(
        ([l, t, r, b]) => box[0] < r && box[2] > l && box[1] < b && box[3] > t,
      )
    )
      continue;
    taken.push(box);
    shown.push({ x: at[0], y: at[1], name, flip });
  }
  return shown;
}
