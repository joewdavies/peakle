// The rules of Peakle: what a tap is worth, and what a miss reveals. Pure, so
// both the app and the tests use it.
import { getDistance, getGreatCircleBearing } from 'geolib';
import type { CountryData, FrameData, LatLon } from './types';

export const MAX_TAPS = 6;
export const WIN_MIN_KM = 15;
export const WIN_SHARE = 0.04;

/** The diagonal of a frame's bounding box, in km. */
export function diagonalKm([west, south, east, north]: FrameData['bounds']) {
  return Math.hypot(east - west, north - south);
}

/** A tap this close to the summit wins: `frame` is the one holding it. */
export function winRadiusKm(frame: Pick<FrameData, 'bounds'>) {
  return Math.max(WIN_MIN_KM, WIN_SHARE * diagonalKm(frame.bounds));
}

const point = ({ lat, lon }: LatLon) => ({ latitude: lat, longitude: lon });

/** Great-circle distance in km. */
export function distanceKm(from: LatLon, to: LatLon) {
  return getDistance(point(from), point(to)) / 1000;
}

const DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** The compass point the great circle to `to` sets off in. */
export function directionTo(from: LatLon, to: LatLon): Direction {
  const bearing = getGreatCircleBearing(point(from), point(to));
  return DIRECTIONS[Math.round(bearing / 45) % 8]!;
}

export type Measured = {
  km: number;
  /** 0 to 99 for a miss, 100 for a win. */
  proximity: number;
  direction: Direction;
  correct: boolean;
};

export function measure(
  tap: LatLon,
  data: Pick<CountryData, 'summit' | 'maxKm' | 'frames'>,
): Measured {
  const km = distanceKm(tap, data.summit);
  const correct = km <= winRadiusKm(data.frames[data.frames.length - 1]!);
  const share = 1 - km / data.maxKm;
  return {
    km: correct ? 0 : Math.round(km),
    proximity: correct
      ? 100
      : Math.max(0, Math.min(99, Math.round(share * 100))),
    direction: directionTo(tap, data.summit),
    correct,
  };
}

/** How a tap is saved: the kit stores guesses as text. */
export const encodeTap = ({ lat, lon }: LatLon) =>
  `${lat.toFixed(4)},${lon.toFixed(4)}`;

export function decodeTap(text: string): LatLon | null {
  const [lat, lon, rest] = text.split(',');
  const tap = { lat: Number(lat), lon: Number(lon) };
  return lat && lon && rest === undefined && Object.values(tap).every(isFinite)
    ? tap
    : null;
}

export type Clues = { rivers: boolean; relief: boolean; range: boolean };

/** What a number of misses has revealed. */
export const cluesAfter = (misses: number): Clues => ({
  rivers: misses >= 2,
  relief: misses >= 4,
  range: misses >= 5,
});
