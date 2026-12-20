# Agent notes

Peakle: find the highest point of today's country by tapping the map.

## Rules

- Shared UI comes from `@joewdavies/minigame-kit`. If something needs changing
  there, change the kit (`C:\Github\minigame-kit`) and bump the tag here. Do not
  copy kit components into this repo, and never edit `node_modules`.
- Statle and Trainle use the same kit, so kit changes must be optional and
  leave their behaviour alone.

## Game design decisions

- Each miss shows only the direction to the summit, no distance or proximity
  (the proximity clue made the game too easy). Use the kit's `directionOnly`.
- The answer is the summit, not the country (the country is given in the
  prompt). The result card has the summit as its headline, with height and country in
  `detail`.
- The share text is one arrow per guess (`ResultShare directionOnly`), and the result card has no flag (`showFlag={false}`).
- Commits and PRs carry no AI attribution.
- Work on `main`: commit and push straight to it, no feature branches, and only
  when asked.
- The result opens on the rotating 3D summit (`src/map/PeakModel.tsx`), with a
  switch to the map. Its data is `public/data/terrain`, from `pipeline/build.py`.

## Analytics

- GoatCounter (`peakle.goatcounter.com`): the script is in `index.html`, and
  `src/lib/analytics.ts` sends `won-N` or `failed` once when a game ends during
  a visit. Help & About carries the translated privacy wording.
- GoatCounter warns on localhost, so stub `gc.zgo.at` in any e2e test that
  checks the console.

## Before pushing

- Make sure CI passes, and update the tests to match any change in behaviour
  (unit tests in `tests/unit`, e2e in `tests/e2e`). Check `.github/workflows`
  for what CI runs and run the same commands locally. `npm run lint` includes
  Prettier: run `npx prettier --write` on every file you touch, docs included.
  Playwright serves the built `dist`, so run `npm run build` before the e2e tests.
