import { describe, expect, it } from 'vitest';
import { distanceKm, measure } from '../../src/lib/rules';
import {
  arrange,
  frameFor,
  imageBox,
  locate,
  project,
  type Box,
} from '../../src/map/layout';
import { clampView, HOME, toDrawing, zoomAt } from '../../src/map/view';
import { country } from './data';

const [WIDTH, HEIGHT] = [274, 225];
const INSETS = ['DK', 'ES', 'NL', 'PT', 'US'];

const within = (box: Box, outer: Box) =>
  box.x >= outer.x - 0.5 &&
  box.y >= outer.y - 0.5 &&
  box.x + box.width <= outer.x + outer.width + 0.5 &&
  box.y + box.height <= outer.y + outer.height + 0.5;

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

describe('inset placement', () => {
  it('gives a country without one the whole canvas', () => {
    const layout = arrange(country('CH').frames, WIDTH, HEIGHT);
    expect(layout).toHaveLength(1);
    expect(layout[0]!.box).toEqual({
      x: 0,
      y: 0,
      width: WIDTH,
      height: HEIGHT,
    });
  });

  it.each(INSETS)('keeps both frames of %s apart and inside', (code) => {
    for (const [width, height] of [
      [WIDTH, HEIGHT],
      [610, 440],
    ] as const) {
      const [main, inset] = arrange(country(code).frames, width, height);
      const canvas = { x: 0, y: 0, width, height };
      expect(overlap(main!.box, inset!.box)).toBe(false);
      for (const placed of [main!, inset!]) {
        expect(within(placed.box, canvas)).toBe(true);
        expect(within(imageBox(placed), placed.box)).toBe(true);
      }
    }
  });

  it.each(INSETS)('puts the summit of %s in its inset', (code) => {
    const data = country(code);
    const layout = arrange(data.frames, WIDTH, HEIGHT);
    expect(frameFor(layout, data.summit).frame.id).toBe('inset');
  });
});

describe('from the screen to the globe', () => {
  it.each(['CH', 'RU', 'CL', ...INSETS])(
    'finds the summit of %s where it is drawn, and a tap there wins',
    (code) => {
      const data = country(code);
      const layout = arrange(data.frames, WIDTH, HEIGHT);
      const at = locate(layout, project(layout, data.summit))!;
      expect(distanceKm(at, data.summit)).toBeLessThan(0.5);
      expect(measure(at, data).correct).toBe(true);
    },
  );

  it('rejects the sea', () => {
    const layout = arrange(country('CH').frames, WIDTH, HEIGHT);
    expect(locate(layout, [2, 2])!.onLand).toBe(false);
    expect(locate(layout, [WIDTH / 2, HEIGHT / 2])!.onLand).toBe(true);
  });

  it('finds nothing off the canvas', () => {
    const layout = arrange(country('CH').frames, WIDTH, HEIGHT);
    expect(locate(layout, [-10, 10])).toBeNull();
  });
});

describe('zoom', () => {
  it('keeps the point under the fingers still', () => {
    const view = zoomAt(HOME, 2, 100, 50);
    expect(toDrawing(view, [100, 50])).toEqual([100, 50]);
  });

  it('never shows beyond the drawing', () => {
    expect(clampView({ k: 0.5, x: 30, y: 30 }, 300, 200)).toEqual(HOME);
    expect(clampView({ k: 2, x: -999, y: 5 }, 300, 200)).toEqual({
      k: 2,
      x: -300,
      y: 0,
    });
  });
});
