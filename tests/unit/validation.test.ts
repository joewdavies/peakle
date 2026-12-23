import { countriesMap } from '@joewdavies/minigame-kit';
import { geoArea, geoContains } from 'd3-geo';
import { readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { distanceKm, winRadiusKm } from '../../src/lib/rules';
import type { FrameData, LatLon, Surroundings } from '../../src/lib/types';
import type { Around } from '../../src/map/around';
import { SIZE } from '../../src/map/terrain';
import type { Town } from '../../src/map/towns';
import { country, DATA, index } from './data';

const BUDGET = 150 * 1024;
/** Summits on a border may sit just outside Natural Earth's coarse line. */
const TOLERANCE_KM = 6;

function kmOutside(frame: FrameData, place: LatLon) {
  if (geoContains(frame.outline, [place.lon, place.lat])) return 0;
  let nearest = Infinity;
  // Holes too: South Africa's summit is on its border with Lesotho.
  for (const ring of frame.outline.coordinates.flat()) {
    for (let i = 1; i < ring.length; i++) {
      for (let step = 0; step <= 1; step += 0.05) {
        const lon = ring[i - 1]![0]! * (1 - step) + ring[i]![0]! * step;
        const lat = ring[i - 1]![1]! * (1 - step) + ring[i]![1]! * step;
        if (Math.abs(lat - place.lat) > 1) continue;
        nearest = Math.min(nearest, distanceKm({ lat, lon }, place));
      }
    }
  }
  return nearest;
}

const entries = index();

it('has enough countries of each difficulty', () => {
  expect(entries.length).toBeGreaterThan(150);
  for (const level of [1, 2, 3]) {
    expect(
      entries.filter((e) => e.difficulty === level).length,
    ).toBeGreaterThan(44);
  }
});

describe.each(entries.map((e) => e.code))('%s', (code) => {
  const data = country(code);
  const holder = data.frames[data.frames.length - 1]!;

  it('is complete and within budget', () => {
    expect(data.code).toBe(code);
    expect(data.summit.elevation).toBeGreaterThan(0);
    for (const names of [data.summit.names, data.range]) {
      if (names) expect(Object.values(names).filter(Boolean)).toHaveLength(4);
    }
    let size = gzipSync(
      readFileSync(`${DATA}countries/${code}.json`),
    ).byteLength;
    for (const frame of data.frames) {
      size += statSync(DATA + frame.relief).size;
      // Wrongly wound rings would cover the rest of the globe.
      expect(geoArea(frame.outline)).toBeLessThan(2 * Math.PI);
      if (frame.id === 'inset') expect(frame.name).toBeDefined();
    }
    const terrain = statSync(`${DATA}terrain/${code}.bin`).size;
    expect(terrain).toBe(SIZE * SIZE * 2);
    const text = readFileSync(`${DATA}terrain/${code}.json`, 'utf8');
    const around = JSON.parse(text) as Surroundings;
    for (const { names } of around.places) {
      expect(Object.values(names).filter(Boolean)).toHaveLength(4);
    }
    const sides = around.countries.map((side) => side.code);
    // A border is no use without knowing who is on each side.
    if (around.borders.length + around.disputed.length > 0) {
      expect(sides).toContain(code);
      expect(sides.length).toBeGreaterThan(1);
    }
    for (const side of sides) expect(countriesMap.has(side)).toBe(true);
    const points = [
      ...around.borders.flat(),
      ...around.disputed.flat(),
      ...around.countries.flatMap((side) => side.at),
      ...around.places.map((place) => place.at),
    ];
    expect(points.flat().every((value) => Math.abs(value) <= 1)).toBe(true);
    size += gzipSync(text).byteLength;
    const towns = readFileSync(`${DATA}towns/${code}.json`, 'utf8');
    const named = JSON.parse(towns) as Town[];
    expect(named.length).toBeGreaterThan(0);
    for (const [lat, lon, ...names] of named) {
      expect(Math.abs(lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(lon)).toBeLessThanOrEqual(180);
      expect(names.filter(Boolean)).toHaveLength(4);
    }
    size += gzipSync(towns).byteLength;
    const near = readFileSync(`${DATA}around/${code}.json`, 'utf8');
    const maps = JSON.parse(near) as Around[];
    expect(maps).toHaveLength(data.frames.length);
    for (const { unit, land, lakes } of maps) {
      expect(unit).toBeGreaterThan(0);
      expect(land.length).toBeGreaterThan(0);
      for (const ring of [...land, ...lakes]) {
        expect(ring.length % 2).toBe(0);
        expect(ring.length).toBeGreaterThanOrEqual(6);
        expect(ring.every(Number.isInteger)).toBe(true);
      }
    }
    size += gzipSync(near).byteLength;
    expect(size + terrain).toBeLessThan(BUDGET);
  });

  it('has its summit in the country, with the win radius of the rules', () => {
    expect(kmOutside(holder, data.summit)).toBeLessThanOrEqual(TOLERANCE_KM);
    expect(data.winKm).toBeCloseTo(winRadiusKm(holder), 0);
    expect(data.maxKm).toBeGreaterThan(data.winKm);
  });
});
