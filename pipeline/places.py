"""Borders and place names around a summit: OpenStreetMap's (ODbL), as published
for bulk use by Overture Maps. OpenStreetMap's own query servers ask automated
tools to stay away."""

from __future__ import annotations

import json
import re
from pathlib import Path

import duckdb
import numpy as np
from shapely.geometry import LineString, MultiLineString, box, shape
from shapely.ops import linemerge

from geo import Laea

RELEASE = "s3://overturemaps-us-west-2/release/2026-12-16.0"
CACHE = Path(__file__).resolve().parent / "cache" / "places"
LANGUAGES = ["en", "es", "fr", "de"]
# Overture's codes that the kit has otherwise. The Golan Heights are Syria's,
# as in the Natural Earth view the game's borders follow (DECISIONS.md).
KIT = {"GR": "EL", "XW": "PS", "XG": "PS", "XH": "SY"}
SETTLEMENTS = ["city", "town", "village", "hamlet"]
# At most this many settlements and this many peaks, so far apart (the square
# is 2 wide): more would cover the model, which also hides
# names that overlap.
MOST = 5
APART = 0.15


def connect() -> duckdb.DuckDBPyConnection:
    database = duckdb.connect()
    database.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2'")
    return database


def countries() -> dict[str, str]:
    """The kit's country code for each of Overture's divisions."""
    path = CACHE / "countries.json"
    if not path.exists():
        rows = connect().execute(
            f"SELECT id, country FROM read_parquet('{RELEASE}/theme=divisions/type=division/*') "
            "WHERE subtype IN ('country', 'dependency')"
        ).fetchall()
        path.write_text(json.dumps({key: KIT.get(code, code) for key, code in rows}), encoding="utf-8")
    return json.loads(path.read_text(encoding="utf-8"))


def fetch(lat: float, lon: float, bounds) -> dict[str, list]:
    """Cached by position, so a corrected summit is fetched again."""
    path = CACHE / f"{lat:.5f}_{lon:.5f}.json"
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        west, south, east, north = (float(v) for v in bounds)
        database = connect()

        def rows(kind: str, columns: str, where: str) -> list:
            return database.execute(
                f"SELECT {columns} FROM read_parquet('{RELEASE}/{kind}/*') WHERE bbox.xmin < {east} "
                f"AND bbox.xmax > {west} AND bbox.ymin < {north} AND bbox.ymax > {south} AND {where}"
            ).fetchall()

        point = "ST_X(geometry), ST_Y(geometry), names.primary, names.common"
        found = {
            "borders": rows(
                "theme=divisions/type=division_boundary",
                "ST_AsGeoJSON(geometry), is_disputed, division_ids",
                "subtype = 'country' AND class = 'land'",
            ),
            "places": rows("theme=divisions/type=division", f"{point}, class, population", f"class IN {tuple(SETTLEMENTS)}"),
            "peaks": rows(
                "theme=base/type=land",
                f"{point}, wikidata, elevation",
                "class IN ('peak', 'volcano') AND names.primary IS NOT NULL",
            ),
        }
        path.write_text(json.dumps(found, ensure_ascii=False), encoding="utf-8")
    return json.loads(path.read_text(encoding="utf-8"))


TOWNS = 80
TOWN_CLASSES = ["city", "town"]


def towns() -> dict[str, list]:
    """The biggest towns of each country, in the kit's codes: [lat, lon, en, es, fr, de],
    bigger first (a city before a town, then by population where the source has it)."""
    path = CACHE / "towns.json"
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        rows = connect().execute(
            "SELECT country, ST_Y(geometry), ST_X(geometry), names.primary, names.common, class, population "
            f"FROM read_parquet('{RELEASE}/theme=divisions/type=division/*') "
            f"WHERE subtype = 'locality' AND class IN {tuple(TOWN_CLASSES)} AND names.primary IS NOT NULL"
        ).fetchall()
        path.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    found: dict[str, list] = {}
    for country, lat, lon, primary, common, kind, population in sorted(
        json.loads(path.read_text(encoding="utf-8")),
        key=lambda row: (TOWN_CLASSES.index(row[5]), -(row[6] or 0), row[3]),
    ):
        names = names_of(primary, common)
        code = KIT.get(country, country)
        if not names:
            continue
        mine = found.setdefault(code, [])
        if len(mine) < TOWNS and all(names["en"] != other[2] for other in mine):
            mine.append([round(lat, 4), round(lon, 4), *(names[language] for language in LANGUAGES)])
    return found


def lines_of(geometry) -> list[LineString]:
    parts = getattr(geometry, "geoms", [geometry])
    return [part for part in parts if part.geom_type == "LineString" and not part.is_empty]


def latin(name: str | None) -> str | None:
    """The first of several names ("Courmayeur / Cormaiore"), if in our alphabet."""
    name = name and re.split(r" ?[/;] ?", name)[0]
    return name if name and not re.search(r"[^\W\d_]", re.sub(r"[\u0000-\u024f\u1e00-\u1eff]", "", name)) else None


def names_of(primary: str, common: dict[str, str] | None) -> dict[str, str] | None:
    """The name in each language; None if it is never in our alphabet."""
    common = common or {}
    fallback = latin(common.get("en")) or latin(primary)
    if not fallback:
        return None
    return {language: latin(common.get(language)) or fallback for language in LANGUAGES}


def sides(borders: list[tuple[np.ndarray, str, str]]) -> list[dict]:
    """The countries in the square, each with places for its name.

    A point is on the side of the stretch of border nearest to it, so gaps in
    the border (some disputed parts are missing) do no harm.
    """
    if not borders:
        return []
    starts = np.vstack([points[:-1] for points, _, _ in borders])
    along = np.vstack([np.diff(points, axis=0) for points, _, _ in borders])
    pairs = [(left, right) for points, left, right in borders for _ in points[1:]]
    length = np.maximum(np.hypot(*along.T), 1e-12)

    ticks = np.linspace(-0.97, 0.97, 33)
    room: dict[str, list[tuple[float, float, float]]] = {}
    for x in ticks:
        for y in ticks:
            to = [x, y] - starts
            share = np.clip((to * along).sum(axis=1) / length**2, 0, 1)
            distance = np.hypot(*(to - along * share[:, None]).T)
            across = (along[:, 0] * to[:, 1] - along[:, 1] * to[:, 0]) / length
            # Where two stretches meet, the one faced more squarely decides.
            nearest = np.flatnonzero(distance < distance.min() + 1e-9)
            best = nearest[np.abs(across[nearest]).argmax()]
            # y is to the south, so left of the line is where this is negative.
            country = pairs[best][0 if across[best] < 0 else 1]
            space = min(distance[best], 1 - abs(x), 1 - abs(y))
            room.setdefault(country, []).append((space, x, y))
    found = []
    for code, points in room.items():
        # Anywhere with room for a name, nearest the summit first: the model
        # takes the first that is in view and clear of other names.
        # Well inside the country, as a map sets an area's name, so that two
        # names do not meet at the border; then about halfway out from the summit,
        # clear of its label.
        roomy = sorted(
            ((-min(space, 0.3), abs(np.hypot(x, y) - 0.5), x, y) for space, x, y in points if space > 0.04)
        )
        roomy = [(0, x, y) for _, _, x, y in roomy]
        # Every one for a strip, every third for a country with room to spare.
        spots = [[round(float(x), 2), round(float(y), 2)] for _, x, y in roomy[:: 1 if len(roomy) < 90 else 3]]
        if not spots:
            # A sliver: its roomiest point, however little room that is.
            _, x, y = max(points)
            spots = [[round(float(x), 2), round(float(y), 2)]]
        if spots:
            found.append({"code": code, "at": spots})
    return found


def surroundings(lat: float, lon: float, width_km: float, summit: dict[str, str]) -> dict:
    """In the square of the terrain grid: x to the east and y to the south, from -1 to 1."""
    half = width_km / 2
    projection = Laea(lon, lat)
    corners = np.array([[x, y] for x in (-half, 0, half) for y in (-half, 0, half)])
    edge = projection.inverse(corners)
    found = fetch(lat, lon, (*edge.min(axis=0), *edge.max(axis=0)))

    def square(points) -> np.ndarray:
        return projection.forward(np.array(points, dtype=float)) / half * [1, -1]

    lines: dict[bool, list] = {False: [], True: []}
    divided = []
    codes = countries() if found["borders"] else {}
    for geometry, disputed, (left, right) in found["borders"]:
        for part in lines_of(shape(json.loads(geometry))):
            inside = lines_of(LineString(square(part.coords)).intersection(box(-1, -1, 1, 1)))
            lines[bool(disputed)] += inside
            divided += [(np.array(line.coords), codes[left], codes[right]) for line in inside]

    def drawn(parts: list) -> list:
        merged = linemerge(MultiLineString(parts)) if parts else MultiLineString()
        return [
            [[round(x, 3), round(y, 3)] for x, y in line.simplify(0.002).coords] for line in lines_of(merged)
        ]

    peaks = sorted(found["peaks"], key=lambda p: (not p[4], -(p[5] or 0)))
    settlements = sorted(found["places"], key=lambda p: (SETTLEMENTS.index(p[4]), -(p[5] or 0)))
    places: list[dict] = []
    # The summit has a label of its own.
    taken, known = [np.zeros(2)], set(summit.values())
    for nodes in (peaks, settlements):
        count = 0
        for x, y, primary, common, *_ in nodes:
            names = names_of(primary, common)
            at = square([[x, y]])[0]
            if count == MOST or not names or known & set(names.values()) or np.abs(at).max() > 0.95:
                continue
            if min(np.hypot(*(at - other)) for other in taken) < APART:
                continue
            taken.append(at)
            known |= set(names.values())
            count += 1
            places.append({"names": names, "at": [round(float(v), 3) for v in at], "peak": nodes is peaks})
    return {"borders": drawn(lines[False]), "disputed": drawn(lines[True]), "countries": sides(divided), "places": places}
