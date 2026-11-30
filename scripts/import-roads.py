"""Rebuild the unlabelled basemap. Optional dependencies: Pillow, mapbox-vector-tile."""
import gzip
import json
import math
from pathlib import Path
from urllib.request import Request, urlopen

from mapbox_vector_tile import decode
from PIL import Image, ImageDraw

# These are the same geographic bounds and aspect ratio as the aerial layer.
WEST, SOUTH, EAST, NORTH = 5.98, 52.57, 7.24, 53.25
W, H = 4800, 4320
Z = 10
N = 2 ** Z
def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": "Topovlucht/1.0 (github.com/jochenvw/topovlucht)"}), timeout=45) as response:
        return response.read()


tile_url = json.loads(fetch("https://tiles.openfreemap.org/planet"))["tiles"][0]


def tile_y(lat):
    return (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * N / 2


def pixel(x, y):
    lon = x / N * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / N))))
    return round((lon - WEST) / (EAST - WEST) * W), round((NORTH - lat) / (NORTH - SOUTH) * H)


def render_tile(tx, ty):
    raw = fetch(tile_url.format(z=Z, x=tx, y=ty))
    layers = decode(gzip.decompress(raw) if raw.startswith(b"\x1f\x8b") else raw,
                    default_options={"y_coord_down": True})
    left, top = pixel(tx, ty)
    right, bottom = pixel(tx + 1, ty + 1)
    image = Image.new("RGB", (right - left, bottom - top), "#d8edda")
    draw = ImageDraw.Draw(image)
    roads = []
    for name in ("landuse", "landcover", "water", "waterway", "transportation"):
        layer = layers.get(name, {})
        for feature in layer.get("features", []):
            cls = feature["properties"].get("class")
            kind = feature["geometry"]["type"]
            parts = feature["geometry"]["coordinates"]
            extent = layer["extent"]

            def points(coords):
                result = []
                for x, y in coords:
                    u, v = pixel(tx + x / extent, ty + y / extent)
                    result.append((u - left, v - top))
                return result

            if kind in ("Polygon", "MultiPolygon"):
                color = "#96cfda" if name == "water" else {
                    "wood": "#b1d5b5", "forest": "#b1d5b5", "grass": "#c7e4c4",
                    "farmland": "#dfead3", "residential": "#ecebe5",
                    "industrial": "#dfdeda", "commercial": "#e6e3de",
                }.get(cls)
                if not color:
                    continue
                for rings in parts if kind == "MultiPolygon" else [parts]:
                    exterior = points(rings[0])
                    if len(rings) == 1:
                        draw.polygon(exterior, fill=color)
                    else:
                        mask = Image.new("1", image.size)
                        md = ImageDraw.Draw(mask)
                        md.polygon(exterior, fill=1)
                        for ring in rings[1:]:
                            md.polygon(points(ring), fill=0)
                        image.paste(color, (0, 0, *image.size), mask)
            elif kind in ("LineString", "MultiLineString"):
                for part in parts if kind == "MultiLineString" else [parts]:
                    if name == "waterway":
                        draw.line(points(part), fill="#96cfda", width=4 if cls in ("river", "canal") else 2)
                    elif name == "transportation":
                        rank = {"minor": 1, "tertiary": 2, "secondary": 3, "primary": 4,
                                "trunk": 5, "motorway": 6}.get(cls)
                        if rank:
                            roads.append((rank, points(part)))
    for rank in range(1, 7):
        lines = [p for r, p in roads if r == rank]
        for p in lines:
            draw.line(p, fill="#94a1ad", width=rank + 2, joint="curve")
        for p in lines:
            draw.line(p, fill="#f3d9a1" if rank >= 5 else "#f5f4ed", width=rank, joint="curve")
    return image, (left, top)


if __name__ == "__main__":
    result = Image.new("RGB", (W, H))
    for tx in range(int((WEST + 180) / 360 * N), int((EAST + 180) / 360 * N) + 1):
        for ty in range(int(tile_y(NORTH)), int(tile_y(SOUTH)) + 1):
            tile, corner = render_tile(tx, ty)
            result.paste(tile, corner)
    result.resize((2400, 2160), Image.Resampling.LANCZOS).save(
        Path(__file__).resolve().parents[1] / "src" / "drenthe-roads.webp", lossless=True, method=5)
    print("Rendered unlabelled OpenStreetMap road map from", tile_url)
