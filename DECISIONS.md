# Decisions

What the brief did not settle, and what was chosen.

## Changed after review (7 December 2026)

1. **Share text** is the kit's standard format, as in Statle and Trainle, so it
   agrees with the result card (`6/6` on a loss). The brief's example was wrong.
   The shim is gone and
   [kit issue #5](https://github.com/joewdavies/minigame-kit/issues/5) closed.
2. **Direction** is the kit's `getCompassDirection` (rhumb line), so an arrow
   means the same in every game. The great-circle request is withdrawn.
3. **No portfolio link** in About. Cross-promotion is to come from the kit's
   "More daily games" section.
4. **Web manifest** added; icons and social images already matched. The kit
   template has none of them:
   [kit issue #9](https://github.com/joewdavies/minigame-kit/issues/9).
5. **Confirm step:** a tap places or moves a pin and Guess spends it. A press
   that pans or pinches places nothing. The kit has no separate Guess button
   (it is part of the country picker), so this is the same Mantine button with
   the kit's word, across the full width. It stays enabled and says what is
   missing, as the picker does. A pin not yet guessed is lost on reload.
6. **Borders** are Natural Earth's German point of view (below).
7. **Elevation credits** are written out in About, in the providers' English
   wording.

## Rules

- **Country name.** It is shown in the prompt. "No labels" is about the map.
- **Win radius:** `max(15 km, 4% of the diagonal)`, as briefed, unchanged after
  testing. The diagonal is that of the frame holding the summit, in its
  equal-area projection: measuring Spain's mainland would give the Canaries a
  52 km radius.
- **Direction only:** a miss shows the direction to the summit, with no
  distance or proximity (the proximity clue made the game too easy). The kit's
  `directionOnly` option on the guess list, How to play and the share text does
  this. The share text is an arrow per guess, with no squares or percent. The
  result card has the summit as its headline, its height and country below
  (`detail`) and no flag (`showFlag`). The map follows it, and "More daily
  games" comes after the factsheet.
  `measure` still works out a proximity, because the kit's `GuessView` needs
  one; nothing shows it.
- **Taps just outside the outline** (6 px) are accepted, for fingers on coasts.
  A pin within the win radius always counts, because many summits are on a
  border that Natural Earth draws coarsely.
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
- Greenland is drawn with Denmark (the brief). The chosen view already draws
  Cyprus and Somalia whole (Somalia's summit is in Somaliland).

## Borders and disputed summits

Peakle uses Natural Earth's **German point of view**
(`ne_10m_admin_0_countries_deu`), like every game in the family and the kit's
world map since 10 December 2026
([kit issue #8](https://github.com/joewdavies/minigame-kit/issues/8)). There is no
"European" file, and this one is close to the usual EU positions: Crimea in
Ukraine, Cyprus whole, Western Sahara apart from Morocco, K2 inside Pakistan.
GISCO was not chosen: it has no Kosovo or Taiwan, puts K2 in an area belonging to
no country, and its terms are non-commercial. The About screen says no position
is implied.

Georgia and Morocco are held at their earlier difficulty, which the new borders
would have changed, so that the schedule of the live game did not move.

| Case                   | Used                             | Why                                                              |
| ---------------------- | -------------------------------- | ---------------------------------------------------------------- |
| Mont Blanc             | The summit, for France and Italy | Where the border runs is disputed; the summit is one point       |
| Everest                | Nepal and China                  | Shared                                                           |
| India                  | Kangchenjunga                    | K2 is claimed but not held                                       |
| Denmark                | Gunnbjørn Fjeld, Greenland       | The brief                                                        |
| Australia              | Kosciuszko                       | Mawson Peak is on an external territory                          |
| France, United Kingdom | Mont Blanc, Ben Nevis            | Overseas territories are drawn separately                        |
| Serbia, Kosovo         | Midžor; Gjeravica                | Kosovo is its own country here; Velika Rudoka is rival           |
| Myanmar                | Hkakabo Razi                     | Gamlang Razi is sometimes measured higher                        |
| Saudi Arabia           | Jabal Ferwa                      | GPS surveys put it 3 m above Jabal Sawda, the traditional answer |
| Syria, Israel          | Mount Hermon; Meron              | As the sources list them                                         |
| Cameroon, Algeria      | 4040 m, 2908 m                   | Newer surveys than Wikidata's figures                            |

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
  largest is about 73 KB, of which 32 KB is the terrain grid, fetched only when
  the game ends.
- **Range names** follow Wikidata, except where it was wrong, too narrow or not
  in English.

## Interface

- The map sits in the kit's clue card; the factsheet follows the result, as in
  the other games.
- **3D summit:** the result opens on a turning model of the 20 km around the
  summit, with a switch to the map and its guesses. It can be paused and
  dragged, and starts still with reduced motion or where a frame takes over
  30 ms (no GPU). Without WebGL or its file, the
  map shows alone. It is about 200 lines of plain WebGL rather than a 3D
  library. Low relief is stretched, at most six times; snow follows a rough
  snow line by latitude.
- **On the model:** the summit is labelled, at the highest ground within 1 km of
  its coordinates. Borders, peaks and settlements are OpenStreetMap's, because
  Natural Earth's borders can be over 1 km off, too much for a 20 km square.
  Disputed borders are dotted, or missing where the source leaves a gap (Mont
  Blanc), and the countries on each side are named. Names hide where land or another name covers
  them. Two fingers or the buttons zoom, about the summit.
- The data comes from Overture Maps, which publishes it for bulk use:
  OpenStreetMap's query servers ask automated tools to stay away.
- The result card's Wikipedia link goes to the summit's article, its flag and
  badge name the country.
- Guesses are named `#1` to `#6`, matching the numbered markers. They are saved
  as `lat,lon` text through the kit's storage; history and statistics are the
  kit's.
- **The map is the kit's `GameMap`, as in Trainle:** the same colours, sea,
  neighbours, shadow, buttons, full screen and gestures. While playing one
  finger moves it and a tap places the pin; at the end one finger scrolls the
  page and two move the map. A double tap zooms, and leaves the pin alone.
- **The land and lakes around a country** (`data/around`, from
  `pipeline/around.py`) load after the map, which is complete without them. Lakes inside the country
  come with the rivers clue, as they would give away lowland before it.
- Clues fade in and the spike rises; both stop with reduced motion.
- Zoom buttons keep their own column, so they never cover the country. The mouse
  wheel zooms over the map.
- Equal-area azimuthal projection for every country; one kind is enough at
  country scale.
- No service worker.

- **Country names stay put.** A name keeps its place as the model turns; if it is
  covered it fades out, and only after 0.6 s of that does it fade in at the next
  place. Choosing a new place every frame made the names hop about.

- **The result map zooms and names towns; the playing map does not name any.**
  Names on the playing map would say where in the country a tap is, which is
  the clue the game withholds. At the end the map zooms by wheel (no key
  needed: the page has wide margins to scroll by), buttons, and two fingers,
  and pans by mouse. One finger still scrolls the page. The 3D model's wheel
  works the same way.
- Towns are the 80 biggest cities and towns of the country (Overture's, so
  OpenStreetMap's), in `data/towns`. Five are named at first, more as you zoom
  (the nth comes at a zoom of (n / 5) to the power 0.625), none over another
  name or the summit. Closer in, the places around the summit that the 3D model
  has appear too.
