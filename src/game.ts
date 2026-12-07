import {
  createHistoryService,
  type GameConfig,
} from '@joewdavies/minigame-kit';
import { MAX_TAPS } from './lib/rules';

export const game: GameConfig = {
  id: 'peakle', // prefixes every storage key: never change it
  name: 'Peakle',
  firstPuzzle: '2026-12-07', // never move it
  maxGuesses: MAX_TAPS,
  url: 'https://joewdavies.github.io/peakle',
  repoUrl: 'https://github.com/joewdavies/peakle',
  logo: {
    light: './img/peakle-icon.png',
    dark: './img/peakle-icon-darkmode.png',
  },
};

// Stored under "peakleHistory.v1".
export const history = createHistoryService(game.id, game.name);
