import { expect, it } from 'vitest';
import { buildMesh, camera, SIZE, snowLine } from '../../src/map/terrain';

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

it('finds the summit near the middle, not a higher one further off', () => {
  const heights = new Int16Array(SIZE * SIZE).fill(1000);
  heights[10 * SIZE + 10] = 5000;
  const summit = 60 * SIZE + 66;
  heights[summit] = 3000;
  const { vertices, peak } = buildMesh(heights);
  const at = summit * FLOATS;
  [...vertices.slice(at, at + 3)].forEach((value, i) =>
    expect(value).toBeCloseTo(peak[i]!),
  );
});

it('keeps the block in the picture at every angle', () => {
  for (const aspect of [0.8, 1, 2.2]) {
    for (let angle = 0; angle < 7; angle += 0.1) {
      const place = camera(angle, 0.24, aspect);
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          for (const y of [-0.12, 0.6]) {
            const [across, up, , away] = place([x, y, z]);
            expect(Math.abs(across / away)).toBeLessThan(1);
            expect(Math.abs(up / away)).toBeLessThan(1);
          }
        }
      }
    }
  }
});
