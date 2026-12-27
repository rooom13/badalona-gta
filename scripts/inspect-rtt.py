#!/usr/bin/env python3
"""
Inspect an ICGC Referencial Topografic Territorial (RTT) GeoPackage and report whether it can
refine the Badalona roads: which transport layers exist, geometry type, attributes, and how much
falls inside our world bbox. Read-only: writes nothing.

Usage: python3 scripts/inspect-rtt.py /path/to/rtt.gpkg
"""
import sys

import pyogrio
from pyproj import Transformer

# Same bbox as the game world (south, west, north, east) -> EPSG:25831 (ETRS89 / UTM 31N)
S, W, N, E = 41.4139, 2.1873, 41.4746, 2.2797
KEYS = ("transport", "via", "vial", "carret", "pont", "tunel", "voral", "calcada", "pas")


def main(path: str) -> None:
    to_utm = Transformer.from_crs("EPSG:4326", "EPSG:25831", always_xy=True)
    x0, y0 = to_utm.transform(W, S)
    x1, y1 = to_utm.transform(E, N)
    bbox = (min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))
    print(f"World bbox in EPSG:25831: {tuple(round(v) for v in bbox)}\n")

    layers = pyogrio.list_layers(path)
    print(f"{len(layers)} layers in {path}")
    for name, gtype in layers:
        print(f"  - {name}  [{gtype}]")

    print("\n=== Transport-like layers ===")
    found = False
    for name, gtype in layers:
        if not any(k in name.lower() for k in KEYS):
            continue
        found = True
        info = pyogrio.read_info(path, layer=name)
        n_all = info["features"]
        n_box = pyogrio.read_info(path, layer=name, bbox=bbox)["features"] if n_all else 0
        print(f"\n{name}  geom={info['geometry_type']}  crs={info['crs']}  total={n_all}  in_bbox={n_box}")
        print("  fields:", ", ".join(info["fields"]))
        if n_box:
            df = pyogrio.read_dataframe(path, layer=name, bbox=bbox, max_features=3)
            print(df.drop(columns="geometry").to_string(max_colwidth=28))
    if not found:
        print("No layer name matched transport keywords; review the full list above.")

    print(
        "\nDecision hints:\n"
        " - Need POLYGON layers for carriageway/sidewalk/bridge to refine widths and junctions.\n"
        " - If only LINE axes exist, RTT adds little beyond OSM (width attribute aside).\n"
        " - Check fields for width, surface, bridge/tunnel (pont/tunel) and street name."
    )


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
