// Every screen and state, as the record of how the game looks.
import { expect, test, type Page } from '@playwright/test';
import {
  hideToasts,
  prepare,
  settle,
  shot,
} from '@joewdavies/minigame-kit/playwright';
import {
  dataFor,
  drawn,
  map,
  MISSES,
  model,
  pixelOf,
  endAt,
  endDialog,
  tapAt as tap,
} from '../e2e/peakle';

const DAY = '2027-02-10T12:00:00+01:00';

async function open(page: Page, theme: 'light' | 'dark', code: string) {
  await prepare(page, { day: DAY, theme });
  await page.route('**/data/index.json', (route) =>
    route.fulfill({ json: [{ code, difficulty: 1 }] }),
  );
  await page.goto('./');
  await drawn(page);
}

/** The hillshade is a separate download: wait until it can be painted. */
const reliefLoaded = (page: Page) =>
  expect(page.getByTestId('land').first()).toHaveAttribute(
    'data-relief',
    'true',
  );

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: load, help and statistics`, async ({ page }) => {
    await open(page, theme, 'CH');
    await settle(page);
    await shot(page, `${theme}-load`);

    await page.getByRole('button', { name: 'Help & About' }).click();
    await settle(page);
    await shot(page, `${theme}-help`);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Open stats' }).click();
    await settle(page);
    await shot(page, `${theme}-stats-empty`);
  });

  test(`${theme}: play and lose`, async ({ page }) => {
    await open(page, theme, 'CH');
    await hideToasts(page);
    await map(page).click({
      position: await pixelOf(page, 'CH', MISSES[0]!),
    });
    await settle(page);
    await shot(page, `${theme}-pin`);
    for (const place of MISSES.slice(0, 5)) await tap(page, 'CH', place);
    await page.getByText('#5', { exact: true }).waitFor();
    await reliefLoaded(page);
    await settle(page);
    await shot(page, `${theme}-all-clues`);

    await endAt(page, 'CH', MISSES[5]!);
    await expect(model(page)).toBeVisible();
    await settle(page);
    await shot(page, `${theme}-lost`);
  });

  test(`${theme}: win on an inset`, async ({ page }) => {
    await open(page, theme, 'ES');
    await settle(page);
    await shot(page, `${theme}-inset`);
    await tap(page, 'ES', dataFor('ES').summit);
    await endDialog(page).waitFor();
    await settle(page);
    await shot(page, `${theme}-popup`);
    await page.getByRole('button', { name: 'See result' }).click();
    await expect(endDialog(page)).toHaveCount(0);
    await expect(model(page)).toBeVisible();
    await page.getByText('Map', { exact: true }).click();
    await reliefLoaded(page);
    await settle(page);
    await shot(page, `${theme}-won`);

    await page.getByRole('button', { name: 'Open stats' }).click();
    await settle(page);
    await shot(page, `${theme}-stats`);
  });
}
