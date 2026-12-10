# Pending work

State on 10 December 2026. Peakle is [live](https://joewdavies.github.io/peakle/),
`main` is deployed, its CI passes and no work is left uncommitted. It is on
minigame-kit v0.5.0, with no shims left. Peakle is listed in the kit's "More
daily games" and in the site's `games.json`.

## Follow-ups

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
- `docs/side-by-side/` was taken before direction-only guesses.
