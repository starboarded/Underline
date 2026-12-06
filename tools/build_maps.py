"""Build Underline city water maps from GSHHG coastlines + WDBII river centrelines.
Usage: python3 -I build_maps.py <basemap_data_dir> <out.js> [preview.png]"""
import numpy as np, json, math, sys
from shapely.geometry import Polygon, MultiPolygon, box, LineString
from shapely.ops import unary_union, transform
from shapely import make_valid

D, OUT = sys.argv[1], sys.argv[2]
PREVIEW = sys.argv[3] if len(sys.argv) > 3 else None
PW = 1400.0           # playable width in game units
EXT = 1.7             # data extent relative to playable area
CITIES = [
 dict(id='london', name='London', country='United Kingdom', lat=51.503, lon=-0.085, w=30, river=22, cross='tunnel'),
 dict(id='paris', name='Paris', country='France', lat=48.857, lon=2.335, w=19, river=19, cross='bridge'),
 dict(id='newyork', name='New York', country='United States', lat=40.728, lon=-73.975, w=30, river=0, cross='tunnel'),
 dict(id='hongkong', name='Hong Kong', country='China', lat=22.300, lon=114.175, w=22, river=0, cross='tunnel'),
 dict(id='istanbul', name='Istanbul', country='Türkiye', lat=41.030, lon=29.010, w=26, river=0, cross='tunnel'),
 dict(id='sydney', name='Sydney', country='Australia', lat=-33.855, lon=151.205, w=22, river=0, cross='bridge'),
 dict(id='seattle', name='Seattle', country='United States', lat=47.620, lon=-122.320, w=22, river=0, cross='bridge'),
 dict(id='budapest', name='Budapest', country='Hungary', lat=47.500, lon=19.055, w=19, river=26, cross='bridge'),
]

def bbox_of(c, ext):
    wkm = c['w'] * ext; hkm = c['w'] / 1.6 * ext
    dlat = hkm / 2 / 110.57; dlon = wkm / 2 / (111.32 * math.cos(math.radians(c['lat'])))
    return (c['lon'] - dlon, c['lat'] - dlat, c['lon'] + dlon, c['lat'] + dlat)

def read(meta, dat, bbs):
    f = open(dat, 'rb'); out = {k: [] for k in bbs}
    for ln in open(meta):
        s = ln.split()
        typ = int(s[0]); npts = int(s[2]); south = float(s[3]); north = float(s[4]); off = int(s[5]); nb = int(s[6])
        hits = [k for k, b in bbs.items() if not (north < b[1] or south > b[3])]
        if not hits: continue
        f.seek(off); a = np.frombuffer(f.read(nb), dtype='<f4').astype('f8').reshape(npts, 2)
        lo0, lo1 = a[:, 0].min(), a[:, 0].max()
        for k in hits:
            b = bbs[k]
            if lo1 < b[0] or lo0 > b[2]: continue
            out[k].append((typ, a))
    return out

def chaikin(coords, it=2, closed=True):
    pts = np.array(coords[:-1] if closed else coords)
    for _ in range(it):
        if len(pts) < 4: break
        nxt = np.roll(pts, -1, axis=0)
        q = 0.75 * pts + 0.25 * nxt; r = 0.25 * pts + 0.75 * nxt
        pts = np.empty((len(q) * 2, 2)); pts[0::2] = q; pts[1::2] = r
    return pts

def polys_of(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']

bbs = {c['id']: bbox_of(c, EXT) for c in CITIES}
G = read(D + '/gshhsmeta_f.dat', D + '/gshhs_f.dat', bbs)
R = read(D + '/riversmeta_f.dat', D + '/rivers_f.dat', bbs)
result = []
for c in CITIES:
    lon0, lat0 = c['lon'], c['lat']; U = PW / c['w']
    kx = 111.32 * math.cos(math.radians(lat0)) * U; ky = 110.57 * U
    proj = lambda x, y, z=None: ((np.asarray(x) - lon0) * kx, -(np.asarray(y) - lat0) * ky)
    b = bbs[c['id']]; bb = box(*b)
    land, lakes, isl = [], [], []
    for typ, a in G[c['id']]:
        p = make_valid(Polygon(a)).intersection(bb)
        if p.is_empty: continue
        (land if typ == 1 else isl if typ == 3 else lakes).append(p)
    L = unary_union(land) if land else Polygon()
    L = L.difference(unary_union(lakes)) if lakes else L
    L = L.union(unary_union(isl)) if isl else L
    water = transform(proj, bb.difference(L))
    gbox = transform(proj, bb)
    if c['river']:
        lines = []
        for typ, a in R[c['id']]:
            ln = transform(proj, LineString(a)).intersection(gbox.buffer(60))
            for l in ([ln] if ln.geom_type == 'LineString' else getattr(ln, 'geoms', [])):
                if l.geom_type == 'LineString' and l.length > 250: lines.append(l)
        if lines:
            riv = unary_union([l.simplify(1.0).buffer(c['river'] / 2, cap_style=1, join_style=1, quad_segs=6) for l in lines])
            water = unary_union([water, riv]).intersection(gbox)
    water = water.buffer(0)
    # drop specks: tiny islands (holes) and tiny lakes
    keep = []
    for p in polys_of(water):
        if p.area < 300: continue
        holes = [h for h in p.interiors if Polygon(h).area >= 300]
        keep.append(Polygon(p.exterior, holes))
    water = unary_union(keep).buffer(0)
    rings = []
    for p in polys_of(water.simplify(0.9)):
        for ring in [p.exterior] + list(p.interiors):
            pts = chaikin(list(ring.coords), 2)
            r2 = Polygon(pts).simplify(0.45)
            if r2.is_empty or r2.geom_type != 'Polygon': continue
            flat = [round(v, 1) for xy in list(r2.exterior.coords)[:-1] for v in xy]
            if len(flat) >= 6: rings.append(flat)
    minx, miny, maxx, maxy = gbox.bounds
    playH = PW / 1.6
    share = water.intersection(box(-PW / 2, -playH / 2, PW / 2, playH / 2)).area / (PW * playH)
    npts = sum(len(r) // 2 for r in rings)
    print(f"{c['id']:10s} water {share*100:5.1f}%  rings {len(rings):4d}  points {npts}")
    result.append(dict(id=c['id'], name=c['name'], country=c['country'], cross=c['cross'],
                       extent=[round(minx, 1), round(miny, 1), round(maxx, 1), round(maxy, 1)], water=rings))

js = ('// City water maps for Underline. Coastlines: GSHHG (Wessel & Smith, LGPL) via basemap-data-hires;\n'
      '// rivers: WDBII centrelines widened for play. Units: 1400 = playable map width.\n'
      'window.UNDERLINE_MAPS=' + json.dumps(result, separators=(',', ':')) + ';\n')
open(OUT, 'w').write(js)
print('bytes', len(js))

if PREVIEW:
    from PIL import Image, ImageDraw
    tiles = []
    for m in result:
        W = 560; minx, miny, maxx, maxy = m['extent']; s = W / (maxx - minx); H = int((maxy - miny) * s)
        im = Image.new('L', (W, H), 0)
        dr = ImageDraw.Draw(im)
        for r in m['water']:
            mask = Image.new('1', (W, H), 0)
            ImageDraw.Draw(mask).polygon([((r[i] - minx) * s, (r[i + 1] - miny) * s) for i in range(0, len(r), 2)], fill=1)
            im = Image.composite(Image.eval(im, lambda v: 255 - v), im, mask)
        rgb = Image.merge('RGB', [im.point(lambda v: 236 if v == 0 else 150), im.point(lambda v: 238 if v == 0 else 200), im.point(lambda v: 230 if v == 0 else 230)])
        d = ImageDraw.Draw(rgb)
        pw = 1400 * s; ph = 875 * s; cx = -minx * s; cy = -miny * s
        d.rectangle([cx - pw / 2, cy - ph / 2, cx + pw / 2, cy + ph / 2], outline=(200, 40, 40))
        d.rectangle([cx - pw * .225, cy - ph * .225, cx + pw * .225, cy + ph * .225], outline=(40, 140, 40))
        d.text((6, 6), m['id'], fill=(0, 0, 0)); tiles.append(rgb)
    cols = 2; th = max(t.size[1] for t in tiles); rows = (len(tiles) + 1) // 2
    sheet = Image.new('RGB', (cols * 566, rows * (th + 6)), (255, 255, 255))
    for i, t in enumerate(tiles): sheet.paste(t, ((i % cols) * 566, (i // cols) * (th + 6)))
    sheet.save(PREVIEW)
