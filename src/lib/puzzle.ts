// Today's country and its data.
import {
  countriesMap,
  puzzleNumberFor,
  seeded,
  todayKeyLocal,
  type Country,
} from '@joewdavies/minigame-kit';
import { game } from '../game';
import { schedule } from './schedule';
import type { CountryData, IndexEntry } from './types';

export type Puzzle = { day: string; country: Country; data: CountryData };

async function json<T>(path: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${path}`);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return (await response.json()) as T;
}

export async function loadPuzzle(): Promise<Puzzle> {
  const day = todayKeyLocal();
  const index = await json<IndexEntry[]>('index.json');
  const number = puzzleNumberFor(game.firstPuzzle, day);
  const code = schedule(index, number, game.firstPuzzle, seeded).at(-1)!;
  const country = countriesMap.get(code);
  if (!country) throw new Error(`Unknown country ${code}`);
  return {
    day,
    country,
    data: await json<CountryData>(`countries/${code}.json`),
  };
}
