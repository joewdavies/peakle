import { describe, expect, it } from 'vitest';
import {
  cluesAfter,
  decodeTap,
  diagonalKm,
  directionTo,
  distanceKm,
  encodeTap,
  measure,
  winRadiusKm,
} from '../../src/lib/rules';
import { buildCompactShareText } from '../../src/kit-shims/compactShare';
import { country } from './data';

describe('win radius', () => {
  it('is 15 km for small countries', () => {
    expect(winRadiusKm({ bounds: [-100, -60, 100, 60] })).toBe(15);
  });

  it('is 4% of the diagonal for large ones', () => {
    expect(diagonalKm([-300, -400, 300, 400])).toBe(1000);
    expect(winRadiusKm({ bounds: [-300, -400, 300, 400] })).toBeCloseTo(40);
  });

  it('comes from the frame holding the summit, not the mainland', () => {
    const spain = country('ES');
    expect(winRadiusKm(spain.frames[1]!)).toBeLessThan(
      winRadiusKm(spain.frames[0]!),
    );
  });
});

describe('great-circle distance and direction', () => {
  const paris = { lat: 48.8566, lon: 2.3522 };
  const madrid = { lat: 40.4168, lon: -3.7038 };

  it('measures on the globe', () => {
    expect(distanceKm(paris, madrid)).toBeGreaterThan(1045);
    expect(distanceKm(paris, madrid)).toBeLessThan(1060);
    expect(directionTo(paris, madrid)).toBe('SW');
    expect(directionTo(madrid, paris)).toBe('NE');
  });

  it('sets off along the great circle, over the pole if need be', () => {
    // From Alaska to Norway the short way starts northwards, not east.
    expect(directionTo({ lat: 64, lon: -150 }, { lat: 61.6, lon: 8.3 })).toBe(
      'N',
    );
  });

  it('crosses the 180th meridian', () => {
    expect(distanceKm({ lat: 0, lon: 179.5 }, { lat: 0, lon: -179.5 })).toBe(
      distanceKm({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }),
    );
    expect(directionTo({ lat: 0, lon: 179 }, { lat: 0, lon: -179 })).toBe('E');
  });
});

describe('what a tap is worth', () => {
  const swiss = country('CH');
  const { summit } = swiss;

  it('wins inside the radius', () => {
    const near = { lat: summit.lat + 0.1, lon: summit.lon }; // about 11 km
    expect(measure(near, swiss)).toMatchObject({
      correct: true,
      km: 0,
      proximity: 100,
    });
  });

  it('misses outside it, never at 100%', () => {
    const north = { lat: summit.lat + 0.2, lon: summit.lon }; // about 22 km
    const result = measure(north, swiss);
    expect(result.correct).toBe(false);
    expect(result.km).toBe(22);
    expect(result.direction).toBe('S');
    expect(result.proximity).toBeLessThanOrEqual(99);
    expect(result.proximity).toBeGreaterThan(80);
  });

  it('measures a tap on the inset from the mainland', () => {
    const spain = country('ES');
    const madrid = measure({ lat: 40.4, lon: -3.7 }, spain);
    expect(madrid.km).toBeGreaterThan(1700);
    expect(madrid.direction).toBe('SW');
    expect(madrid.proximity).toBeGreaterThan(0);
    expect(measure(spain.summit, spain).correct).toBe(true);
  });
});

describe('saved taps', () => {
  it('survive the round trip', () => {
    const tap = { lat: -3.0758, lon: 37.3533 };
    expect(decodeTap(encodeTap(tap))).toEqual(tap);
  });

  it('ignore anything else', () => {
    for (const text of ['', 'France', '1', '1,2,3', 'a,b']) {
      expect(decodeTap(text)).toBeNull();
    }
  });
});

describe('clues', () => {
  it('arrive after misses 2, 4 and 5', () => {
    expect([0, 1, 2, 3, 4, 5].map(cluesAfter)).toEqual(
      [
        [false, false, false],
        [false, false, false],
        [true, false, false],
        [true, false, false],
        [true, true, false],
        [true, true, true],
      ].map(([rivers, relief, range]) => ({ rivers, relief, range })),
    );
  });
});

describe('share text', () => {
  const share = (won: boolean, proximities: number[]) =>
    buildCompactShareText({
      name: 'Peakle',
      puzzle: 42,
      maxGuesses: 6,
      won,
      proximities,
      url: 'https://joewdavies.github.io/peakle',
    });

  it('shows one square per tap', () => {
    expect(share(true, [30, 70, 100])).toBe(
      'Peakle #42 3/6\n🟥🟨🟩\njoewdavies.github.io/peakle',
    );
  });

  it('marks a loss with X', () => {
    expect(share(false, [1, 2, 3, 4, 5, 99]).split('\n')).toEqual([
      'Peakle #42 X/6',
      '🟥🟥🟥🟥🟥🟨',
      'joewdavies.github.io/peakle',
    ]);
  });
});
