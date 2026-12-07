import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CountryData, IndexEntry } from '../../src/lib/types';

export const DATA = fileURLToPath(
  new URL('../../public/data/', import.meta.url),
);

const read = <T>(path: string) =>
  JSON.parse(readFileSync(DATA + path, 'utf8')) as T;

export const index = () => read<IndexEntry[]>('index.json');
export const country = (code: string) =>
  read<CountryData>(`countries/${code}.json`);
