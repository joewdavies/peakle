# Decisions

What the brief did not settle, and what was chosen.

## Where the brief and the kit disagreed

- **Share text.** The brief's example (one square per tap, `X/6` on a loss) is
  not what the kit builds (`n/6 (%)`, a streak line, five squares per guess,
  `6/6` on a loss). The brief's was followed, as a shim, with
  [kit issue #5](https://github.com/joewdavies/minigame-kit/issues/5) to make it
  a kit option. Squares: green wins, yellow from 70% proximity, red below.
- The result card, drawn by the kit, still shows `6/6` after a loss, as in the
  other games. Only the share text says `X`.

## Rules

- **Country name.** It is shown in the prompt. "No labels" is about the map.
- **Win radius:** `max(15 km, 4% of the diagonal)`, as briefed, unchanged after
  testing. The diagonal is that of the frame holding the summit, in its
  equal-area projection: measuring Spain's mainland would give the Canaries a
  52 km radius.
- **Proximity:** `1 - distance / farthest tappable point`, capped at 99% for a
  miss. So 0% is as far away as that country allows.
- **Direction:** the great circle's initial bearing, to eight points. The other
  games use the rhumb line; the brief asked for great circle.
- **Taps just outside the outline** (6 px) are accepted, for fingers on coasts.
  A tap within the win radius always counts, because many summits are on a
  border that Natural Earth draws coarsely.
- **A tap counts at once.** There is no confirm step.
- **Clues** appear after misses 2, 4 and 5. The last tap adds none: the result
  shows everything. A country with no main river says so at miss 2; that line
  gives way to the range name at miss 5, to keep the latest hint on a small
  phone.
- **Schedule:** replayed from puzzle #1 (7 December 2026), seeded with the kit's
  `seeded`, no repeat within 100 days. Difficulty by weekday as in Trainle:
  Monday and Tuesday 1, Wednesday to Friday 2, weekends 3.

## Countries

- The kit's 197 countries, 160 of them playable. Excluded: flat micro-states,
  places with no agreed summit (Senegal, Qatar, Kuwait, Gambia) and any country
  where the winning circle covers more than 20% of all the land.
- **Difficulty:** thirds by how many winning circles fit in the country; summits
  under 500 m are 3; ten famous summits are 1.
- **Frames:** pieces within 600 km of each other are drawn together. Pieces
  further off are left out (French Guiana, the Andamans, the Galápagos) unless
  the summit is on one.
- **Insets:** Greenland, the Canaries, the Azores, Alaska, and Saba. Saba's frame
  also holds Sint Eustatius and is named for both: Saba alone is smaller than
  the winning circle.
- Northern Cyprus is drawn with Cyprus, Somaliland with Somalia (Somalia's
  summit is there) and Greenland with Denmark (the brief).

## Borders and disputed summits

Natural Earth's default view, which draws control on the ground (so Crimea is
not drawn in Ukraine, and K2 is inside Pakistan). The About screen says no
position is implied.

| Case                   | Used                                    | Why                                                        |
| ---------------------- | --------------------------------------- | ---------------------------------------------------------- |
| Mont Blanc             | The summit, for France and Italy        | Where the border runs is disputed; the summit is one point |
| Everest                | Nepal and China                         | Shared                                                     |
| India                  | Kangchenjunga                           | K2 is claimed but not held                                 |
| Denmark                | Gunnbjørn Fjeld, Greenland              | The brief                                                  |
| Australia              | Kosciuszko                              | Mawson Peak is on an external territory                    |
| France, United Kingdom | Mont Blanc, Ben Nevis                   | Overseas territories are drawn separately                  |
| Serbia, Kosovo         | Midžor; Gjeravica                       | Kosovo is its own country here; Velika Rudoka is rival     |
| Myanmar                | Hkakabo Razi                            | Gamlang Razi is sometimes measured higher                  |
| Syria, Israel          | Mount Hermon; Meron                     | As the sources list them                                   |
| Cameroon, Algeria      | 4040 m, 2908 m                          | Newer surveys than Wikidata's figures                      |

Every other correction is in `pipeline/overrides.yaml` with its reason.

## Data

- **Facts** are made from the data (shared summit, volcano, or rank by height),
  so they are true, translatable and need no upkeep. "Of 195" counts every
  country with a recorded summit, playable or not.
- **Relief:** Terrain Tiles rather than Natural Earth's shaded relief, which is
  too coarse for small countries, and Copernicus GLO-90, which is hundreds of
  tiles for large ones. A grey picture of at most 600 px, mid grey where flat,
  drawn with `hard-light` so one file serves light and dark.
- **Rivers:** at most 16 per frame, by Natural Earth's rank then length,
  including its regional supplements.
- **Budget** counts a country's compressed JSON and its pictures together. The
  largest is about 40 KB.
- **Range names** follow Wikidata, except where it was wrong, too narrow or not
  in English.

## Interface

- The map sits in the kit's clue card; the factsheet follows the result, as in
  the other games.
- The result card's Wikipedia link goes to the summit's article, its flag and
  badge name the country.
- Guesses are named `#1` to `#6`, matching the numbered markers. They are saved
  as `lat,lon` text through the kit's storage; history and statistics are the
  kit's.
- The map's colours are Mantine's palette; its two animations (relief fading in,
  the spike rising) use the kit's pulse duration and stop with reduced motion.
- Zoom buttons keep their own column, so they never cover land. The mouse wheel
  zooms over the map.
- Equal-area azimuthal projection for every country; one kind is enough at
  country scale.
- **Portfolio link.** The brief asks for a link to joewdavies.github.io "the same
  way Statle does". Statle shows no such link (only GitHub and Buy Me A Coffee,
  which the kit provides here too), so About has a plain text link.
- No service worker or install manifest: neither the kit nor the brief asks.
