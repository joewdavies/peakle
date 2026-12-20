import { expect, it } from 'vitest';
import { buildMesh, SIZE, snowLine } from '../../src/map/terrain';

const FLOATS = 7;

it('builds a block with the peak on top and indices in range', () => {
  const heights = new Int16Array(SIZE * SIZE).fill(1000);
  const peak = 40 * SIZE + 90;
  heights[peak] = 5000;
  const { vertices, indices, top } = buildMesh(heights);
  expect(vertices.every(Number.isFinite)).toBe(true);
  expect(vertices[peak * FLOATS + 1]).toBeCloseTo(top);
  // Row 40 of 128 is north of the middle, column 90 east of it.
  expect(vertices[peak * FLOATS]).toBeGreaterThan(0);
  expect(vertices[peak * FLOATS + 2]).toBeLessThan(0);
  expect(Math.max(...indices.slice(-6))).toBe(vertices.length / FLOATS - 1);
});

it('builds level ground without dividing by nothing', () => {
  const { vertices, top } = buildMesh(new Int16Array(SIZE * SIZE));
  expect(top).toBe(0);
  expect(vertices.every(Number.isFinite)).toBe(true);
});

it('puts the snow line higher in the tropics', () => {
  expect(snowLine(0)).toBeGreaterThan(5000);
  expect(snowLine(-46)).toBeLessThan(3500);
});
