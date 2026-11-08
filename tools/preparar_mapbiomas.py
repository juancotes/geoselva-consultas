"""Preparar metateselas para GeoSelva desde MapBiomas GeoTIFF de clases.

Uso (fuera de la web):
  pip install rasterio numpy pillow
  python tools/preparar_mapbiomas.py --raster colombia_coverage_2024.tif --paleta mapbiomas_colombia_c3_qgis_colormap.txt --salida data/mb --min-zoom 5 --max-zoom 10

Las teselas se pueden publicar en GitHub Pages sin servicios de mapas externos.
"""
import argparse, math
from pathlib import Path
import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import Affine
from PIL import Image


def lonlat_to_xyz(lon, lat, z):
    return ((lon + 180) / 360 * 2 ** z,
            (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** z)


def palette(filename):
    rgb = {0: (247, 247, 240)}
    for line in Path(filename).read_text(encoding='utf-8').splitlines():
        parts = line.split(',')
        try:
            rgb[int(parts[0])] = tuple(int(k) for k in parts[1:4])
        except (IndexError, ValueError):
            continue
    return sum((list(rgb.get(i, (247, 247, 240))) for i in range(256)), [])


def produce(ds, outdir, colors, z, downsample):
    height = math.ceil(ds.height / downsample)
    width = math.ceil(ds.width / downsample)
    values = ds.read(1, out_shape=(height, width), resampling=Resampling.nearest)
    gt = ds.transform * Affine.scale(ds.width / width, ds.height / height)
    start_x, start_y = lonlat_to_xyz(ds.bounds.left, ds.bounds.top, z)
    end_x, end_y = lonlat_to_xyz(ds.bounds.right, ds.bounds.bottom, z)
    count = 0
    for my in range(int(start_y // 4), int(end_y // 4) + 1):
        for mx in range(int(start_x // 4), int(end_x // 4) + 1):
            lon = (mx * 1024 + np.arange(1024) + .5) / (256 * 2 ** z) * 360 - 180
            col = np.floor((lon - gt.c) / gt.a).astype(np.int32)
            yy = (my * 1024 + np.arange(1024) + .5) / (256 * 2 ** z)
            lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * yy))))
            row = np.floor((lat - gt.f) / gt.e).astype(np.int32)
            valid_x = (col >= 0) & (col < width)
            valid_y = (row >= 0) & (row < height)
            if not valid_x.any() or not valid_y.any():
                continue
            tile = np.zeros((1024, 1024), dtype=np.uint8)
            tile[np.ix_(valid_y, valid_x)] = values[np.ix_(row[valid_y], col[valid_x])]
            if not np.any(tile):
                continue
            target = Path(outdir) / str(z) / str(mx)
            target.mkdir(parents=True, exist_ok=True)
            image = Image.fromarray(tile, 'P')
            image.putpalette(colors)
            image.save(target / f'{my}.png', optimize=True, compress_level=5)
            count += 1
    print(f'Zoom {z}: {count} metateselas')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raster', required=True)
    parser.add_argument('--paleta', required=True)
    parser.add_argument('--salida', default='data/mb')
    parser.add_argument('--min-zoom', type=int, default=5)
    parser.add_argument('--max-zoom', type=int, default=10)
    args = parser.parse_args()
    colors = palette(args.paleta)
    with rasterio.open(args.raster) as ds:
        if ds.count != 1 or ds.crs.to_epsg() != 4326:
            raise SystemExit('Se necesita un raster de clases de una banda en EPSG:4326')
        for z in range(args.min_zoom, args.max_zoom + 1):
            factor = max(2, 2 ** max(2, 12 - z))
            produce(ds, args.salida, colors, z, factor)
