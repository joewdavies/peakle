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
SETTLEMENTS = ["city", "town", "village", "hamlet"]
# At most this many settlements and this many peaks, so far apart (the square
# is 2 wide): more would cover the model, which also hides
# names that overlap.
MOST = 5
APART = 0.15


def fetch(lat: float, lon: float, bounds) -> dict[str, list]:
    """Cached by position, so a corrected summit is fetched again."""
    path = CACHE / f"{lat:.5f}_{lon:.5f}.json"
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        west, south, east, north = (float(v) for v in bounds)
        database = duckdb.connect()
        database.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2'")

        def rows(kind: str, columns: str, where: str) -> list:
            return database.execute(
                f"SELECT {columns} FROM read_parquet('{RELEASE}/{kind}/*') WHERE bbox.xmin < {east} "
                f"AND bbox.xmax > {west} AND bbox.ymin < {north} AND bbox.ymax > {south} AND {where}"
            ).fetchall()

        point = "ST_X(geometry), ST_Y(geometry), names.primary, names.common"
        found = {
            "borders": rows(
                "theme=divisions/type=division_boundary",
                "ST_AsGeoJSON(geometry), is_disputed, perspectives",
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
    for geometry, disputed, _ in found["borders"]:
        for part in lines_of(shape(json.loads(geometry))):
            lines[bool(disputed)] += lines_of(LineString(square(part.coords)).intersection(box(-1, -1, 1, 1)))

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
    return {"borders": drawn(lines[False]), "disputed": drawn(lines[True]), "places": places}
