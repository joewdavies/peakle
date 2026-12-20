"""Coarse hillshades from the AWS Terrain Tiles (Terrarium encoding).

One grey picture per frame, in the frame's own projection, where flat ground is
mid grey (128): drawn with `hard-light` it leaves flat land as it was, in light
and dark alike.
"""

from __future__ import annotations

import io
import math
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import requests
from PIL import Image, ImageDraw

from geo import Laea

TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
CACHE = Path(__file__).resolve().parent / "cache" / "tiles"
HEADERS = {"User-Agent": "geo-data-pipeline/1.0 (python-requests)"}
FLAT = math.cos(math.radians(45))


def tile(z: int, x: int, y: int) -> np.ndarray:
    path = CACHE / f"{z}_{x}_{y}.png"
    if not path.exists():
        for attempt in range(5):
            try:
                response = requests.get(TILES.format(z=z, x=x, y=y), headers=HEADERS, timeout=60)
                response.raise_for_status()
                break
            except requests.RequestException:
                if attempt == 4:
                    raise
                time.sleep(3 * (attempt + 1))
        temporary = path.with_suffix(".part")
        temporary.write_bytes(response.content)
        temporary.replace(path)
    rgb = np.asarray(Image.open(io.BytesIO(path.read_bytes())).convert("RGB"), dtype=np.float32)
    return rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768


def elevations(coordinates: np.ndarray, km_per_pixel: float) -> np.ndarray:
    """Height in metres at each lon/lat, from tiles about as fine as needed."""
    CACHE.mkdir(parents=True, exist_ok=True)
    lat = np.clip(coordinates[:, 1], -85, 85)
    middle = math.cos(math.radians(float(np.median(lat))))
    z = max(1, min(11, math.ceil(math.log2(156.543 * middle / km_per_pixel))))
    size = 256 * 2**z
    x = (coordinates[:, 0] + 180) / 360 * size
    y = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * size
    x = np.floor(x).astype(np.int64) % size
    y = np.clip(np.floor(y).astype(np.int64), 0, size - 1)

    keys = (x // 256) * 2**z + (y // 256)
    wanted = np.unique(keys)
    with ThreadPoolExecutor(8) as pool:
        loaded = dict(zip(wanted, pool.map(lambda k: tile(z, int(k // 2**z), int(k % 2**z)), wanted)))
    result = np.zeros(len(x), dtype=np.float32)
    for key, data in loaded.items():
        here = keys == key
        result[here] = data[y[here] % 256, x[here] % 256]
    return result


def hillshade(projection: Laea, extent, rings, max_px: int) -> Image.Image:
    """`extent` is (x0, y0, x1, y1) in km with y up; `rings` the land outline."""
    x0, y0, x1, y1 = extent
    km_per_pixel = max(x1 - x0, y1 - y0) / max_px
    width = max(1, round((x1 - x0) / km_per_pixel))
    height = max(1, round((y1 - y0) / km_per_pixel))
    # Sampled twice as finely as the picture, then shrunk, to avoid speckle.
    w, h = width * 2, height * 2
    xs = x0 + (np.arange(w) + 0.5) / w * (x1 - x0)
    ys = y1 - (np.arange(h) + 0.5) / h * (y1 - y0)
    gx, gy = np.meshgrid(xs, ys)
    lonlat = projection.inverse(np.column_stack([gx.ravel(), gy.ravel()]))
    ground = np.maximum(elevations(lonlat, km_per_pixel / 2), 0).reshape(h, w)

    metres = km_per_pixel / 2 * 1000
    down, east = np.gradient(ground, metres)
    north = -down
    steep = float(np.percentile(np.hypot(east, north), 98))
    # Coarse pixels flatten every slope, so exaggerate; but not so much that
    # plains look like mountains.
    exaggeration = min(max(0.7 / max(steep, 1e-6), 1.0), 12.0)
    east, north = east * exaggeration, north * exaggeration
    # Light from the north-west, 45 degrees up.
    light = np.array([-0.5, 0.5, FLAT])
    shade = (-east * light[0] - north * light[1] + light[2]) / np.sqrt(east**2 + north**2 + 1)
    grey = np.clip(128 + (shade - FLAT) * 190, 20, 235)

    mask = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(mask)
    for outer, holes in rings:
        for ring, fill in [(outer, 255)] + [(hole, 0) for hole in holes]:
            pixels = [((x - x0) / (x1 - x0) * w, (y1 - y) / (y1 - y0) * h) for x, y in ring]
            draw.polygon(pixels, fill=fill, outline=255)
    grey = np.where(np.asarray(mask) > 0, grey, 128)
    picture = Image.fromarray(np.round(grey).astype(np.uint8), mode="L")
    return picture.resize((width, height), Image.LANCZOS)


def terrain(lat: float, lon: float, width_km: float, size: int) -> np.ndarray:
    """Metres above the sea on a square grid around a summit, north row first."""
    # Sampled twice as finely as the grid, then averaged, as for the hillshade.
    n = size * 2
    offsets = ((np.arange(n) + 0.5) / n - 0.5) * width_km
    gx, gy = np.meshgrid(offsets, -offsets)
    lonlat = Laea(lon, lat).inverse(np.column_stack([gx.ravel(), gy.ravel()]))
    ground = np.maximum(elevations(lonlat, width_km / n), 0)
    return np.round(ground.reshape(size, 2, size, 2).mean(axis=(1, 3))).astype("<i2")
