// TEMPORARY SHIM — kit issue https://github.com/joewdavies/minigame-kit/issues/5
// The compact share text: one square per guess, X on a loss. Delete when the
// kit offers it.
import {
  puzzleNumberFor,
  ShareButton,
  todayKeyLocal,
  useGameConfig,
  useUserStats,
  type HistoryService,
} from '@joewdavies/minigame-kit';

const SQUARES = { won: '🟩', near: '🟨', far: '🟥' }; // emoji-ok: share text only
const NEAR = 70;

export function buildCompactShareText(input: {
  name: string;
  puzzle: number;
  maxGuesses: number;
  won: boolean;
  /** One per guess, in order. */
  proximities: number[];
  url: string;
}): string {
  const squares = input.proximities.map((proximity, i) => {
    if (input.won && i === input.proximities.length - 1) return SQUARES.won;
    return proximity >= NEAR ? SQUARES.near : SQUARES.far;
  });
  const tries = input.won ? input.proximities.length : 'X';
  return [
    `${input.name} #${input.puzzle} ${tries}/${input.maxGuesses}`,
    squares.join(''),
    input.url.replace(/^https?:\/\//, ''),
  ].join('\n');
}

export function CompactResultShare({
  history,
  proximity,
}: {
  history: HistoryService;
  /** How near a stored guess was, 0 to 100. */
  proximity: (guess: string) => number;
}) {
  const { name, url, maxGuesses, firstPuzzle } = useGameConfig();
  const last = useUserStats(history, maxGuesses).userStats.lastGame;
  const text = buildCompactShareText({
    name,
    puzzle: puzzleNumberFor(firstPuzzle, last?.date ?? todayKeyLocal()),
    maxGuesses,
    won: last?.result === 'won',
    proximities: (last?.guesses ?? []).map(proximity),
    url,
  });
  return <ShareButton text={text} />;
}
