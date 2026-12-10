# Peakle

A daily map game: **find the highest point of today's country.**
Play at [joewdavies.github.io/peakle](https://joewdavies.github.io/peakle).

Part of the same family as [Statle](https://github.com/joewdavies/statle) and
[Trainle](https://github.com/joewdavies/trainle), built on
[minigame-kit](https://github.com/joewdavies/minigame-kit).

## How to play

- One country a day, the same for everyone. A new one at local midnight.
- Tap the map where you think the highest point is, tap again to move the pin,
  then press Guess. You have six guesses.
- A guess wins within 15 km of the summit, or within 4% of the country's
  bounding-box diagonal if that is more.
- Each miss shows the distance, the direction to the summit and how close you
  were.
- Clues: the main rivers after 2 misses, relief shading after 4, the name of the
  mountain range after 5.
- Where the summit is on a far-off territory (Spain, Denmark, the Netherlands,
  Portugal, the United States), that territory is drawn as an inset.
- Pinch or use the buttons to zoom. By keyboard: select the map, move the
  crosshair with the arrow keys (Shift for bigger steps) and press Enter to place the
  pin; `+`,
  `-` and `0` zoom.

## Run locally

Needs Node 22 or later.

```sh
npm ci
npm run dev
```

## Checks

```sh
npm run lint        # ESLint, Prettier, no emoji or stray colours
npm run typecheck
npm test            # rules, layout, schedule and every country's data
npm run build
npm run test:e2e    # play-throughs on phone and desktop, 360x640, axe
npm run test:visual # every screen, light and dark
```

The browser tests need `npx playwright install chromium webkit` once.
Screenshots are kept per operating system; after a deliberate change run
`npm run test:visual -- --update-snapshots`.

## Rebuild the data

The processed data in `public/data` is committed, so the site builds without
this.

```sh
python -m venv pipeline/.venv
pipeline/.venv/Scripts/activate          # or: source pipeline/.venv/bin/activate
pip install -r pipeline/requirements.txt
python pipeline/fetch.py --refresh       # downloads into pipeline/cache
python pipeline/build.py                 # writes public/data and report.md
npm test
```

- `pipeline/config.yaml`: countries, win radius, eligibility, difficulty, insets,
  size budget.
- `pipeline/overrides.yaml`: corrections to Wikidata, each with its reason.
- `pipeline/report.md`: what was built, what was left out and where Wikidata and
  Wikipedia differ. Read it before committing new data.

The build fails if a country is over 150 KB or its summit lies outside it.
Adding or removing a country changes the daily schedule, and a unit test shows
when it does.

## Sources and licences

| Data                            | Source                                                                                                       | Licence                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Borders and rivers              | [Natural Earth](https://www.naturalearthdata.com/) 1:10m                                                     | Public domain                                                                                       |
| Summits, heights, ranges, names | [Wikidata](https://www.wikidata.org/)                                                                        | CC0                                                                                                 |
| Cross-check only (not shipped)  | [List of elevation extremes by country](https://en.wikipedia.org/wiki/List_of_elevation_extremes_by_country) | CC BY-SA                                                                                            |
| Relief shading                  | [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Mapzen)                                | Open data, [attribution required](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |

The few positions and heights taken from Wikipedia instead of Wikidata are facts
listed in `overrides.yaml`.

Borders are Natural Earth's German point of view (see
[DECISIONS.md](DECISIONS.md)).

Terrain Tiles attribution, as required (the tiles are shaded into small grey
pictures here):

- ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and
  funded under National Science Foundation awards 1043681, 1559691, and 1542736;
- Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017;
- Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM)
  Österreich;
- Canada terrain data contains information licensed under the Open Government
  Licence – Canada;
- Europe terrain data produced using Copernicus data and information funded by
  the European Union - EU-DEM layers;
- Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric
  Administration;
- Mexico terrain data source: INEGI, Continental relief, 2016;
- New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information
  New Zealand and the New Zealand Government (All rights reserved);
- Norway terrain data © Kartverket;
- United Kingdom terrain data © Environment Agency copyright and/or database
  right 2015. All rights reserved;
- United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data
  courtesy of the U.S. Geological Survey.

The code is under the [Apache 2.0 licence](LICENSE).

Anonymous visit and win counts via [GoatCounter](https://www.goatcounter.com/), with no cookies, ads or accounts. Results stay in your browser.
