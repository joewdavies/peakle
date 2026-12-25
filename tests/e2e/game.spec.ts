import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  expectWithoutScrolling,
  SMALL_PHONE,
} from '@joewdavies/minigame-kit/playwright';
import {
  dataFor,
  endAt,
  endDialog,
  guessButton,
  map,
  markers,
  model,
  MISSES,
  open,
  pin,
  pixelOf,
  shared,
  tapAt,
} from './peakle';

const swiss = dataFor('CH');
const heading = (page: import('@playwright/test').Page) =>
  page
    .getByRole('region', { name: 'Game result' })
    .getByRole('heading')
    .first();

test('winning on the third guess: card and share text agree', async ({
  page,
}) => {
  await open(page, 'CH');
  await tapAt(page, 'CH', MISSES[0]!);
  await tapAt(page, 'CH', MISSES[1]!);
  await endAt(page, 'CH', swiss.summit);

  await expect(heading(page)).toHaveText('You won!');
  const result = page.getByRole('region', { name: 'Game result' });
  // The card's headline, before the label on the model.
  await expect(
    result.getByText('Dufourspitze', { exact: true }).first(),
  ).toBeVisible();
  await expect(result.getByText('4,634 m · Switzerland')).toBeVisible();
  await expect(model(page)).toBeVisible();
  await page.getByText('Map', { exact: true }).click();
  await expect(model(page)).toBeHidden();
  await expect(page.getByTestId('spike')).toBeAttached();
  await expect(markers(page)).toHaveCount(3);
  await expect(page.getByText('3/6', { exact: true })).toBeVisible();
  const lines = (await shared(page)).split('\n');
  expect(lines[0]).toBe('Peakle #66 3/6');
  expect(lines[4]).toBe('🎯🎉');
  expect(lines.at(-1)).toBe('https://joewdavies.github.io/peakle');
});

test('six misses lose: card and share text agree', async ({ page }) => {
  await open(page, 'CH');
  for (const place of MISSES.slice(0, 5)) await tapAt(page, 'CH', place);
  await endAt(page, 'CH', MISSES[5]!);
  await expect(heading(page)).toHaveText('Game over');
  await expect(page.getByText('6/6', { exact: true })).toBeVisible();
  const lines = (await shared(page)).split('\n');
  expect(lines[0]).toMatch(/^Peakle #66 6\/6$/);
  expect(lines.slice(2, 8)).toHaveLength(6);
});

test('a tap places or moves the pin; only Guess spends a guess', async ({
  page,
}) => {
  await open(page, 'CH');
  await guessButton(page).click();
  await expect(
    page.getByText('Tap the map to place your pin first.'),
  ).toBeVisible();

  const place = async (at: (typeof MISSES)[number]) =>
    map(page).click({ position: await pixelOf(page, 'CH', at) });
  await place(MISSES[0]!);
  const first = await pin(page).boundingBox();
  await place(MISSES[1]!);
  await expect(pin(page)).toHaveCount(1);
  expect(await pin(page).boundingBox()).not.toEqual(first);
  await expect(markers(page)).toHaveCount(0);
  await expect(page.getByText('1 / 6')).toBeVisible();

  await guessButton(page).click();
  await expect(markers(page)).toHaveCount(1);
  await expect(pin(page)).toHaveCount(0);
});

test('a pinch places no pin', async ({ page, browserName, hasTouch }) => {
  test.skip(browserName !== 'chromium' || !hasTouch, 'needs Chromium touch');
  await open(page, 'CH');
  const box = (await map(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const session = await page.context().newCDPSession(page);
  const touch = (type: string, spread: number[]) =>
    session.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart',
      touchPoints: spread.map((dx, id) => ({ x: x + dx, y, id })),
    });
  await touch('touchStart', [-20]);
  await touch('touchStart', [-20, 20]);
  await touch('touchMove', [-60, 60]);
  await touch('touchEnd', []);
  await expect(page.getByRole('button', { name: 'Reset view' })).toBeVisible();
  await expect(pin(page)).toHaveCount(0);
});

test('a double tap zooms, and leaves the pin where it was', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'CH');
  const land = page.getByTestId('land').first();
  const width = (await land.boundingBox())!.width;
  const at = await pixelOf(page, 'CH', MISSES[0]!);
  await map(page).dblclick({ position: at });
  await expect
    .poll(async () => (await land.boundingBox())!.width)
    .toBeCloseTo(width * 2, 0);
  await expect(pin(page)).toHaveCount(0);
  await expect(markers(page)).toHaveCount(0);

  // A pin already there stays on its place, also after a double tap elsewhere.
  await page.getByRole('button', { name: 'Reset view' }).click();
  await map(page).click({ position: at });
  await expect(pin(page)).toBeVisible();
  const inLand = async () => {
    const [p, l] = [
      (await pin(page).boundingBox())!,
      (await land.boundingBox())!,
    ];
    return (p.x + p.width / 2 - l.x) / l.width;
  };
  const before = await inLand();
  await page.waitForTimeout(400);
  await map(page).dblclick({
    position: await pixelOf(page, 'CH', MISSES[2]!),
  });
  await expect
    .poll(async () => (await land.boundingBox())!.width)
    .toBeCloseTo(width * 2, 0);
  expect(await inLand()).toBeCloseTo(before, 1);
  await expect(markers(page)).toHaveCount(0);
});

/** Whether the map has the colour of the rivers inside the country. */
const riversDrawn = (page: import('@playwright/test').Page) =>
  map(page).evaluate((element: HTMLCanvasElement) => {
    const probe = document.createElement('canvas').getContext('2d')!;
    probe.fillStyle =
      getComputedStyle(element).getPropertyValue('--mgk-map-water');
    probe.fillRect(0, 0, 1, 1);
    const water = probe.getImageData(0, 0, 1, 1).data;
    const { data } = element
      .getContext('2d')!
      .getImageData(0, 0, element.width, element.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4)
      if ([0, 1, 2].every((c) => Math.abs(water[c]! - data[i + c]!) <= 3))
        count++;
    return count;
  });

/** Whether the Swiss half of Lake Geneva has the colour of water. */
const lakeDrawn = async (page: import('@playwright/test').Page) => {
  const at = await pixelOf(page, 'CH', { lat: 46.48, lon: 6.7 });
  return map(page).evaluate((element: HTMLCanvasElement, { x, y }) => {
    const probe = document.createElement('canvas').getContext('2d')!;
    probe.fillStyle =
      getComputedStyle(element).getPropertyValue('--mgk-map-sea');
    probe.fillRect(0, 0, 1, 1);
    const sea = probe.getImageData(0, 0, 1, 1).data;
    const scale = element.width / element.clientWidth;
    const { data } = element
      .getContext('2d')!
      .getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1);
    return [0, 1, 2].every((c) => Math.abs(sea[c]! - data[c]!) <= 3);
  }, at);
};

test('clues arrive after misses 2, 4 and 5', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/data/relief/')) asked.push(request.url());
  });
  await open(page, 'CH');
  const clues = page.locator('.peak-map');
  const land = page.getByTestId('land').first();
  // The announcement repeats the words, so look for the clue's own row.
  const range = page.locator('.stat-clue-box', { hasText: 'Mountain range:' });
  const expected = ['', 'rivers', 'rivers', 'rivers relief', 'rivers relief'];

  await expect(clues).toHaveAttribute('data-clues', '');
  for (const [i, shown] of expected.entries()) {
    await expect(range).toHaveCount(0);
    // Nothing is drawn, or even asked for, before its turn.
    if (i < 2) {
      expect(await riversDrawn(page)).toBe(0);
      expect(await lakeDrawn(page)).toBe(false);
    } else {
      await expect.poll(() => riversDrawn(page)).toBeGreaterThan(100);
      if (i < 4) await expect.poll(() => lakeDrawn(page)).toBe(true);
    }
    if (i < 4) {
      expect(asked).toEqual([]);
      await expect(land).not.toHaveAttribute('data-relief');
    }
    await tapAt(page, 'CH', MISSES[i]!);
    await expect(clues).toHaveAttribute('data-clues', shown);
  }
  await expect(range).toBeVisible();
});

test('a tap outside the country is refused, not counted', async ({ page }) => {
  await open(page, 'CH');
  await map(page).click({ position: { x: 3, y: 3 } });
  // Further off than the two taps of a double tap.
  await map(page).click({ position: { x: 3, y: 60 } });
  await expect(page.getByText('Tap inside the country.')).toHaveCount(1);
  await expect(pin(page)).toHaveCount(0);
});

test('dragging pans the zoomed map without placing a pin', async ({ page }) => {
  await open(page, 'CH');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const box = (await map(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 20, { steps: 4 });
  await page.mouse.up();
  await expect(pin(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset view' }).click();
});

test('a summit on an inset is won by tapping it', async ({ page }) => {
  await open(page, 'ES');
  await expect(page.getByText('Canary Islands')).toBeAttached();
  await tapAt(page, 'ES', { lat: 40.42, lon: -3.7 });
  await tapAt(page, 'ES', dataFor('ES').summit);
  await expect(heading(page)).toHaveText('You won!');
});

test('the keyboard crosshair places a winning pin', async ({ page }) => {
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
  await expect(page.getByTestId('announcer')).toHaveText(/^Pin placed: /);
  await guessButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(heading(page)).toHaveText('You won!');
});

test('each miss is spoken', async ({ page }) => {
  await open(page, 'CH');
  await tapAt(page, 'CH', MISSES[0]!);
  await expect(page.getByTestId('announcer')).toHaveText(/#1, south\.$/);
});

test('a reload mid-game resumes it', async ({ page }) => {
  await open(page, 'CH');
  await tapAt(page, 'CH', MISSES[0]!);
  await tapAt(page, 'CH', MISSES[1]!);
  await page.reload();
  await expect(markers(page)).toHaveCount(2);
  await expect(page.getByText('3 / 6')).toBeVisible();
  await expect(page.locator('.peak-map')).toHaveAttribute(
    'data-clues',
    'rivers',
  );
  await endAt(page, 'CH', swiss.summit);
  await expect(heading(page)).toHaveText('You won!');
});

test('the end popup has the answer and the other games, once', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'CH');
  await tapAt(page, 'CH', swiss.summit);
  const popup = endDialog(page);
  await expect(popup).toBeVisible();
  await expect(popup.getByText('Dufourspitze')).toBeVisible();
  await expect(popup.getByText('1/6')).toBeVisible();
  for (const game of ['Trainle', 'Statle', 'Crossworld'])
    await expect(popup.getByRole('link', { name: game })).toBeVisible();
  await popup.getByRole('button', { name: 'See result' }).click();
  await expect(popup).toHaveCount(0);

  await page.reload();
  await expect(heading(page)).toHaveText('You won!');
  await page.waitForTimeout(500);
  await expect(popup).toHaveCount(0);
});

test('a finished game shows its result on reload', async ({ page }) => {
  await open(page, 'CH');
  await endAt(page, 'CH', swiss.summit);
  await expect(heading(page)).toHaveText('You won!');
  await page.reload();
  await expect(heading(page)).toHaveText('You won!');
  await expect(map(page)).toHaveCount(0);
  expect((await shared(page)).split('\n')[0]).toBe('Peakle #66 1/6');
});

test('the 3D model turns, pauses and gives way to the map', async ({
  page,
  browserName,
}) => {
  test.skip(
    !!process.env.CI && browserName === 'webkit',
    'without a GPU the model starts still',
  );
  await page.addInitScript(() => {
    const counted = window as unknown as { draws: number };
    counted.draws = 0;
    const draw = WebGLRenderingContext.prototype.drawElements;
    WebGLRenderingContext.prototype.drawElements = function (...args) {
      counted.draws += 1;
      draw.apply(this, args);
    };
  });
  await open(page, 'CH');
  await endAt(page, 'CH', swiss.summit);
  await expect(model(page)).toBeVisible();
  const pause = page.getByRole('button', { name: 'Pause rotation' });
  const start = page.getByRole('button', { name: 'Start rotation' });
  if (await start.isVisible()) await start.click(); // a slow machine
  await pause.scrollIntoViewIfNeeded();
  const turned = () =>
    page.evaluate(() => (window as unknown as { draws: number }).draws);
  const before = await turned();
  await expect.poll(turned).toBeGreaterThan(before);
  await expect(page.getByTestId('peak-label')).toHaveText('Dufourspitze');

  await pause.click();
  await expect(
    page.getByRole('button', { name: 'Start rotation' }),
  ).toBeVisible();
  await page.waitForTimeout(100);
  const paused = await turned();
  await page.waitForTimeout(300);
  expect(await turned()).toBe(paused);

  const box = (await model(page).boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 100);
  await page.mouse.up();
  expect(await turned()).toBeGreaterThan(paused);

  await page.getByRole('radio', { name: '3D model' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('spike')).toBeAttached();
  await page.keyboard.press('ArrowLeft');
  await expect(model(page)).toBeVisible();
});

/** How far apart the first place and the summit are drawn. */
const spread = async (page: import('@playwright/test').Page) => {
  const [summit, place] = await Promise.all([
    page.getByTestId('peak-label').boundingBox(),
    page.locator('.peak-place').first().boundingBox(),
  ]);
  return Math.hypot(
    place!.x + place!.width / 2 - summit!.x - summit!.width / 2,
    place!.y + place!.height - summit!.y - summit!.height,
  );
};

test('the model zooms with its buttons', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'CH');
  await endAt(page, 'CH', swiss.summit);
  await expect(model(page)).toBeVisible();
  const before = await spread(page);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  expect(await spread(page)).toBeGreaterThan(before * 1.3);
  await page.getByRole('button', { name: 'Zoom out' }).click();
  expect(await spread(page)).toBeCloseTo(before, 0);
});

test('the wheel zooms the model, without a key', async ({ page, hasTouch }) => {
  test.skip(hasTouch, 'needs a mouse');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'CH');
  await endAt(page, 'CH', swiss.summit);
  await expect(model(page)).toBeVisible();
  const before = await spread(page);
  const box = (await model(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => spread(page)).toBeGreaterThan(before * 1.3);
});

test('the map goes full screen and comes back', async ({ page }) => {
  await open(page, 'CH');
  const view = page.viewportSize()!;
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  const full = page.getByRole('dialog', { name: 'Full screen map' });
  await expect
    .poll(async () => (await full.boundingBox())!.width)
    .toBe(view.width);
  expect((await full.boundingBox())!.height).toBe(view.height);
  await page.getByRole('button', { name: 'Exit full screen' }).click();
  await expect(full).toHaveCount(0);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(full).toHaveCount(0);
});

test('at the end the map names towns and zooms with its buttons', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'CH');
  await endAt(page, 'CH', swiss.summit);
  await page.getByText('Map', { exact: true }).click();
  const towns = page.locator('.peak-town');
  await expect(towns.first()).toBeVisible();
  expect(await towns.count()).toBeLessThanOrEqual(5);
  const land = page.getByTestId('land').first();
  const width = (await land.boundingBox())!.width;

  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect
    .poll(async () => (await land.boundingBox())!.width)
    .toBeGreaterThan(width * 1.3);
  // The result stays: no pin is placed, and no guess added.
  await expect(markers(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect
    .poll(async () => (await land.boundingBox())!.width)
    .toBeCloseTo(width, 0);
});

test('at the end the map zooms with the wheel, pans, and names places', async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, 'needs a mouse');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'CH');
  await endAt(page, 'CH', swiss.summit);
  await page.getByText('Map', { exact: true }).click();
  const land = page.getByTestId('land').first();
  await expect(land).toBeVisible();

  // Zoomed in on the summit, the places around it are named too.
  const spike = (await page.getByTestId('spike').boundingBox())!;
  await page.mouse.move(spike.x + spike.width / 2, spike.y + spike.height);
  await page.mouse.wheel(0, -400);
  await page.mouse.wheel(0, -400);
  await expect(
    page.locator('.peak-town').filter({ hasText: 'Zermatt' }),
  ).toBeVisible();

  const box = (await page.getByTestId('map').boundingBox())!;
  const at = (await land.boundingBox())!.x;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2);
  await page.mouse.up();
  await expect
    .poll(async () => (await land.boundingBox())!.x)
    .toBeGreaterThan(at + 30);
  await expect(markers(page)).toHaveCount(1);
});

test('the model names the country on each side of the border', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'ZA');
  await endAt(page, 'ZA', dataFor('ZA').summit);
  await expect(model(page)).toBeVisible();
  const side = (name: string) =>
    page.locator('.peak-country[style*="opacity: 1"]', { hasText: name });
  for (const zoom of [false, true]) {
    if (zoom) await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(side('South Africa')).toHaveCount(1);
    await expect(side('Lesotho')).toHaveCount(1);
  }
});

test('two fingers zoom the model', async ({ page, browserName, hasTouch }) => {
  test.skip(browserName !== 'chromium' || !hasTouch, 'needs Chromium touch');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'CH');
  await endAt(page, 'CH', swiss.summit);
  await expect(model(page)).toBeVisible();
  await model(page).scrollIntoViewIfNeeded();
  const before = await spread(page);
  const box = (await model(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const session = await page.context().newCDPSession(page);
  // Up and down, the way one finger would scroll the page.
  const touch = (type: string, spreads: number[]) =>
    session.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart',
      touchPoints: spreads.map((dy, id) => ({ x, y: y + dy, id })),
    });
  await touch('touchStart', [-20]);
  await touch('touchStart', [-20, 20]);
  for (const reach of [30, 40, 50, 60]) {
    await touch('touchMove', [-reach, reach]);
  }
  await touch('touchEnd', []);
  expect(await spread(page)).toBeGreaterThan(before * 2);
});

test('with reduced motion the model waits to be started', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'CH');
  await endAt(page, 'CH', swiss.summit);
  await expect(
    page.getByRole('button', { name: 'Start rotation' }),
  ).toBeVisible();
});

test('without the model the result shows the map', async ({ page }) => {
  await page.route('**/data/terrain/*', (route) => route.abort());
  await open(page, 'CH');
  await endAt(page, 'CH', swiss.summit);
  await expect(page.getByTestId('spike')).toBeAttached();
  await expect(page.getByRole('radio')).toHaveCount(0);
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
      await expectWithoutScrolling(page, game, row, guessButton(page));
    }
    await endAt(page, code, places[5]!);
    const result = page.getByRole('region', {
      name: language === 'de' ? 'Spielergebnis' : 'Game result',
    });
    await result.waitFor();
    await expectWithoutScrolling(
      page,
      result.getByRole('heading').first(),
      result.getByRole('button').filter({ hasText: /Share|teilen/i }),
    );
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`no accessibility violations, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await open(page, 'ES');
    const check = async () => {
      // A name on the model that is still fading reads as faint.
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a instanceof CSSTransition)
            .map((a) => a.finished.catch(() => {})),
        ),
      );
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
        ).violations,
      ).toEqual([]);
    };
    await check();
    await tapAt(page, 'ES', dataFor('ES').summit);
    await expect(endDialog(page)).toBeVisible();
    await check();
    await page.getByRole('button', { name: 'See result' }).click();
    await expect(endDialog(page)).toHaveCount(0);
    await expect(model(page)).toBeVisible();
    await check();
    await page.getByText('Map', { exact: true }).click();
    await check();
  });
}

for (const [name, spoil] of [
  [
    'blocked',
    () =>
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      }),
  ],
  [
    'full',
    () => {
      Storage.prototype.setItem = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
    },
  ],
  [
    'damaged',
    () =>
      localStorage.setItem(
        'peakleHistory.v1',
        '{"v":1,"items":[null,{"date":"2026-12-22"}]}',
      ),
  ],
] as const) {
  test(`the game opens and plays with browser storage ${name}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(spoil);
    await open(page, 'CH');
    await tapAt(page, 'CH', MISSES[0]!);
    await endAt(page, 'CH', swiss.summit);
    await expect(heading(page)).toHaveText('You won!');
    await page.getByRole('button', { name: 'Open stats' }).click();
    await expect(
      page.getByRole('dialog', { name: 'Statistics' }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('the About section waits below the first screen, in every language', async ({
  page,
}) => {
  await open(page, 'CH');
  for (const [language, title] of [
    ['en', 'About Peakle'],
    ['es', 'Sobre Peakle'],
    ['fr', 'À propos de Peakle'],
    ['de', 'Über Peakle'],
  ] as const) {
    await page.evaluate(
      (l) => localStorage.setItem('peakle-lang', l),
      language,
    );
    await page.reload();
    const about = page.getByRole('region', { name: title });
    await expect(about.getByRole('link', { name: 'Statle' })).toBeVisible();
    const { y } = (await about.boundingBox())!;
    expect(y).toBeGreaterThanOrEqual(page.viewportSize()!.height);
    // Translated: only English has the English sentence.
    await expect(about.getByText('is a free daily geography game')).toHaveCount(
      language === 'en' ? 1 : 0,
    );
  }
});
