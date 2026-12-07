import { countriesMap, seeded } from '@joewdavies/minigame-kit';
import { describe, expect, it } from 'vitest';
import { dayOfPuzzle, NO_REPEAT_DAYS, schedule } from '../../src/lib/schedule';
import { index } from './data';

const FIRST = '2026-12-07';
const entries = index();
const picks = schedule(entries, 1000, FIRST, seeded);

describe('schedule', () => {
  it('is the same for everyone, whatever order the data comes in', () => {
    expect(schedule([...entries].reverse(), 1000, FIRST, seeded)).toEqual(
      picks,
    );
  });

  it('does not rewrite the past as days go by', () => {
    expect(schedule(entries, 400, FIRST, seeded)).toEqual(picks.slice(0, 400));
  });

  // Changing the data or the rules changes what players get: know when it does.
  it('has not changed', () => {
    expect(picks.slice(0, 10)).toMatchSnapshot();
  });

  it(`repeats nothing within ${NO_REPEAT_DAYS} days`, () => {
    picks.forEach((code, i) => {
      expect(picks.slice(Math.max(0, i - NO_REPEAT_DAYS), i)).not.toContain(
        code,
      );
    });
  });

  it('spreads difficulty across the week', () => {
    const level = new Map(entries.map((e) => [e.code, e.difficulty]));
    const wanted = [3, 1, 1, 2, 2, 2, 3]; // Sunday first
    const matching = picks.filter(
      (code, i) =>
        level.get(code) === wanted[dayOfPuzzle(FIRST, i + 1).getUTCDay()],
    );
    expect(matching.length / picks.length).toBeGreaterThan(0.95);
  });

  it('uses only countries the kit knows', () => {
    for (const { code } of entries) expect(countriesMap.has(code)).toBe(true);
  });
});
