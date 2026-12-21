"""Build public/data from the cache: one file, one relief picture per frame
and the ground around the summit for every eligible country, an index, and
report.md.

Usage: python pipeline/build.py [CODE ...]
With codes, only those countries are built and the index and report are left
alone (for trying things out). Exits with an error if a file is over budget or
a summit lies outside its country.
"""

from __future__ import annotations

import gzip
import json
import math
import re
import sys
from pathlib import Path
from urllib.parse import unquote

import numpy as np
import yaml
from shapely import make_valid
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, unary_union

from geo import Laea, distance_km, mean_position
from places import surroundings, towns
from relief import hillshade, terrain

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / "cache"
OUT = ROOT.parent / "public" / "data"
TOWNS = towns()
LANGUAGES = ["en", "es", "fr", "de"]
NE_CODES = {"XK": "KOS"}  # Natural Earth gives Kosovo no ISO code.


def load(name: str):
    return json.loads((CACHE / name).read_text(encoding="utf-8"))


def iso(code: str) -> str:
    return "GR" if code == "EL" else code


# ---------------------------------------------------------------------------
# Sources
# ---------------------------------------------------------------------------


class Sources:
    def __init__(self, config: dict, overrides: dict):
        self.config, self.overrides = config, overrides
        features = load("ne_10m_admin_0_countries_deu.geojson")["features"]
        self.by_a3 = {f["properties"]["ADM0_A3"]: f for f in features}
        self.by_a2: dict[str, dict] = {}
        for feature in sorted(features, key=lambda f: shape(f["geometry"]).area):
            a2 = feature["properties"].get("ISO_A2_EH")
            if a2 and a2 != "-99":
                self.by_a2[a2] = feature  # the largest one wins
        self.wikidata = load("wikidata.json")
        self.wikipedia = load("wikipedia.json")
        self.rivers = []
        for name in (
            "ne_10m_rivers_lake_centerlines",
            "ne_10m_rivers_europe",
            "ne_10m_rivers_north_america",
            "ne_10m_rivers_australia",
        ):
            for feature in load(f"{name}.geojson")["features"]:
                geometry = feature.get("geometry")
                if not geometry:
                    continue
                parts = geometry["coordinates"]
                if geometry["type"] == "LineString":
                    parts = [parts]
                properties = feature["properties"]
                for part in parts:
                    line = np.array(part, dtype=float)[:, :2]
                    if len(line) > 1:
                        self.rivers.append(
                            (
                                line,
                                properties.get("name") or properties.get("name_en"),
                                float(properties.get("scalerank") or 10),
                            )
                        )
        self.peaks: dict[str, dict] = {}
        for row in self.wikidata["peaks"]:
            qid = row["peak"].rsplit("/", 1)[1]
            peak = self.peaks.setdefault(qid, {"ranges": [], "elevations": []})
            if "coord" in row:
                lon, lat = map(float, re.match(r"Point\((\S+) (\S+)\)", row["coord"]).groups())
                peak["lat"], peak["lon"] = lat, lon
            if "elevation" in row:
                peak["elevations"].append(float(row["elevation"]))
            if "article" in row:
                peak["wiki"] = unquote(row["article"].rsplit("/wiki/", 1)[1]).replace("_", " ")
            if "range" in row:
                ranged = row["range"].rsplit("/", 1)[1]
                if ranged not in peak["ranges"]:
                    peak["ranges"].append(ranged)
        self.summits_of: dict[str, list[str]] = {}
        for row in self.wikidata["countries"]:
            listed = self.summits_of.setdefault(row["code"], [])
            qid = row["peak"].rsplit("/", 1)[1]
            if qid not in listed:
                listed.append(qid)

    def feature(self, code: str) -> dict:
        if code in NE_CODES:
            return self.by_a3[NE_CODES[code]]
        return self.by_a2[iso(code)]

    def names(self, qid: str) -> dict[str, str] | None:
        labels = self.wikidata["names"].get(qid, {})
        fallback = labels.get("en") or labels.get("mul")
        if not fallback:
            return None
        # Wikidata writes French labels in lower case ("mont Blanc").
        picked = {language: labels.get(language) or fallback for language in LANGUAGES}
        return {language: name[0].upper() + name[1:] for language, name in picked.items()}

    def summit(self, code: str) -> dict:
        override = self.overrides.get(code, {})
        listed = self.summits_of.get(iso(code), [])
        qid = override.get("qid") or (sorted(listed, key=lambda q: int(q[1:]))[0] if listed else None)
        if qid is None:
            raise ValueError("no summit in Wikidata and no override")
        peak = self.peaks.get(qid, {})
        lat = override.get("lat", peak.get("lat"))
        lon = override.get("lon", peak.get("lon"))
        elevation = override.get(
            "elevation", max(peak.get("elevations") or [None], key=lambda e: e or 0)
        )
        names = override.get("names") or self.names(qid)
        if lat is None or lon is None or elevation is None or not names:
            raise ValueError(f"{qid} lacks a position, height or name")
        range_qid = override.get("range_qid") or next(iter(peak.get("ranges", [])), None)
        ranged = override.get("range") or (self.names(range_qid) if range_qid else None)
        if override.get("range") is False:
            ranged = None
        return {
            "qid": qid,
            "lat": float(lat),
            "lon": float(lon),
            "elevation": int(round(float(elevation))),
            "names": names,
            "wiki": peak.get("wiki") or names["en"],
            "range": ranged,
            "volcano": qid in self.wikidata["volcanoes"],
        }


# ---------------------------------------------------------------------------
# Frames: the country, and an inset when the summit is far from it
# ---------------------------------------------------------------------------


def polygons_of(geometry) -> list[Polygon]:
    if isinstance(geometry, Polygon):
        return [geometry] if not geometry.is_empty else []
    return [p for part in getattr(geometry, "geoms", []) for p in polygons_of(part)]


def lines_of(geometry) -> list[LineString]:
    if isinstance(geometry, LineString):
        return [geometry] if not geometry.is_empty else []
    return [line for part in getattr(geometry, "geoms", []) for line in lines_of(part)]


def sample(polygon: Polygon, most: int = 300) -> np.ndarray:
    ring = np.array(polygon.exterior.coords)[:, :2]
    return ring[:: max(1, len(ring) // most)]


def clusters(polygons: list[Polygon], link_km: float) -> list[list[int]]:
    """Single-linkage groups of polygons nearer than link_km to each other."""
    samples = [sample(p, 120) for p in polygons]
    centres = [mean_position(s, np.ones(len(s))) for s in samples]
    radii = [float(distance_km(c[1], c[0], s[:, 1], s[:, 0]).max()) for s, c in zip(samples, centres)]
    parent = list(range(len(polygons)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    order = sorted(range(len(polygons)), key=lambda i: -radii[i])
    for position, i in enumerate(order):
        for j in order[position + 1 :]:
            if find(i) == find(j):
                continue
            apart = float(distance_km(centres[i][1], centres[i][0], centres[j][1], centres[j][0]))
            if apart - radii[i] - radii[j] > link_km:
                continue
            if apart <= link_km:
                parent[find(j)] = find(i)
                continue
            a, b = samples[i], samples[j]
            if any(float(distance_km(p[1], p[0], b[:, 1], b[:, 0]).min()) <= link_km for p in a):
                parent[find(j)] = find(i)
    groups: dict[int, list[int]] = {}
    for i in range(len(polygons)):
        groups.setdefault(find(i), []).append(i)
    return list(groups.values())


def project_polygon(projection: Laea, polygon: Polygon) -> Polygon:
    return Polygon(
        projection.forward(np.array(polygon.exterior.coords)[:, :2]),
        [projection.forward(np.array(hole.coords)[:, :2]) for hole in polygon.interiors],
    )


def centre_of(polygons: list[Polygon]) -> tuple[float, float]:
    """The middle of the outline's extent, which fits a frame best."""
    points = np.vstack([sample(p) for p in polygons])
    lon, lat = mean_position(points, np.ones(len(points)))
    for _ in range(3):
        projection = Laea(lon, lat)
        xy = projection.forward(points)
        middle = (xy.min(axis=0) + xy.max(axis=0)) / 2
        lon, lat = projection.inverse(middle[None, :])[0]
    return round(float(lon), 4), round(float(lat), 4)


def build_frame(polygons: list[Polygon], summit: dict | None, sources: Sources) -> dict:
    lon, lat = centre_of(polygons)
    projection = Laea(lon, lat)
    # The tiny buffer closes the seam where Natural Earth cuts at 180 degrees.
    land = unary_union([make_valid(project_polygon(projection, p)).buffer(0.02) for p in polygons])
    land = land.buffer(-0.02)
    x0, y0, x1, y1 = land.bounds
    diagonal = math.hypot(x1 - x0, y1 - y0)
    tolerance = diagonal / 900

    parts = sorted(polygons_of(land), key=lambda p: -p.area)
    smallest = (diagonal / 250) ** 2
    peak = None
    if summit:
        peak = Point(*projection.forward(np.array([[summit["lon"], summit["lat"]]]))[0])
    kept = []
    for index, part in enumerate(parts):
        near_peak = peak is not None and part.distance(peak) < max(3, tolerance * 3)
        if index == 0 or part.area >= smallest or near_peak:
            simple = part.simplify(tolerance if part.area > smallest * 4 else tolerance / 3)
            kept.extend(polygons_of(make_valid(simple)))
    land = MultiPolygon(kept)
    x0, y0, x1, y1 = land.bounds
    diagonal = math.hypot(x1 - x0, y1 - y0)

    return {
        "center": (lon, lat),
        "projection": projection,
        "land": land,
        "bounds": (x0, y0, x1, y1),
        "diagonal": diagonal,
        "peak": peak,
        "rivers": rivers_in(sources, projection, land, diagonal),
    }


def rivers_in(sources: Sources, projection: Laea, land, diagonal: float) -> list[LineString]:
    """The main rivers inside the frame: the highest ranked, then the longest."""
    area = land.buffer(diagonal / 400)
    x0, y0, x1, y1 = area.bounds
    reach = diagonal
    lon0, lat0 = projection.lon0, projection.lat0
    window = box(x0, y0, x1, y1)
    found: dict[str, dict] = {}
    for index, (line, name, rank) in enumerate(sources.rivers):
        if float(distance_km(lat0, lon0, line[:, 1], line[:, 0]).min()) > reach:
            continue
        projected = LineString(projection.forward(line))
        if not projected.intersects(window):
            continue
        inside = lines_of(projected.intersection(area))
        if not inside:
            continue
        river = found.setdefault(name or f"#{index}", {"lines": [], "length": 0.0, "rank": rank})
        river["lines"].extend(inside)
        river["length"] += sum(l.length for l in inside)
        river["rank"] = min(river["rank"], rank)
    long_enough = [r for r in found.values() if r["length"] >= diagonal * 0.06]
    long_enough.sort(key=lambda r: (r["rank"] // 3, -r["length"]))
    lines: list[LineString] = []
    for river in long_enough[:16]:
        joined = linemerge(MultiLineString(river["lines"])) if len(river["lines"]) > 1 else river["lines"][0]
        lines.extend(l.simplify(diagonal / 700) for l in lines_of(joined))
    return [l for l in lines if l.length > diagonal * 0.01]


def lonlat(projection: Laea, coordinates, digits: int) -> list:
    points = projection.inverse(np.array(coordinates)[:, :2])
    rounded: list = []
    for lon, lat in points:
        pair = [round(float(lon), digits), round(float(lat), digits)]
        if not rounded or pair != rounded[-1]:
            rounded.append(pair)
    return rounded


def frame_geometry(frame: dict) -> tuple[dict, dict]:
    """GeoJSON for d3: lon/lat, with outer rings clockwise."""
    projection = frame["projection"]
    digits = 4 if frame["diagonal"] < 600 else 3
    polygons = []
    for polygon in frame["land"].geoms:
        turned = orient(polygon, sign=-1.0)
        rings = [lonlat(projection, turned.exterior.coords, digits)]
        rings += [lonlat(projection, hole.coords, digits) for hole in turned.interiors]
        rings = [ring for ring in rings if len(ring) >= 4]
        if rings:
            polygons.append(rings)
    rivers = [lonlat(projection, line.coords, digits) for line in frame["rivers"]]
    return (
        {"type": "MultiPolygon", "coordinates": polygons},
        {"type": "MultiLineString", "coordinates": [r for r in rivers if len(r) > 1]},
    )


class Country:
    def __init__(self, code: str, sources: Sources):
        config = sources.config
        self.code = code
        self.summit = sources.summit(code)
        features = [sources.feature(code)]
        features += [sources.by_a3[a3] for a3 in config["merge"].get(code, [])]
        polygons = [p for f in features for p in polygons_of(shape(f["geometry"]))]
        home = sources.feature(code)["properties"]
        groups = clusters(polygons, config["link_km"])

        def nearest(lon: float, lat: float, group: list[int]) -> float:
            at = Point(lon, lat)
            if any(polygons[i].distance(at) < 0.02 for i in group):
                return 0.0
            return min(
                float(distance_km(lat, lon, sample(polygons[i])[:, 1], sample(polygons[i])[:, 0]).min())
                for i in group
            )

        main = min(groups, key=lambda g: nearest(home["LABEL_X"], home["LABEL_Y"], g))
        holder = min(groups, key=lambda g: nearest(self.summit["lon"], self.summit["lat"], g))
        far = holder is not main
        self.frames = [build_frame([polygons[i] for i in main], None if far else self.summit, sources)]
        self.frames[0]["id"] = "main"
        if far:
            inset = build_frame([polygons[i] for i in holder], self.summit, sources)
            inset["id"] = "inset"
            self.frames.append(inset)
        self.summit_frame = self.frames[-1]

        radius = config["win_radius"]
        self.win_km = max(radius["min_km"], radius["share"] * self.summit_frame["diagonal"])
        # Against all the ground the player may tap, in every frame.
        area = sum(f["land"].area for f in self.frames)
        self.circle_share = math.pi * self.win_km**2 / max(area, 1)
        self.search = area / (math.pi * self.win_km**2)

    def summit_gap_km(self) -> float:
        """How far the summit is outside the drawn outline."""
        return self.summit_frame["land"].distance(self.summit_frame["peak"])


# ---------------------------------------------------------------------------
# Choosing and writing
# ---------------------------------------------------------------------------


def difficulties(countries: list[Country], config: dict) -> dict[str, int]:
    """1 to 3 by how much ground there is to search, then the known cases."""
    rules = config["difficulty"]
    order = sorted(countries, key=lambda c: c.search)
    result = {}
    for position, country in enumerate(order):
        level = 1 + min(2, position * 3 // len(order))
        if country.summit["elevation"] < rules["low_summit_m"]:
            level = 3
        if country.code in rules["famous"]:
            level = 1
        result[country.code] = rules["overrides"].get(country.code, level)
    return result


def facts(countries: list[Country], everyone: dict[str, dict]) -> dict[str, dict]:
    """One true thing about each summit, worked out from the data."""
    result = {}
    for country in countries:
        mine = country.summit
        shared = sorted(
            code
            for code, other in everyone.items()
            if code != country.code
            and float(distance_km(mine["lat"], mine["lon"], other["lat"], other["lon"])) < 1.5
        )
        if shared:
            result[country.code] = {"kind": "shared", "with": shared}
        elif mine["volcano"]:
            result[country.code] = {"kind": "volcano"}
        else:
            higher = sum(1 for s in everyone.values() if s["elevation"] > mine["elevation"])
            result[country.code] = {"kind": "rank", "rank": higher + 1, "of": len(everyone)}
    return result


def write(country: Country, fact: dict, config: dict) -> int:
    """The country's file and pictures; returns their size on the wire."""
    frames, size = [], 0
    for frame in country.frames:
        x0, y0, x1, y1 = frame["bounds"]
        outline, rivers = frame_geometry(frame)
        picture = f"relief/{country.code}-{frame['id']}.webp"
        rings = [
            (np.array(p.exterior.coords), [np.array(h.coords) for h in p.interiors])
            for p in frame["land"].geoms
        ]
        image = hillshade(frame["projection"], frame["bounds"], rings, config["relief_max_px"])
        image.save(OUT / picture, "WEBP", quality=55, method=6)
        size += (OUT / picture).stat().st_size
        entry = {
            "id": frame["id"],
            "center": list(frame["center"]),
            # km east and north of the centre: west, south, east, north.
            "bounds": [round(v, 2) for v in (x0, y0, x1, y1)],
            "outline": outline,
            "rivers": rivers,
            "relief": picture,
        }
        if frame["id"] == "inset":
            entry["name"] = config["insets"][country.code]
        frames.append(entry)

    summit = country.summit
    ground = terrain(summit["lat"], summit["lon"], config["terrain_km"], config["terrain_px"])
    (OUT / "terrain" / f"{country.code}.bin").write_bytes(ground.tobytes())
    around = surroundings(summit["lat"], summit["lon"], config["terrain_km"], summit["names"])
    around_text = json.dumps(around, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    (OUT / "terrain" / f"{country.code}.json").write_bytes(around_text)
    size += ground.nbytes + len(gzip.compress(around_text, 9))
    town_text = json.dumps(TOWNS.get(country.code, []), ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    (OUT / "towns" / f"{country.code}.json").write_bytes(town_text)
    size += len(gzip.compress(town_text, 9))
    every = [c for f in frames for polygon in f["outline"]["coordinates"] for c in polygon[0]]
    points = np.array(every)
    farthest = float(distance_km(summit["lat"], summit["lon"], points[:, 1], points[:, 0]).max())
    data = {
        "code": country.code,
        "summit": {
            "lat": round(summit["lat"], 5),
            "lon": round(summit["lon"], 5),
            "elevation": summit["elevation"],
            "names": summit["names"],
            "wiki": summit["wiki"],
        },
        "range": summit["range"],
        "frames": frames,
        "winKm": round(country.win_km, 1),
        "maxKm": round(farthest),
        "fact": fact,
    }
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    (OUT / "countries" / f"{country.code}.json").write_bytes(text)
    return size + len(gzip.compress(text, 9))


# ---------------------------------------------------------------------------
# Report
# ---------------------------------------------------------------------------


def cross_check(countries: list[Country], sources: Sources) -> list[str]:
    """Where Wikipedia's list differs by over 50 m or 5 km."""
    listed: dict[str, dict] = {}
    for row in sources.wikipedia:
        listed.setdefault(row["iso3"], row)
    lines = []
    for country in countries:
        a3 = sources.feature(country.code)["properties"]["ADM0_A3"]
        a3 = {"KOS": "XKX", "PSX": "PSE", "SDS": "SSD"}.get(a3, a3)
        row = listed.get(a3)
        name = country.summit["names"]["en"]
        if not row:
            lines.append(f"| {country.code} | {name} | not read from the list | |")
            continue
        notes = []
        height = country.summit["elevation"] - row["elevation"]
        if abs(height) > 50:
            notes.append(f"height {country.summit['elevation']} m, list {row['elevation']:.0f} m")
        if row["coordinates"]:
            apart = float(
                distance_km(country.summit["lat"], country.summit["lon"], *row["coordinates"])
            )
            if apart > 5:
                notes.append(f"position {apart:.0f} km from the list's article")
        if notes:
            reason = sources.overrides.get(country.code, {}).get("reason", "")
            lines.append(f"| {country.code} | {name} vs {row['article']} | {'; '.join(notes)} | {reason} |")
    return lines


def report(chosen, excluded, difficulty, sizes, failures, sources) -> str:
    levels = {level: sum(1 for v in difficulty.values() if v == level) for level in (1, 2, 3)}
    out = [
        "# Data report",
        "",
        "Written by `build.py`. Do not edit.",
        "",
        f"- Countries in the game: {len(chosen)}",
        f"- Difficulty 1 / 2 / 3: {levels[1]} / {levels[2]} / {levels[3]}",
        f"- Largest country (data, relief and terrain, as sent): {max(sizes.values()) / 1024:.0f} KB "
        f"of {sources.config['budget_kb']} KB",
        f"- With an inset: {', '.join(c.code for c in chosen if len(c.frames) > 1)}",
        f"- With no main river: {', '.join(c.code for c in chosen if not any(f['rivers'] for f in c.frames))}",
        f"- With no mountain range: {', '.join(c.code for c in chosen if not c.summit['range'])}",
        f"- Failures: {len(failures)}",
        "",
        *[f"- {failure}" for failure in failures],
        "",
        "## Differences from Wikipedia",
        "",
        "| Country | Summit | Difference | Override |",
        "| ------- | ------ | ---------- | -------- |",
        *cross_check(chosen, sources),
        "",
        "## Left out",
        "",
        *[f"- {code}: {reason}" for code, reason in sorted(excluded.items())],
        "",
        "## Countries",
        "",
        "| Code | Summit | m | Range | Level | Win km | KB |",
        "| ---- | ------ | - | ----- | ----- | ------ | -- |",
    ]
    for c in chosen:
        ranged = c.summit["range"]["en"] if c.summit["range"] else ""
        out.append(
            f"| {c.code} | {c.summit['names']['en']} | {c.summit['elevation']} | {ranged} "
            f"| {difficulty[c.code]} | {c.win_km:.0f} | {sizes[c.code] / 1024:.0f} |"
        )
    return "\n".join(out) + "\n"


def main() -> int:
    config = yaml.safe_load((ROOT / "config.yaml").read_text(encoding="utf-8"))
    overrides = yaml.safe_load((ROOT / "overrides.yaml").read_text(encoding="utf-8")) or {}
    sources = Sources(config, overrides)
    wanted = [a.upper() for a in sys.argv[1:]]
    rules = config["eligibility"]
    for folder in ("countries", "relief", "terrain", "towns"):
        (OUT / folder).mkdir(parents=True, exist_ok=True)

    chosen: list[Country] = []
    excluded: dict[str, str] = {}
    failures: list[str] = []
    everyone: dict[str, dict] = {}
    for code in sorted(config["countries"]):
        try:
            everyone[code] = sources.summit(code)
        except ValueError as problem:
            excluded[code] = f"{problem}."
    for code in sorted(wanted or config["countries"]):
        if code in rules["exclude"]:
            excluded[code] = rules["exclude"][code]
            continue
        if code not in everyone:
            continue
        try:
            country = Country(code, sources)
        except (KeyError, ValueError) as problem:
            failures.append(f"{code}: could not be built ({problem!r})")
            continue
        if country.circle_share > rules["max_circle_share"] and code not in rules["include"]:
            excluded[code] = (
                f"Too small: the winning circle ({country.win_km:.0f} km) covers "
                f"{min(country.circle_share, 1):.0%} of it."
            )
            continue
        gap = country.summit_gap_km()
        if gap > config["summit_tolerance_km"]:
            failures.append(f"{code}: the summit is {gap:.1f} km outside the country")
            continue
        if len(country.frames) > 1 and code not in config["insets"]:
            failures.append(f"{code}: needs an inset name in config.yaml")
            continue
        chosen.append(country)
        print(code, end=" ", flush=True)
    print()

    difficulty = difficulties(chosen, config)
    fact = facts(chosen, everyone)
    sizes = {}
    for country in chosen:
        sizes[country.code] = write(country, fact[country.code], config)
        print(country.code, end=" ", flush=True)
        if sizes[country.code] > config["budget_kb"] * 1024:
            failures.append(f"{country.code}: {sizes[country.code] / 1024:.0f} KB is over budget")
    print()

    if not wanted:
        index = [{"code": c.code, "difficulty": difficulty[c.code]} for c in chosen]
        (OUT / "index.json").write_text(json.dumps(index, separators=(",", ":")) + "\n", encoding="utf-8")
        keep = {c.code for c in chosen}
        for path in OUT.glob("*/*"):
            if path.stem.split("-")[0] not in keep:
                path.unlink()
        (ROOT / "report.md").write_text(
            report(chosen, excluded, difficulty, sizes, failures, sources),
            encoding="utf-8",
            newline="\n",
        )
    for failure in failures:
        print("FAIL", failure)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
