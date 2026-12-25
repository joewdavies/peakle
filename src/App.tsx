import { Button, Center, Flex, Loader, Text } from '@mantine/core';
import {
  IconBulb,
  IconMountain,
  IconRipple,
  IconRulerMeasure,
  IconTrekking,
} from '@tabler/icons-react';
import {
  announce,
  AnswerCard,
  ClueCard,
  ClueRow,
  countriesMap,
  EndDialog,
  GameLayout,
  GameResultSection,
  GameStatus,
  getCountryName,
  GuessList,
  Header,
  MoreDailyGames,
  ResultShare,
  StatsModal,
  useDailyGame,
  useLanguage,
  type Language,
} from '@joewdavies/minigame-kit';
import { notifications } from '@mantine/notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Help } from './components/Help';
import { game, history } from './game';
import { useGameEvents } from './lib/analytics';
import { loadPuzzle, type Puzzle } from './lib/puzzle';
import {
  cluesAfter,
  decodeTap,
  encodeTap,
  MAX_TAPS,
  measure,
} from './lib/rules';
import type { CountryData, LatLon } from './lib/types';
import { PeakMap } from './map/PeakMap';
import { PeakReveal } from './map/PeakReveal';

export function App() {
  const { t } = useLanguage();
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    document.title = `${game.name} — ${t("Find today's highest point!")}`;
  }, [t]);

  const load = useCallback(() => {
    loadPuzzle().then(setPuzzle, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (puzzle) return <Game {...puzzle} />;

  return (
    <Center mih="60vh">
      {failed ? (
        <Flex direction="column" align="center" gap={10} role="alert">
          <Text>{t('The map data could not be loaded.')}</Text>
          <Button
            onClick={() => {
              setFailed(false);
              load();
            }}
          >
            {t('Try again')}
          </Button>
        </Flex>
      ) : (
        <Loader aria-label={t('Loading…')} />
      )}
    </Center>
  );
}

const height = (data: CountryData, language: Language) =>
  `${data.summit.elevation.toLocaleString(language)} m`;

function factText(
  data: CountryData,
  language: Language,
  t: (key: string) => string,
) {
  const { fact } = data;
  if (fact.kind === 'volcano') return t('This high point is a volcano.');
  if (fact.kind === 'rank') {
    return t('By height it is number {rank} of {of} national high points.')
      .replace('{rank}', String(fact.rank))
      .replace('{of}', String(fact.of));
  }
  const names = fact.with.map((code) => {
    const other = countriesMap.get(code);
    return other ? getCountryName(other, language) : code;
  });
  return t('It is also the highest point of {countries}.').replace(
    '{countries}',
    new Intl.ListFormat(language).format(names),
  );
}

function Game({ day, country, data }: Puzzle) {
  const { t, language } = useLanguage();
  const {
    guesses,
    setGuesses,
    guessCount,
    setGuessCount,
    gameStatus,
    setGameStatus,
    over,
    endRevealDone,
    finishReveal,
    resultRef,
    restoredFinished,
  } = useDailyGame({ answer: country, history, day });
  useGameEvents(gameStatus, guessCount);

  const name = getCountryName(country, language);
  const measured = guesses.map((guess) => {
    const tap = decodeTap(guess);
    return tap ? { ...tap, ...measure(tap, data) } : null;
  });
  const taps = measured.slice(0, guessCount).flatMap((tap) => tap ?? []);
  const revealed = over && endRevealDone;
  // The last tap reveals no clue of its own: the result shows everything.
  const clues = cluesAfter(over ? guessCount - 1 : guessCount);

  // A tap places or moves the pin; only the Guess button spends a guess.
  const [pin, setPin] = useState<LatLon | null>(null);

  const guess = () => {
    if (over || guessCount >= MAX_TAPS) return;
    if (!pin) {
      notifications.show({
        id: 'no-pin',
        color: 'red',
        message: t('Tap the map to place your pin first.'),
      });
      return;
    }
    setPin(null);
    const text = encodeTap(pin);
    const next = [...guesses];
    next[guessCount] = text;
    setGuesses(next);
    setGuessCount(guessCount + 1);
    if (measure(decodeTap(text)!, data).correct) setGameStatus(GameStatus.Won);
    else if (guessCount === MAX_TAPS - 1) setGameStatus(GameStatus.Lost);
  };

  // Clues drawn on the map are only seen, so say they arrived.
  const said = useRef(guessCount);
  useEffect(() => {
    if (guessCount === said.current || over) return;
    said.current = guessCount;
    if (guessCount === 2) {
      announce(
        data.frames.some((f) => f.rivers.coordinates.length)
          ? t('New clue: the main rivers are on the map.')
          : t('New clue: no major rivers here.'),
      );
    } else if (guessCount === 4) {
      announce(t('New clue: relief shading is on the map.'));
    } else if (guessCount === 5) {
      announce(
        `${t('Mountain range')}: ${data.range?.[language] ?? t('none named')}.`,
      );
    }
  }, [guessCount, over, data, language, t]);

  const hasRivers = data.frames.some((f) => f.rivers.coordinates.length);

  const share = (
    <ResultShare
      directionOnly
      history={history}
      measure={(saved) => {
        const place = decodeTap(saved);
        return place ? measure(place, data) : null;
      }}
    />
  );

  return (
    <GameLayout
      header={
        <Header help={<Help />} stats={<StatsModal service={history} />} />
      }
      prompt={t('Find the highest point in {country}').replace(
        '{country}',
        name,
      )}
      playing={!over}
      about={[
        t(
          'Peakle is a free daily geography game. Find the country’s highest point on the map, in up to 6 tries.',
        ),
        t(
          'Place your pin and guess. Each miss shows which direction the summit is in, and more clues appear as you go, such as the main rivers, relief shading and the mountain range.',
        ),
        t('Everyone gets the same country, and a new one arrives at midnight.'),
      ]}
    >
      {revealed ? (
        <>
          <GameResultSection ref={resultRef} gameStatus={gameStatus}>
            <Flex direction="column" gap="var(--mgk-gap)">
              <AnswerCard
                answer={{
                  code: country.code,
                  name: data.summit.wiki,
                  label: data.summit.names[language],
                }}
                gameStatus={gameStatus}
                guessCount={guessCount}
                detail={`${height(data, language)} · ${name}`}
                showFlag={false}
                share={share}
              />
              <PeakReveal
                data={data}
                country={name}
                taps={taps}
                clues={cluesAfter(MAX_TAPS)}
              />
            </Flex>
          </GameResultSection>
          <ClueCard title={t('Factsheet')}>
            <ClueRow
              icon={<IconMountain size={20} />}
              label={t('Highest point')}
            >
              {data.summit.names[language]}
            </ClueRow>
            <ClueRow icon={<IconRulerMeasure size={20} />} label={t('Height')}>
              {height(data, language)}
            </ClueRow>
            <ClueRow
              icon={<IconTrekking size={20} />}
              label={t('Mountain range')}
            >
              {data.range?.[language] ?? t('none named')}
            </ClueRow>
            <ClueRow icon={<IconBulb size={20} />} label={t('Fact')}>
              {factText(data, language, t)}
            </ClueRow>
          </ClueCard>
          <MoreDailyGames />
        </>
      ) : (
        <ClueCard
          title={t('Clues')}
          badge={`${Math.min(guessCount + 1, MAX_TAPS)} / ${MAX_TAPS}`}
        >
          <PeakMap
            data={data}
            country={name}
            taps={taps}
            clues={clues}
            pin={pin}
            onTap={over ? undefined : setPin}
          />
          {/* One clue line at a time, to leave room for the latest hint. */}
          {clues.rivers && !hasRivers && !clues.range && (
            <ClueRow icon={<IconRipple size={20} />} label={t('Rivers')} isNew>
              {t('no major rivers here')}
            </ClueRow>
          )}
          {clues.range && (
            <ClueRow
              icon={<IconTrekking size={20} />}
              label={t('Mountain range')}
              isNew
            >
              {data.range?.[language] ?? t('none named')}
            </ClueRow>
          )}
        </ClueCard>
      )}

      {!over && (
        <Button size="md" fullWidth onClick={guess}>
          {t('Guess')}
        </Button>
      )}

      <GuessList
        slots={measured.map((tap, i) =>
          tap
            ? {
                name: `#${i + 1}`,
                distanceKm: tap.km,
                proximity: tap.proximity,
                direction: tap.direction,
                correct: tap.correct,
              }
            : null,
        )}
        guessCount={guessCount}
        gameStatus={gameStatus}
        endRevealDone={endRevealDone}
        onFinalRevealDone={finishReveal}
        directionOnly
      />

      <EndDialog
        gameStatus={gameStatus}
        ready={revealed && !restoredFinished}
        resultRef={resultRef}
        headline={data.summit.names[language]}
        score={`${guessCount}/${MAX_TAPS}`}
        share={share}
      />
    </GameLayout>
  );
}
