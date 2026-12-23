"""What lies around each country on its map: all land, country by country, and
large lakes. Writes public/data/around/CODE.json from
the outlines in public/data/countries, so it runs after build.py.

Usage: python pipeline/around.py [CODE ...]

A file holds one entry per frame: `unit`, in km, and rings of whole units east and
north of the frame's centre, each as x, y and then steps.
"""

from __future__ import annotations

import gzip
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import shapely
from shapely import make_valid
from shapely.geometry import MultiPolygon, Point, Polygon, box, shape
from shapely.ops import unary_union

from geo import Laea

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / "cache"
OUT = ROOT.parent / "public" / "data"
# The map zooms out and pans past the country, on screens of any shape.
REACH = 3.5
# An inset is a panel of its own, seldom much wider than its land.
INSET_REACH = 1.6
# Beyond this the projection stretches too much to be of use.
FARTHEST_KM = 9000
MAX_LAKE_RANK = 6
BUDGET = 50_000


def parts(geometry, kind: str) -> list:
    """The simple geometries of one kind in any geometry."""
    if geometry.geom_type == kind:
        return [geometry]
    return [p for g in getattr(geometry, "geoms", []) for p in parts(g, kind)]


def read(name: str) -> list[tuple[dict, object]]:
    features = json.loads((CACHE / name).read_text(encoding="utf-8"))["features"]
    # Long straight edges bend in the projection: give them points to bend at.
    return [(f["properties"], shapely.segmentize(shape(f["geometry"]), 0.5)) for f in features]


def projected(geometry, projection: Laea, antipode: Point, window, smallest: float):
    """The geometry in km, cut to the window; None if nothing is in it."""
    kept, seam = [], []
    for polygon in parts(geometry, "Polygon"):
        # Around the antipode the projection turns a polygon inside out.
        if polygon.distance(antipode) < 1:
            continue
        flat = shapely.transform(polygon, projection.forward)
        if flat.area < smallest / 4 or not box(*flat.bounds).intersects(window):
            continue
        west, _, east, _ = polygon.bounds
        whole = flat if flat.is_valid else make_valid(flat)
        (seam if west < -179.99 or east > 179.99 else kept).append(whole)
    if len(seam) > 1:
        # The tiny buffer closes the cut at 180 degrees.
        kept.append(unary_union([p.buffer(0.02) for p in seam]).buffer(-0.02))
    else:
        kept.extend(seam)
    cut = [p if window.contains(p) else p.intersection(window) for p in kept]
    cut = [q for p in cut for q in parts(p, "Polygon")]
    return MultiPolygon(cut) if cut else None


def steps(line, unit: float) -> list[int]:
    """Whole units: the first point, then the step to each next one."""
    points = np.round(np.array(line.coords)[:, :2] / unit).astype(int)
    moved = np.any(np.diff(points, axis=0) != 0, axis=1)
    points = points[np.concatenate([[True], moved])]
    if len(points) < 2:
        return []
    return np.concatenate([points[:1], np.diff(points, axis=0)]).ravel().tolist()


def rings(polygons: list[Polygon], unit: float) -> list[list[int]]:
    found = [steps(r, unit) for p in polygons for r in (p.exterior, *p.interiors)]
    return [r for r in found if len(r) >= 8]


def frame_around(frame: dict, countries, lakes) -> dict:
    lon, lat = frame["center"]
    projection = Laea(lon, lat)
    antipode = Point((lon + 360) % 360 - 180, -lat)
    west, south, east, north = frame["bounds"]
    diagonal = math.hypot(east - west, north - south)
    reach = INSET_REACH if frame["id"] == "inset" else REACH
    half = min(FARTHEST_KM, reach * max(east - west, north - south) / 2)
    window = box(-half, -half, half, half)
    unit = float(f"{diagonal / 2000:.3g}")
    detail = diagonal / 450
    smallest = (diagonal / 250) ** 2

    lands = [projected(g, projection, antipode, window, smallest) for _, g in countries]
    lands = [l for l in lands if l is not None]
    lands = [MultiPolygon([p for p in parts(l, "Polygon") if p.area > smallest]) for l in lands]
    lands = [l for l in lands if not l.is_empty]
    # Together, so that two neighbours keep one line between them.
    lands = list(shapely.coverage_simplify(lands, detail)) if lands else []
    lands = [make_valid(l) for l in lands if not l.is_empty]

    water = [projected(g, projection, antipode, window, smallest) for p, g in lakes if (p.get("scalerank") or 0) <= MAX_LAKE_RANK]
    water = [p for l in water if l is not None for p in parts(l, "Polygon") if p.area > smallest * 4]
    water = [q for p in water for q in parts(make_valid(p.simplify(detail)), "Polygon")]
    return {
        "unit": unit,
        "land": rings([p for l in lands for p in parts(l, "Polygon")], unit),
        "lakes": rings(water, unit),
    }


SOURCES: list = []


def start() -> None:
    SOURCES.extend([read("ne_10m_admin_0_countries_deu.geojson"), read("ne_10m_lakes.geojson")])


def write(code: str) -> tuple[str, int]:
    data = json.loads((OUT / "countries" / f"{code}.json").read_text(encoding="utf-8"))
    text = json.dumps([frame_around(f, *SOURCES) for f in data["frames"]], separators=(",", ":")).encode()
    (OUT / "around" / f"{code}.json").write_bytes(text)
    return code, len(gzip.compress(text, 9))


def main() -> int:
    codes = sys.argv[1:] or sorted(p.stem for p in (OUT / "countries").glob("*.json"))
    (OUT / "around").mkdir(exist_ok=True)
    with ProcessPoolExecutor(max_workers=6, initializer=start) as pool:
        sizes = dict(pool.map(write, codes))
    worst = sorted(sizes, key=sizes.get, reverse=True)[:8]
    print(f"{len(sizes)} files, {sum(sizes.values()) / 1000:.0f} KB gzipped; largest:", {c: sizes[c] for c in worst})
    over = [c for c in codes if sizes[c] > BUDGET]
    if over:
        print("Over budget:", over)
    return 1 if over else 0


if __name__ == "__main__":
    sys.exit(main())
