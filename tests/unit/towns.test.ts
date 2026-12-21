import { describe, expect, it } from 'vitest';
import { appearsAt, visibleTowns } from '../../src/map/towns';

const HOME = { k: 1, x: 0, y: 0 };
/** A row of towns 100 px apart, the biggest first. */
const row = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    at: [30 + i * 100, 50] as [number, number],
    name: `Town${i}`,
    from: appearsAt(i),
  }));

describe('visibleTowns', () => {
  it('names the first five at first, and more as the map is zoomed in', () => {
    const towns = row(8);
    expect(visibleTowns(towns, HOME, 900, 300, [])).toHaveLength(5);
    // Twice as near: the same towns twice as far apart, and more of them due.
    const near = { k: 2, x: -30, y: 0 };
    expect(visibleTowns(towns, near, 1500, 300, []).length).toBeGreaterThan(5);
  });

  it('never puts two names over each other, keeping the bigger town', () => {
    const towns = [
      { at: [100, 50] as [number, number], name: 'Big', from: 1 },
      { at: [110, 52] as [number, number], name: 'Small', from: 1 },
    ];
    expect(visibleTowns(towns, HOME, 400, 100, []).map((t) => t.name)).toEqual([
      'Big',
    ]);
  });

  it('leaves out names off the screen and names over places to avoid', () => {
    const towns = row(3);
    expect(visibleTowns(towns, HOME, 100, 100, []).map((t) => t.name)).toEqual([
      'Town0',
    ]);
    expect(
      visibleTowns(towns, HOME, 900, 100, [[130, 50]]).map((t) => t.name),
    ).toEqual(['Town0', 'Town2']);
  });

  it('puts a name on the left of its dot when the right is off the screen', () => {
    const [shown] = visibleTowns(
      [{ at: [180, 50], name: 'Edge', from: 1 }],
      HOME,
      200,
      100,
      [],
    );
    expect(shown?.flip).toBe(true);
  });

  it('waits for a town`s own zoom', () => {
    const towns = [{ at: [50, 50] as [number, number], name: 'Late', from: 3 }];
    expect(visibleTowns(towns, HOME, 400, 100, [])).toHaveLength(0);
    expect(
      visibleTowns(towns, { k: 3, x: -100, y: -100 }, 400, 100, []),
    ).toHaveLength(1);
  });
});
