// The shape of public/data, as written by pipeline/build.py.
import type { MultiLineString, MultiPolygon } from 'geojson';

export type Names = { en: string; es: string; fr: string; de: string };

export type Difficulty = 1 | 2 | 3;

export type IndexEntry = { code: string; difficulty: Difficulty };

export type FrameData = {
  id: 'main' | 'inset';
  /** Longitude and latitude the equal-area projection is centred on. */
  center: [number, number];
  /** km from the centre in that projection: west, south, east, north. */
  bounds: [number, number, number, number];
  outline: MultiPolygon;
  rivers: MultiLineString;
  /** The hillshade picture covering exactly `bounds`. */
  relief: string;
  /** The territory's name, on an inset. */
  name?: Names;
};

export type Fact =
  | { kind: 'shared'; with: string[] }
  | { kind: 'volcano' }
  | { kind: 'rank'; rank: number; of: number };

export type CountryData = {
  code: string;
  summit: {
    lat: number;
    lon: number;
    elevation: number;
    names: Names;
    /** Title of its English Wikipedia article. */
    wiki: string;
  };
  range: Names | null;
  /** The country, then the inset if the summit is on one. */
  frames: FrameData[];
  winKm: number;
  /** From the summit to the farthest point that can be tapped. */
  maxKm: number;
  fact: Fact;
};

/**
 * What OpenStreetMap has around the summit, in public/data/terrain. Positions
 * are on the model's square: x east and y south, each from -1 to 1.
 */
export type Surroundings = {
  borders: [number, number][][];
  disputed: [number, number][][];
  /** If there is a border, who is where: several places for each name. */
  countries: { code: string; at: [number, number][] }[];
  places: { names: Names; at: [number, number]; peak: boolean }[];
};

export type LatLon = { lat: number; lon: number };
