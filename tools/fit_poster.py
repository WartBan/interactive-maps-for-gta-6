"""Fit the poster reference frame to game coordinates (config.js map.world.uv).

Matches the land/water mask of Rockstar's Leonida poster to the in-game map and fits an
affine map [u, v] -> world [x, y] in metres, coarse to fine. Inputs (both made from tiles
you already have, nothing is downloaded):
  game.jpg    the GTADB "day" level-3 tiles stitched from tile (4,4): 4 m per pixel,
              pixel (c, r) -> world x = 4c - 12288, y = 12288 - 4r
  poster.jpg  the poster at a quarter of the printable size (5775 x 7900 / 4), frame fit
              [0, 6, 5775, 7891] as in map-local/tiles/meta.json
Usage: python -I tools/fit_poster.py game.jpg poster.jpg   (needs numpy, scipy, Pillow)
"""
import sys
import json, numpy as np
from PIL import Image
from scipy import ndimage, optimize
def water(a):
    a = a.astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (b - r > 60) & (g - r > 40)
def clean(land, it):
    land = ndimage.binary_opening(land, iterations=it)
    lab, n = ndimage.label(land); sizes = ndimage.sum(land, lab, range(1, n + 1))
    return np.isin(lab, 1 + np.where(sizes >= 20)[0]), lab, sizes
GM = 16.0
g = Image.open(sys.argv[1]).convert('RGB'); g = g.resize((g.width // 4, g.height // 4), Image.BILINEAR)
gl, glab, gs = clean(~water(np.asarray(g)), 1)
p = Image.open(sys.argv[2]).convert('RGB'); s = 2; p = p.resize((p.width // s, p.height // s), Image.BILINEAR)
pl = ~water(np.asarray(p))
def blank(u0, v0, u1, v1):
    pl[max(0, int((v0 * 7885 + 6) / 4 / s)):int((v1 * 7885 + 6) / 4 / s), int(u0 * 5775 / 4 / s):int(u1 * 5775 / 4 / s)] = False
blank(0, 0, 0.25, 0.2); blank(0.68, 0.78, 1, 1); blank(0, 0, 1, 0.03); blank(0, 0.97, 1, 1); blank(0, 0, .045, 1); blank(.955, 0, 1, 1)
pl, plab, ps = clean(pl, 2)
def bbox(lab, sizes):
    k = 1 + np.argmax(sizes); ys, xs = np.nonzero(lab == k); return xs.min(), xs.max(), ys.min(), ys.max()
px0, px1, py0, py1 = bbox(plab, ps); gx0, gx1, gy0, gy1 = bbox(glab, gs)
pu = lambda x: x * s * 4 / 5775.0; pv = lambda y: (y * s * 4 - 6) / 7885.0
wx = lambda x: x * GM - 12288; wy = lambda y: 12288 - y * GM
a = (wx(gx1) - wx(gx0)) / (pu(px1) - pu(px0)); e = (wy(gy1) - wy(gy0)) / (pv(py1) - pv(py0))
P0 = np.array([a, 0, wx(gx0) - a * pu(px0), 0, e, wy(gy0) - e * pv(py0)])
print('init', P0)
ys, xs = np.mgrid[0:pl.shape[0]:1, 0:pl.shape[1]:1]
U, V, L = pu(xs).ravel(), pv(ys).ravel(), pl.ravel().astype(float)
inside = (U > .045) & (U < .955) & (V > .03) & (V < .97)
U, V, L = U[inside], V[inside], L[inside]
def apply(P, u, v):
    a, b, c, d, e, f = P; return a * u + b * v + c, d * u + e * v + f
def make_cost(sig):
    G = ndimage.gaussian_filter(gl.astype(float), sig)
    Pb = L  # poster land 0/1
    def cost(P):
        x, y = apply(P, U, V); gx = (x + 12288) / GM; gy = (12288 - y) / GM
        v = ndimage.map_coordinates(G, [gy, gx], order=1, mode='constant', cval=0.0)
        return np.mean((v - Pb) ** 2)
    return cost
best = P0
scale = np.array([300, 300, 150, 300, 300, 150])
for sig in (12, 6, 3, 1.5, .8):
    c = make_cost(sig)
    r = optimize.minimize(lambda q: c(best + q * scale), np.zeros(6), method='Powell', options={'xtol': 1e-3, 'ftol': 1e-7, 'maxiter': 40000})
    best = best + r.x * scale; print('sigma', sig, r.fun, best.round(1)); scale = scale * .6
print('world.uv =', [round(float(v), 1) for v in best])
