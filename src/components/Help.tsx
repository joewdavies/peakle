import { Anchor, Text } from '@mantine/core';
import {
  HelpAbout,
  HowToPlay,
  useLanguage,
  type GuessView,
} from '@joewdavies/minigame-kit';

const example = (
  tap: number,
  distanceKm: number,
  proximity: number,
  direction: GuessView['direction'],
): GuessView => ({
  name: `#${tap}`,
  distanceKm,
  proximity,
  direction,
  correct: proximity === 100,
});

export function Help() {
  const { t } = useLanguage();
  return (
    <HelpAbout
      rules={
        <HowToPlay
          intro={[
            t("Tap the highest point of today's country. You have 6 taps."),
            t(
              'Each miss shows the distance and direction from your tap to the summit, and how close you were.',
            ),
            t(
              'Misses reveal clues: main rivers after 2, relief shading after 4 and the mountain range after 5.',
            ),
            t(
              'A tap near enough wins: within 15 km, or more in large countries.',
            ),
            t(
              'By keyboard: select the map, move the crosshair with the arrow keys and press Enter. Plus and minus zoom.',
            ),
          ]}
          examples={[
            example(1, 412, 38, 'NE'),
            example(2, 96, 85, 'N'),
            example(3, 0, 100, 'N'),
          ]}
        />
      }
      about={<About />}
    />
  );
}

function About() {
  const { t } = useLanguage();
  return (
    <>
      <Text size="sm">
        {t('Inspired by ')}
        <Anchor href="https://www.nytimes.com/games/wordle/index.html">
          Wordle
        </Anchor>{' '}
        {t('and')}{' '}
        <Anchor href="https://worldle.teuteuf.fr/">Worldle by Teuteuf</Anchor>
      </Text>
      <Text size="sm">
        {t('Borders and rivers:')}{' '}
        <Anchor href="https://www.naturalearthdata.com/">Natural Earth</Anchor>.{' '}
        {t('Summits, heights and ranges:')}{' '}
        <Anchor href="https://www.wikidata.org/">Wikidata</Anchor> (CC0).{' '}
        {t('Relief:')}{' '}
        <Anchor href="https://registry.opendata.aws/terrain-tiles/">
          Terrain Tiles
        </Anchor>{' '}
        (
        <Anchor href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">
          {t('sources')}
        </Anchor>
        ).
      </Text>
      <Text size="sm">
        {t(
          'Borders shown do not imply any position on disputed territories. Where a summit, its height or its owner is disputed, the game follows one common source and takes no side.',
        )}
      </Text>
      <Text size="sm">
        {t('No accounts, ads or tracking. Your results stay in this browser.')}
      </Text>
      <Text size="sm">
        {t('More maps by Joe Davies:')}{' '}
        <Anchor href="https://joewdavies.github.io/">
          joewdavies.github.io
        </Anchor>
      </Text>
    </>
  );
}
