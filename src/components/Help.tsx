import { Anchor, Flex, Text } from '@mantine/core';
import { HelpAbout, useLanguage } from '@joewdavies/minigame-kit';
import { DirectionList } from './DirectionList';

export function Help() {
  const { t } = useLanguage();
  const intro = [
    t("Find the highest point of today's country. You have 6 guesses."),
    t('Tap the map to place your pin, tap again to move it, then press Guess.'),
    t('Each miss shows the direction from your pin to the summit.'),
    t(
      'Misses reveal clues: main rivers after 2, relief shading after 4 and the mountain range after 5.',
    ),
    t('A pin near enough wins: within 15 km, or more in large countries.'),
    t(
      'By keyboard: select the map, move the crosshair with the arrow keys and press Enter to place the pin. Plus and minus zoom.',
    ),
  ];
  return (
    <HelpAbout
      rules={
        <Flex direction="column" gap={16}>
          <Text fw={600}>{t('How to play')}</Text>
          {intro.map((sentence) => (
            <Text key={sentence} size="sm">
              {sentence}
            </Text>
          ))}
          <Text fw={500} size="sm">
            {t('Examples:')}
          </Text>
          <DirectionList
            slots={[
              { name: '#1', direction: 'NE', correct: false },
              { name: '#2', direction: 'N', correct: false },
              { name: '#3', direction: 'N', correct: true },
            ]}
            gameStatus="won"
            endRevealDone
            onFinalRevealDone={() => {}}
          />
        </Flex>
      }
      about={<About />}
    />
  );
}

const TERRAIN_CREDITS = [
  'ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736',
  'Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017',
  'Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich',
  'Canada terrain data contains information licensed under the Open Government Licence – Canada',
  'Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers',
  'Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration',
  'Mexico terrain data source: INEGI, Continental relief, 2016',
  'New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved)',
  'Norway terrain data © Kartverket',
  'United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved',
  'United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.',
].join('; ');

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
        (Mapzen,{' '}
        <Anchor href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">
          {t('sources')}
        </Anchor>
        ).
      </Text>
      <Text size="xs" c="dimmed" lang="en">
        {TERRAIN_CREDITS}
      </Text>
      <Text size="sm">
        {t(
          'Borders shown do not imply any position on disputed territories. Where a summit, its height or its owner is disputed, the game follows one common source and takes no side.',
        )}
      </Text>
      <Text size="sm">
        {t(
          'This site uses GoatCounter, a privacy-friendly analytics tool. It does not use cookies or collect personal data. It only collects anonymised usage statistics to understand overall traffic patterns. Your results stay in this browser.',
        )}
      </Text>
    </>
  );
}
