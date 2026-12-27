#!/usr/bin/env python3
"""
Fetches real bare-earth 2m LiDAR MDT elevation from ICGC Catalunya (Terrain-RGB)
for the full Badalona / Santa Coloma / Sant Adrià / Montgat metropolitan bbox:
  south=41.4139, west=2.1873, north=41.4746, east=2.2797
Outputs: public/data/world-elevation.json
"""
import io
import json
import math
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ORIGIN_LAT = 41.44425
ORIGIN_LON = 2.23350
BBOX = {
    "south": 41.3200,
    "west": 2.0550,
    "north": 41.4820,
    "east": 2.2920,
}

PAD_LAT = 0.003
PAD_LON = 0.004
MIN_LAT = BBOX["south"] - PAD_LAT
MAX_LAT = BBOX["north"] + PAD_LAT
MIN_LON = BBOX["west"] - PAD_LON
MAX_LON = BBOX["east"] + PAD_LON

EARTH_RADIUS = 6378137.0
DEG2RAD = math.pi / 180.0
COS_ORIGIN = math.cos(ORIGIN_LAT * DEG2RAD)


def latlon_to_xz(lat, lon):
    x = (lon - ORIGIN_LON) * DEG2RAD * EARTH_RADIUS * COS_ORIGIN
    z = -(lat - ORIGIN_LAT) * DEG2RAD * EARTH_RADIUS
    return (round(x, 2), round(z, 2))


def lon_to_tile_x(lon, z):
    return ((lon + 180.0) / 360.0) * (1 << z)


def lat_to_tile_y(lat, z):
    rad = math.radians(lat)
    return ((1.0 - math.log(math.tan(rad) + 1.0 / math.cos(rad)) / math.pi) / 2.0) * (1 << z)


def fetch_tile(args):
    z, tx, ty = args
    cache_dir = os.path.join(".cache", "icgc-lidar", str(z), str(tx))
    cache_file = os.path.join(cache_dir, f"{ty}.png")
    if os.path.exists(cache_file):
        return (tx, ty, Image.open(cache_file).convert("RGB"))
    url = f"https://tilemaps.icgc.cat/tileserver/tileserver.php/terreny_icgc_2m_rgb/{z}/{tx}/{ty}.png"
    req = urllib.request.Request(url, headers={"User-Agent": "BadalonaGTA/4.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = resp.read()
    os.makedirs(cache_dir, exist_ok=True)
    with open(cache_file, "wb") as f:
        f.write(data)
    img = Image.open(io.BytesIO(data)).convert("RGB")
    return (tx, ty, img)


def main():
    z = 14
    tx_min = math.floor(lon_to_tile_x(MIN_LON, z))
    tx_max = math.floor(lon_to_tile_x(MAX_LON, z))
    ty_min = math.floor(lat_to_tile_y(MAX_LAT, z))
    ty_max = math.floor(lat_to_tile_y(MIN_LAT, z))

    tile_coords = [(z, tx, ty) for ty in range(ty_min, ty_max + 1) for tx in range(tx_min, tx_max + 1)]
    print(f"Downloading/loading {len(tile_coords)} ICGC 2m LiDAR Terrain-RGB tiles (z={z})...")

    tiles = {}
    with ThreadPoolExecutor(max_workers=8) as ex:
        for tx, ty, img in ex.map(fetch_tile, tile_coords):
            tiles[(tx, ty)] = img

    # Ultra-high-precision 4096 x 3600 (~4.8m horizontal spacing, 2cm vertical precision, mobile-safe <= 4096px)
    cols = 4096
    rows = 3600
    scale = 0.02  # 2 cm per integer step (0..1310.7m)

    # Precompute tile pixel lookups for every row and column for super fast sampling
    row_ty = []
    row_py = []
    for r in range(rows):
        lat = MAX_LAT - (r / (rows - 1)) * (MAX_LAT - MIN_LAT)
        ty_f = lat_to_tile_y(lat, z)
        ty = int(math.floor(ty_f))
        py = min(511, max(0, int((ty_f - ty) * 512)))
        row_ty.append(ty)
        row_py.append(py)

    col_tx = []
    col_px = []
    for c in range(cols):
        lon = MIN_LON + (c / (cols - 1)) * (MAX_LON - MIN_LON)
        tx_f = lon_to_tile_x(lon, z)
        tx = int(math.floor(tx_f))
        px = min(511, max(0, int((tx_f - tx) * 512)))
        col_tx.append(tx)
        col_px.append(px)

    # Convert tiles to raw RGB bytes for fast O(1) indexing
    tile_bytes = {k: img.tobytes() for k, img in tiles.items()}
    out_rgb = bytearray(cols * rows * 3)
    min_elev = 1e9
    max_elev = -1e9
    inv_scale = 1.0 / scale

    for r in range(rows):
        ty = row_ty[r]
        py_off = row_py[r] * 512
        row_out_off = r * cols * 3
        for c in range(cols):
            tb = tile_bytes.get((col_tx[c], ty))
            if tb is None:
                elev = 0.0
            else:
                idx = (py_off + col_px[c]) * 3
                R = tb[idx]
                G = tb[idx + 1]
                B = tb[idx + 2]
                elev = -10000.0 + (R * 65536 + G * 256 + B) * 0.1
                if elev < 0.05:
                    elev = 0.0
            if elev < min_elev:
                min_elev = elev
            if elev > max_elev:
                max_elev = elev
            q = int(elev * inv_scale + 0.5)
            if q < 0:
                q = 0
            elif q > 65535:
                q = 65535
            o = row_out_off + c * 3
            out_rgb[o] = (q >> 8) & 255
            out_rgb[o + 1] = q & 255
            out_rgb[o + 2] = 0

    os.makedirs("public/data", exist_ok=True)
    png_path = "public/data/world-elevation.png"
    out_img = Image.frombytes("RGB", (cols, rows), bytes(out_rgb))
    out_img.save(png_path, format="PNG", optimize=True, compress_level=9)
    png_kb = os.path.getsize(png_path) / 1024.0

    min_x, min_z = latlon_to_xz(MAX_LAT, MIN_LON)
    max_x, max_z = latlon_to_xz(MIN_LAT, MAX_LON)

    out = {
        "source": "ICGC Catalunya 2m LiDAR MDT (Terrain-RGB · 4.8m Ultra-HD)",
        "origin": {"lat": ORIGIN_LAT, "lon": ORIGIN_LON},
        "boundsXZ": {"minX": min_x, "maxX": max_x, "minZ": min_z, "maxZ": max_z},
        "boundsLatLon": {
            "minLat": MIN_LAT,
            "maxLat": MAX_LAT,
            "minLon": MIN_LON,
            "maxLon": MAX_LON,
        },
        "cols": cols,
        "rows": rows,
        "minElev": round(min_elev, 2),
        "maxElev": round(max_elev, 2),
        "pngFile": "/data/world-elevation.png",
        "scale": scale,
    }

    out_path = "public/data/world-elevation.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(
        f"Saved {png_path} ({png_kb:.1f} KB, {cols}x{rows}) + {out_path} — "
        f"ICGC LiDAR elevation range: {min_elev:.1f}m .. {max_elev:.1f}m"
    )


if __name__ == "__main__":
    main()
