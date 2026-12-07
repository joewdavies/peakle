"""Spherical maths shared by the build: the same projection d3 draws with."""

from __future__ import annotations

import math

import numpy as np

EARTH_KM = 6371.0088


def distance_km(lat1: float, lon1: float, lat2, lon2):
    """Great-circle distance; lat2 and lon2 may be arrays."""
    p1, p2 = math.radians(lat1), np.radians(lat2)
    dp = p2 - p1
    dl = np.radians(np.asarray(lon2) - lon1)
    h = np.sin(dp / 2) ** 2 + math.cos(p1) * np.cos(p2) * np.sin(dl / 2) ** 2
    return 2 * EARTH_KM * np.arcsin(np.sqrt(np.clip(h, 0, 1)))


class Laea:
    """Lambert azimuthal equal-area, in km, centred on (lon0, lat0).

    d3.geoAzimuthalEqualArea().rotate([-lon0, -lat0]) puts a point at
    translate + scale * (x, -y) / EARTH_KM.
    """

    def __init__(self, lon0: float, lat0: float):
        self.lon0, self.lat0 = lon0, lat0
        self.sin0 = math.sin(math.radians(lat0))
        self.cos0 = math.cos(math.radians(lat0))

    def forward(self, coordinates: np.ndarray) -> np.ndarray:
        """(n, 2) lon/lat to (n, 2) km."""
        lon = np.radians(coordinates[:, 0] - self.lon0)
        lat = np.radians(coordinates[:, 1])
        cos_c = self.sin0 * np.sin(lat) + self.cos0 * np.cos(lat) * np.cos(lon)
        k = np.sqrt(2 / np.maximum(1 + cos_c, 1e-9))
        x = EARTH_KM * k * np.cos(lat) * np.sin(lon)
        y = EARTH_KM * k * (self.cos0 * np.sin(lat) - self.sin0 * np.cos(lat) * np.cos(lon))
        return np.column_stack([x, y])

    def inverse(self, points: np.ndarray) -> np.ndarray:
        """(n, 2) km to (n, 2) lon/lat."""
        x, y = points[:, 0], points[:, 1]
        rho = np.hypot(x, y)
        c = 2 * np.arcsin(np.clip(rho / (2 * EARTH_KM), -1, 1))
        safe = np.where(rho == 0, 1, rho)
        lat = np.arcsin(np.clip(np.cos(c) * self.sin0 + y * np.sin(c) * self.cos0 / safe, -1, 1))
        lon = np.arctan2(x * np.sin(c), safe * self.cos0 * np.cos(c) - y * self.sin0 * np.sin(c))
        lon = (np.degrees(lon) + self.lon0 + 540) % 360 - 180
        return np.column_stack([lon, np.where(rho == 0, self.lat0, np.degrees(lat))])


def mean_position(coordinates: np.ndarray, weights: np.ndarray) -> tuple[float, float]:
    """The weighted mean of points on the sphere, as (lon, lat)."""
    lon, lat = np.radians(coordinates[:, 0]), np.radians(coordinates[:, 1])
    vectors = np.column_stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])
    x, y, z = (vectors * weights[:, None]).sum(axis=0)
    return math.degrees(math.atan2(y, x)), math.degrees(math.atan2(z, math.hypot(x, y)))
