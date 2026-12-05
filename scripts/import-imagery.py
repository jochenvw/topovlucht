"""Render both offline basemaps for one province: python scripts/import-imagery.py drenthe

Reads bounds and size from src/provinces/<id>/province.json and writes aerial.webp and roads.webp
next to it. Needs Pillow and mapbox-vector-tile.
  aerial: Drenthe PDOK 2025 ortho; other areas IGN/PNOA, Sentinel-2 and NASA/MODIS (CC BY 4.0)
  roads:  OpenFreeMap vector tiles, © OpenMapTiles, © OpenStreetMap contributors (ODbL); no labels
"""
import gzip
import json
import math
import sys
from io import BytesIO
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from mapbox_vector_tile import decode
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parents[1] / "src" / "provinces" / sys.argv[1]
PROVINCE = json.loads((HERE / "province.json").read_text(encoding="utf-8"))
WEST, EAST, SOUTH, NORTH = (PROVINCE["bounds"][k] for k in ("west", "east", "south", "north"))
OUT = (2400, round(2400 * PROVINCE["size"][1] / PROVINCE["size"][0]))
W, H = OUT[0] * 2, OUT[1] * 2  # Roads render at double size, then downsample for smooth lines.
Z = PROVINCE.get("zoom", 10)
N = 2 ** Z
LAND = {"wood": "#b1d5b5", "forest": "#b1d5b5", "grass": "#c7e4c4", "farmland": "#dfead3",
        "residential": "#ecebe5", "industrial": "#dfdeda", "commercial": "#e6e3de"}
ROAD_RANK = {"minor": 1, "tertiary": 2, "secondary": 3, "primary": 4, "trunk": 5, "motorway": 6}
WATER = "#96cfda"


def fetch(url):
    request = Request(url, headers={"User-Agent": "Topovlucht/1.0 (github.com/jochenvw/topovlucht)"})
    with urlopen(request, timeout=100) as response:
        return response.read()


def aerial():
    if PROVINCE["id"] == "drenthe":
        url = "https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0"
        params = {"SERVICE": "WMS", "VERSION": "1.1.1", "REQUEST": "GetMap", "LAYERS": "2025_ortho25",
                  "STYLES": "", "SRS": "EPSG:4326", "BBOX": f"{WEST},{SOUTH},{EAST},{NORTH}",
                  "WIDTH": OUT[0], "HEIGHT": OUT[1], "FORMAT": "image/png"}
    else:
        url = "https://www.ign.es/wms-inspire/pnoa-ma"
        params = {"SERVICE": "WMS", "VERSION": "1.1.1", "REQUEST": "GetMap",
                  "LAYERS": "fondo,OI.OrthoimageCoverage", "STYLES": "", "SRS": "EPSG:4326",
                  "BBOX": f"{WEST},{SOUTH},{EAST},{NORTH}",
                  "WIDTH": OUT[0], "HEIGHT": OUT[1], "FORMAT": "image/jpeg"}
    image = Image.open(BytesIO(fetch(f"{url}?{urlencode(params)}")))
    image.convert("RGB").save(HERE / "aerial.webp", quality=84, method=5)


def tile_y(lat):
    return (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * N / 2


def pixel(x, y):
    lon = x / N * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / N))))
    return round((lon - WEST) / (EAST - WEST) * W), round((NORTH - lat) / (NORTH - SOUTH) * H)


def render_tile(url, tx, ty):
    raw = fetch(url.format(z=Z, x=tx, y=ty))
    layers = decode(gzip.decompress(raw) if raw.startswith(b"\x1f\x8b") else raw, default_options={"y_coord_down": True})
    left, top = pixel(tx, ty)
    right, bottom = pixel(tx + 1, ty + 1)
    image = Image.new("RGB", (right - left, bottom - top), "#d8edda")
    draw = ImageDraw.Draw(image)
    roads = []
    for name in ("landuse", "landcover", "water", "waterway", "transportation"):
        layer = layers.get(name, {})
        extent = layer.get("extent", 4096)

        def points(coords):
            return [(u - left, v - top) for u, v in (pixel(tx + x / extent, ty + y / extent) for x, y in coords)]

        for feature in layer.get("features", []):
            cls, kind = feature["properties"].get("class"), feature["geometry"]["type"]
            parts = feature["geometry"]["coordinates"]
            if kind in ("Polygon", "MultiPolygon"):
                color = WATER if name == "water" else LAND.get(cls)
                for rings in (parts if kind == "MultiPolygon" else [parts]) if color else []:
                    mask = Image.new("1", image.size)
                    shape = ImageDraw.Draw(mask)
                    shape.polygon(points(rings[0]), fill=1)
                    for hole in rings[1:]:
                        shape.polygon(points(hole), fill=0)
                    image.paste(color, (0, 0, *image.size), mask)
            elif kind in ("LineString", "MultiLineString"):
                for part in parts if kind == "MultiLineString" else [parts]:
                    if name == "waterway":
                        draw.line(points(part), fill=WATER, width=4 if cls in ("river", "canal") else 2)
                    elif name == "transportation" and cls in ROAD_RANK:
                        roads.append((ROAD_RANK[cls], points(part)))
    for rank in range(1, 7):  # Casings first, then fills, so junctions merge cleanly.
        lines = [p for r, p in roads if r == rank]
        for p in lines:
            draw.line(p, fill="#94a1ad", width=rank + 2, joint="curve")
        for p in lines:
            draw.line(p, fill="#f3d9a1" if rank >= 5 else "#f5f4ed", width=rank, joint="curve")
    return image, (left, top)


def road_map():
    url = json.loads(fetch("https://tiles.openfreemap.org/planet"))["tiles"][0]
    result = Image.new("RGB", (W, H))
    for tx in range(int((WEST + 180) / 360 * N), int((EAST + 180) / 360 * N) + 1):
        for ty in range(int(tile_y(NORTH)), int(tile_y(SOUTH)) + 1):
            tile, corner = render_tile(url, tx, ty)
            result.paste(tile, corner)
    result.resize(OUT, Image.Resampling.LANCZOS).save(HERE / "roads.webp", lossless=True, method=5)


if __name__ == "__main__":
    aerial()
    road_map()
    print(f"Wrote aerial.webp and roads.webp ({OUT[0]} × {OUT[1]}) for {PROVINCE['name']}")
