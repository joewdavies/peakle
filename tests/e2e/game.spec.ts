import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  expectWithoutScrolling,
  SMALL_PHONE,
} from '@joewdavies/minigame-kit/playwright';
import {
  dataFor,
  map,
  markers,
  MISSES,
  open,
  pixelOf,
  shared,
  tapAt,
} from './peakle';

const swiss = dataFor('CH');
const heading = (page: import('@playwright/test').Page) =>
  page.getByRole('region', { name: 'Game result' }).getByRole('heading');

test('winning on the third tap shares three squares', async ({ page }) => {
  await open(page, 'CH');
  await tapAt(page, 'CH', MISSES[0]!);
  await tapAt(page, 'CH', MISSES[1]!);
  await tapAt(page, 'CH', swiss.summit);

  await expect(heading(page)).toHaveText('You won!');
  await expect(page.getByTestId('summit')).toHaveText('Dufourspitze · 4,634 m');
  await expect(page.getByTestId('spike')).toBeAttached();
  await expect(markers(page)).toHaveCount(3);
  const lines = (await shared(page)).split('\n');
  expect(lines[0]).toMatch(/^Peakle #66 3\/6$/);
  expect(lines[1]).toMatch(/^(🟥|🟨){2}🟩$/u);
  expect(lines[2]).toBe('joewdavies.github.io/peakle');
});

test('six misses lose and share X/6', async ({ page }) => {
  await open(page, 'CH');
  for (const place of MISSES) await tapAt(page, 'CH', place);
  await expect(heading(page)).toHaveText('Game over');
  const lines = (await shared(page)).split('\n');
  expect(lines[0]).toBe('Peakle #66 X/6');
  expect(lines[1]).toMatch(/^(🟥|🟨){6}$/u);
});

test('clues arrive after misses 2, 4 and 5', async ({ page }) => {
  await open(page, 'CH');
  const clues = page.getByTestId('map');
  // The announcement repeats the words, so look for the clue's own row.
  const range = page.locator('.stat-clue-box', { hasText: 'Mountain range:' });
  const expected = ['', 'rivers', 'rivers', 'rivers relief', 'rivers relief'];

  await expect(clues).toHaveAttribute('data-clues', '');
  await expect(page.locator('.peak-rivers, .peak-relief')).toHaveCount(0);
  for (const [i, shown] of expected.entries()) {
    await expect(range).toHaveCount(0);
    await tapAt(page, 'CH', MISSES[i]!);
    await expect(clues).toHaveAttribute('data-clues', shown);
  }
  await expect(range).toBeVisible();
});

test('a tap outside the country is refused, not counted', async ({ page }) => {
  await open(page, 'CH');
  await map(page).click({ position: { x: 3, y: 3 } });
  await map(page).click({ position: { x: 3, y: 3 } });
  await expect(page.getByText('Tap inside the country.')).toHaveCount(1);
  await expect(markers(page)).toHaveCount(0);
});

test('dragging pans the zoomed map without tapping', async ({ page }) => {
  await open(page, 'CH');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const box = (await map(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 20, { steps: 4 });
  await page.mouse.up();
  await expect(markers(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset view' }).click();
});

test('a summit on an inset is won by tapping it', async ({ page }) => {
  await open(page, 'ES');
  await expect(page.getByText('Canary Islands')).toBeAttached();
  await tapAt(page, 'ES', { lat: 40.42, lon: -3.7 });
  await tapAt(page, 'ES', dataFor('ES').summit);
  await expect(heading(page)).toHaveText('You won!');
});

test('the keyboard crosshair places a winning tap', async ({ page }) => {
  await open(page, 'CH');
  const target = await pixelOf(page, 'CH', swiss.summit);
  const box = (await map(page).boundingBox())!;
  await map(page).focus();
  await page.keyboard.press('ArrowLeft'); // the first press shows it
  await expect(page.getByTestId('crosshair')).toBeVisible();
  await expect(page.getByTestId('announcer')).toHaveText('centre');

  const steps = (from: number, to: number) => Math.round((to - from) / 8);
  const across = steps(box.width / 2, target.x);
  const down = steps(box.height / 2, target.y);
  for (let i = 0; i < Math.abs(across); i++) {
    await page.keyboard.press(across < 0 ? 'ArrowLeft' : 'ArrowRight');
  }
  for (let i = 0; i < Math.abs(down); i++) {
    await page.keyboard.press(down < 0 ? 'ArrowUp' : 'ArrowDown');
  }
  await expect(page.getByTestId('announcer')).toHaveText(/south/);
  await page.keyboard.press('Enter');
  await expect(heading(page)).toHaveText('You won!');
});

test('each miss is spoken', async ({ page }) => {
  await open(page, 'CH');
  await tapAt(page, 'CH', MISSES[0]!);
  await expect(page.getByTestId('announcer')).toHaveText(
    /^#1, \d+ km, south, \d+%\.$/,
  );
});

test('a reload mid-game resumes it', async ({ page }) => {
  await open(page, 'CH');
  await tapAt(page, 'CH', MISSES[0]!);
  await tapAt(page, 'CH', MISSES[1]!);
  await page.reload();
  await expect(markers(page)).toHaveCount(2);
  await expect(page.getByText('3 / 6')).toBeVisible();
  await expect(page.getByTestId('map')).toHaveAttribute('data-clues', 'rivers');
  await tapAt(page, 'CH', swiss.summit);
  await expect(heading(page)).toHaveText('You won!');
});

test('a finished game shows its result on reload', async ({ page }) => {
  await open(page, 'CH');
  await tapAt(page, 'CH', swiss.summit);
  await expect(heading(page)).toHaveText('You won!');
  await page.reload();
  await expect(heading(page)).toHaveText('You won!');
  await expect(map(page)).toHaveCount(0);
  expect((await shared(page)).split('\n')[0]).toBe('Peakle #66 1/6');
});

/** Places in Denmark, whose summit is in Greenland. */
const DANISH_MISSES = [
  { lat: 56.0, lon: 9.3 },
  { lat: 55.4, lon: 10.4 },
  { lat: 55.5, lon: 11.8 },
  { lat: 57.0, lon: 9.9 },
  { lat: 56.2, lon: 10.2 },
  { lat: 55.7, lon: 9.0 },
];

// The fullest set of clues, in the longest language, on the smallest phone.
for (const [code, language] of [
  ['CH', 'en'],
  ['CH', 'de'],
  ['DK', 'de'],
] as const) {
  test(`360x640 needs no scrolling: ${code} in ${language}`, async ({
    page,
  }) => {
    test.slow(); // it waits out all six reveals
    await page.setViewportSize(SMALL_PHONE);
    await page.addInitScript(
      (value) => localStorage.setItem('peakle-lang', value),
      language,
    );
    await open(page, code);
    const places = code === 'CH' ? MISSES : DANISH_MISSES;
    const game = page.getByTestId('map');
    for (let i = 0; i < 5; i++) {
      await tapAt(page, code, places[i]!);
      const row = page.getByText(`#${i + 1}`, { exact: true });
      await row.waitFor();
      await expectWithoutScrolling(page, game, row);
    }
    await tapAt(page, code, places[5]!);
    const result = page.getByRole('region', {
      name: language === 'de' ? /Ergebnis|Spiel/ : 'Game result',
    });
    await result.waitFor();
    await expectWithoutScrolling(
      page,
      result.getByRole('heading'),
      result.getByRole('button').filter({ hasText: /Share|teilen/i }),
    );
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`no accessibility violations, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await open(page, 'ES');
    const check = async () =>
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
        ).violations,
      ).toEqual([]);
    await check();
    await tapAt(page, 'ES', dataFor('ES').summit);
    await page.getByRole('region', { name: 'Game result' }).waitFor();
    await check();
  });
}
