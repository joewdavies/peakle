# Pending work

State on 7 December 2026. Peakle is [live](https://joewdavies.github.io/peakle/),
`main` is deployed and its CI passed, and no work is left uncommitted. The review
changes are all done (see [DECISIONS.md](DECISIONS.md)).

## To finish the original brief

### Move the keyboard crosshair into the kit

The only shim left: `src/kit-shims/mapCrosshair.tsx`
([kit #4](https://github.com/joewdavies/minigame-kit/issues/4)). Peakle is not
done until [KIT_SHIMS.md](KIT_SHIMS.md) is empty.

**Blocked while the other agent's PRs are open.** The brief forbids editing the
kit, Statle or Trainle until then. At the time of writing the kit had none, but
[Statle #5](https://github.com/joewdavies/statle/pull/5) and
[Trainle #4](https://github.com/joewdavies/trainle/pull/4) were open. Check
again, and check whether work on "More daily games" has started in the kit.

When clear:

1. One small kit PR from the latest kit `main`, in the kit's style, with visual
   regression tests.
2. Merge it and tag a new kit version.
3. In Peakle, move `package.json` to that tag, delete the shim, empty
   `KIT_SHIMS.md`, update `DECISIONS.md`.

## Follow-ups

- **Kit version.** Peakle is on v0.2.1; v0.2.2 (teal statistics, bigger header
  buttons) is out. Statle and Trainle were moving to it in the PRs above. The
  step above covers this; if it stays blocked, bump to v0.2.2 on its own and
  re-record the screenshots.
- **"More daily games"** (kit item 16 in the review). Not seen in the kit yet.
  Peakle's About has no cross-promotion until it arrives with a kit tag. Note
  that item 16 in Trainle's `PROPOSALS.md` is a different change (statistics in
  one row).
- **One boundary source for the family**
  ([kit #8](https://github.com/joewdavies/minigame-kit/issues/8)), awaiting a
  decision. Peakle already uses Natural Earth's German view. Still to change if
  agreed: the kit's world map and Statle's globe (GISCO) and Trainle's pipeline
  (Natural Earth default).
- **Icons and manifest in the kit template**
  ([kit #9](https://github.com/joewdavies/minigame-kit/issues/9)). Trainle also
  has no `site.webmanifest`.

## Not checked

- The pin, pinch and pan on a real phone. The automated pinch test runs in
  Chromium only, so iPhone's browser is untested for it.
- The keyboard crosshair with a real screen reader.
- The Spanish, French and German wording by someone who speaks them.
- `docs/side-by-side/` was taken before the Guess button and the new About text.

## How to carry on

```sh
git clone https://github.com/joewdavies/peakle
cd peakle
npm ci
npx playwright install chromium webkit
npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e
```

- A push to `main` deploys the site.
- Screenshots are kept per operating system. After a visible change, re-record
  the Windows ones locally. For Linux, delete
  `tests/visual/__screenshots__/linux` on a branch: CI records new ones and
  uploads them in its `playwright-report` artifact, to be committed.
- Changing which countries are playable, or their difficulty, moves the daily
  schedule of the live game. A unit test shows when it does.
- To rebuild the data, see the README. The download cache is not in git.

Delete this file once everything above is closed.
