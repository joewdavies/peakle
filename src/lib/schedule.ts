// Which country each day brings. Replayed from the first puzzle, so the
// no-repeat rule needs no server: everyone computes the same list.
import type { Difficulty, IndexEntry } from './types';

export const NO_REPEAT_DAYS = 100;

/** Difficulty wanted per weekday, Sunday first: easy early, hard weekends. */
const WEEK: Difficulty[] = [3, 1, 1, 2, 2, 2, 3];

const FALLBACK: Record<Difficulty, Difficulty[]> = {
  1: [1, 2, 3],
  2: [2, 1, 3],
  3: [3, 2, 1],
};

const MS_PER_DAY = 86_400_000;

/** The calendar day of a puzzle: #1 is `first`. */
export function dayOfPuzzle(first: string, puzzle: number): Date {
  const [year, month, day] = first.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  return new Date(Date.UTC(year, month - 1, day) + (puzzle - 1) * MS_PER_DAY);
}

/**
 * The countries of puzzles 1 to `count`. `random` is the kit's `seeded`: the
 * same number for everyone given the same text.
 */
export function schedule(
  entries: IndexEntry[],
  count: number,
  first: string,
  random: (seed: string) => number,
): string[] {
  const sorted = [...entries].sort((a, b) => (a.code < b.code ? -1 : 1));
  const window = Math.min(NO_REPEAT_DAYS, sorted.length - 1);
  const lastUsed = new Map<string, number>();
  const picks: string[] = [];

  for (let puzzle = 1; puzzle <= count; puzzle++) {
    const date = dayOfPuzzle(first, puzzle);
    const free = sorted.filter(
      (c) => puzzle - (lastUsed.get(c.code) ?? -Infinity) > window,
    );
    let pool: IndexEntry[] = [];
    for (const level of FALLBACK[WEEK[date.getUTCDay()]!]) {
      pool = free.filter((c) => c.difficulty === level);
      if (pool.length > 0) break;
    }
    const seed = `peakle:${date.toISOString().slice(0, 10)}`;
    const pick = pool[Math.floor(random(seed) * pool.length)]!.code;
    lastUsed.set(pick, puzzle);
    picks.push(pick);
  }
  return picks;
}
