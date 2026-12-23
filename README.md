<div align="center">

<a href="https://joewdavies.github.io/peakle/"><img src="public/android-chrome-192x192.png" alt="Peakle logo" width="112" /></a>

# Peakle

**Find the highest point of today's country.**

A free daily geography game. One puzzle a day, six guesses, no account needed.

[![Play today's puzzle](https://img.shields.io/badge/Play_today's_puzzle-006e5c?style=for-the-badge)](https://joewdavies.github.io/peakle/)

[![CI](https://github.com/joewdavies/peakle/actions/workflows/ci.yml/badge.svg)](https://github.com/joewdavies/peakle/actions/workflows/ci.yml)
[![Licence: Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-blue)](LICENSE)

</div>

<table>
  <tr>
    <td align="center" width="33%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/start-dark.png" />
        <img src="docs/start-light.png" alt="An empty map of Switzerland" width="260" />
      </picture>
      <br /><sub>Tap where the summit is</sub>
    </td>
    <td align="center" width="33%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/playing-dark.png" />
        <img src="docs/playing-light.png" alt="Five guesses with arrows, rivers and relief" width="260" />
      </picture>
      <br /><sub>Each miss points the way</sub>
    </td>
    <td align="center" width="33%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/won-dark.png" />
        <img src="docs/won-light.png" alt="The result, with a 3D model of the Dufourspitze" width="260" />
      </picture>
      <br /><sub>Found it</sub>
    </td>
  </tr>
</table>

## How to play

1. Everyone gets the same country. A new one starts at your local midnight.
2. **Tap the map** where you think the highest point is. Tap again to move the
   pin, then press **Guess**.
3. Each miss shows only the **direction** to the summit, not how far away it is.
4. You win within 15 km of the summit, or within 4% of the country's
   bounding-box diagonal if that is more.

| After    | You also see                   |
| -------- | ------------------------------ |
| 2 misses | The main rivers                |
| 4 misses | Relief shading                 |
| 5 misses | The name of the mountain range |

Where the summit is on a far-off territory (Spain, Denmark, the Netherlands,
Portugal, the United States), that territory is drawn as an inset.

<details>
<summary><b>Zoom and keyboard controls</b></summary>

Pinch, double tap or use the buttons to zoom. With a keyboard, select the map and use:

| Key                                                 | Action                   |
| --------------------------------------------------- | ------------------------ |
| <kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> | Move the crosshair       |
| <kbd>Shift</kbd> + arrow                            | Move in bigger steps     |
| <kbd>Enter</kbd>                                    | Place the pin            |
| <kbd>+</kbd> <kbd>-</kbd> <kbd>0</kbd>              | Zoom in, zoom out, reset |

</details>

## More daily games

<table>
  <tr>
    <td align="center">
      <a href="https://joewdavies.github.io/statle/"><img src="https://raw.githubusercontent.com/joewdavies/statle/main/public/android-chrome-192x192.png" alt="Statle" width="96" /></a>
      <br /><b><a href="https://joewdavies.github.io/statle/">Statle</a></b>
      <br />Guess the country from its statistics.
      <br /><sub><a href="https://github.com/joewdavies/statle">Source code</a></sub>
    </td>
    <td align="center">
      <a href="https://joewdavies.github.io/trainle/"><img src="https://raw.githubusercontent.com/joewdavies/trainle/main/public/android-chrome-192x192.png" alt="Trainle" width="96" /></a>
      <br /><b><a href="https://joewdavies.github.io/trainle/">Trainle</a></b>
      <br />Guess the country from its railways.
      <br /><sub><a href="https://github.com/joewdavies/trainle">Source code</a></sub>
    </td>
  </tr>
</table>

All of them are built on [minigame-kit](https://github.com/joewdavies/minigame-kit).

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
python pipeline/around.py                # the land and lakes around each country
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

| Data                                                           | Source                                                                                                       | Licence                                                                                             |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Borders, rivers, lakes                                         | [Natural Earth](https://www.naturalearthdata.com/) 1:10m                                                     | Public domain                                                                                       |
| Summits, heights, ranges, names                                | [Wikidata](https://www.wikidata.org/)                                                                        | CC0                                                                                                 |
| Cross-check only (not shipped)                                 | [List of elevation extremes by country](https://en.wikipedia.org/wiki/List_of_elevation_extremes_by_country) | CC BY-SA                                                                                            |
| Relief shading and 3D summits                                  | [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Mapzen)                                | Open data, [attribution required](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |
| Borders and names in the 3D model, and towns on the result map | [OpenStreetMap](https://www.openstreetmap.org/copyright), through [Overture Maps](https://overturemaps.org/) | ODbL, © OpenStreetMap contributors                                                                  |

The few positions and heights taken from Wikipedia instead of Wikidata are facts
listed in `overrides.yaml`.

Borders are Natural Earth's German point of view (see
[DECISIONS.md](DECISIONS.md)).

<details>
<summary><b>Terrain Tiles attribution</b></summary>

The tiles are shaded into small grey pictures here, and resampled into a small
height grid around each summit.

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

</details>

The code is under the [Apache 2.0 licence](LICENSE). Design choices are recorded
in [DECISIONS.md](DECISIONS.md).

## Privacy

No cookies, ads or accounts. Your results stay in your browser.
[GoatCounter](https://www.goatcounter.com/) counts visits and wins anonymously.
