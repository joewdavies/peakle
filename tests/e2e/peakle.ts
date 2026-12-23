// Driving a game: which country, where its summit is drawn, and what is shared.
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CountryData, LatLon } from '../../src/lib/types';
import { arrange, BUTTON_GUTTER, project } from '../../src/map/layout';
import { homeFor } from '../../src/map/view';

export const DAY = '2027-02-10T12:00:00+01:00';

export const dataFor = (code: string) =>
  JSON.parse(
    readFileSync(
      fileURLToPath(
        new URL(`../../public/data/countries/${code}.json`, import.meta.url),
      ),
      'utf8',
    ),
  ) as CountryData;

/** Open the game on a fixed day, with `code` as the only country there is. */
export async function open(page: Page, code: string) {
  await page.clock.setFixedTime(new Date(DAY));
  await page.route(/flagcdn\.com|buymeacoffee\.com/, (route) => route.abort());
  await page.route('**/data/index.json', (route) =>
    route.fulfill({ json: [{ code, difficulty: 1 }] }),
  );
  await page.addInitScript(() => {
    const shared = async (text: string) => {
      (window as unknown as { shared: string }).shared = text;
    };
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (data: ShareData) => shared(data.text!),
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: shared },
    });
  });
  await page.goto('./');
  await drawn(page);
}

/** The popup when a round ends, after the confetti. */
export const endDialog = (page: Page) =>
  page.getByRole('dialog', {
    name: /^(You won!|Game over|Gewonnen!|Spiel beendet)$/,
  });

/** The map with all around it: `land` is where the country is. */
export const drawn = (page: Page) =>
  expect(page.getByTestId('land').first()).toHaveAttribute(
    'data-around',
    'true',
  );

export const map = (page: Page) =>
  page.getByRole('application', { name: /^(Map of|Karte von)/ });

/** The 3D summit of the result, once it is drawn. */
export const model = (page: Page) =>
  page.locator('[data-testid="model"][data-ready="true"] canvas');

export const markers = (page: Page) => page.getByTestId('marker');

/** Where a place is on the playing map, in pixels from its corner. */
export async function pixelOf(page: Page, code: string, place: LatLon) {
  const box = (await map(page).boundingBox())!;
  const [width, height] = [Math.round(box.width), Math.round(box.height)];
  const { frames } = dataFor(code);
  const layout = arrange(frames, width - BUTTON_GUTTER, height);
  const [x, y] = project(layout, place);
  const home = homeFor(frames.length > 1, false, width, height);
  return { x: home.k * x + home.x, y: home.k * y + home.y };
}

export const pin = (page: Page) => page.getByTestId('pin');

export const guessButton = (page: Page) =>
  page.getByRole('button', { name: /^(Guess|Tipp|Raten)/ });

/** Place the pin there and guess. */
export async function tapAt(page: Page, code: string, place: LatLon) {
  const position = await pixelOf(page, code, place);
  const taps = await markers(page).count();
  await map(page).click({ position });
  await expect(pin(page)).toBeVisible();
  await guessButton(page).click();
  // The last guess soon swaps the map for the result.
  await expect(
    markers(page).nth(taps).or(page.getByTestId('model')),
  ).toBeAttached();
}

/** The guess that ends the round, and its popup closed. */
export async function endAt(page: Page, code: string, place: LatLon) {
  await tapAt(page, code, place);
  await endDialog(page)
    .getByRole('button', { name: /^(See result|Ergebnis ansehen)$/ })
    .click();
  await expect(endDialog(page)).toHaveCount(0);
}

/** Places in Switzerland far enough from the Dufourspitze to miss. */
export const MISSES: LatLon[] = [
  { lat: 47.37, lon: 8.54 }, // Zurich
  { lat: 46.95, lon: 7.45 }, // Bern
  { lat: 46.85, lon: 9.53 }, // Chur
  { lat: 47.05, lon: 8.31 }, // Lucerne
  { lat: 46.52, lon: 6.63 }, // Lausanne
  { lat: 46.19, lon: 9.02 }, // Bellinzona
];

export async function shared(page: Page) {
  await page.getByRole('button', { name: 'Share result' }).click();
  return page.evaluate(() => (window as unknown as { shared: string }).shared);
}
