// Tile pyramids, described by meta.json:
//   { w, h, tile, maxZoom, ext }                       the image at its deepest level
//   path:   '{z}/{x}_{y}.{ext}' (default) or e.g. '{z}/{z},{y},{x}.jpg'
//   origin: [ox, oy]  where the image starts on a global tile grid, in deepest-level px (default 0,0)
//   ranges: { z: [[x0, y0], [x1, y1]] }  tiles that exist per level (default: all that touch the image)
//   world:  { pxPerM, x0, y0 }  deepest-level px = ((x - x0) * pxPerM, (y0 - y) * pxPerM) on the
//           global grid, for game coordinates in metres (x east, y north)
//   fit:    [x0, y0, x1, y1]  image px where the reference frame's corners fall (optional)
export function tileInfo(meta) {
  const o = meta.origin || [0, 0], T = meta.tile, M = meta.maxZoom;
  const span = z => T * 2 ** (M - z);
  return {
    span,
    range(z) {
      const r = meta.ranges && meta.ranges[z];
      if (r) return [r[0][0], r[0][1], r[1][0], r[1][1]];
      const s = span(z);
      return [Math.floor(o[0] / s), Math.floor(o[1] / s), Math.ceil((o[0] + meta.w) / s) - 1, Math.ceil((o[1] + meta.h) / s) - 1];
    },
    // image px (deepest level, from the image's own corner) where a tile starts
    x0: (z, x) => x * span(z) - o[0],
    y0: (z, y) => y * span(z) - o[1],
    path: (z, x, y) => (meta.path || '{z}/{x}_{y}.{ext}')
      .replace(/\{z\}/g, z).replace(/\{x\}/g, x).replace(/\{y\}/g, y).replace(/\{ext\}/g, meta.ext || 'jpg')
  };
}

// Reference frame <-> game world (metres). `uv` is the affine map from the frame's [u, v]
// to world [x, y]: x = a*u + b*v + c, y = d*u + e*v + f.
export function worldFrame(uv) {
  const [a, b, c, d, e, f] = uv, det = a * e - b * d;
  return {
    toWorld: (u, v) => [a * u + b * v + c, d * u + e * v + f],
    toUV: (x, y) => [(e * (x - c) - b * (y - f)) / det, (a * (y - f) - d * (x - c)) / det]
  };
}

// Where the reference frame's corners fall in a tile set that knows its world coordinates.
export function fitFromWorld(meta, frame) {
  const W = meta.world; if (!W || !frame) return null;
  const o = meta.origin || [0, 0];
  const px = (x, y) => [(x - W.x0) * W.pxPerM - o[0], (W.y0 - y) * W.pxPerM - o[1]];
  const [x0, y0] = px(...frame.toWorld(0, 0)), [x1, y1] = px(...frame.toWorld(1, 1));
  return [x0, y0, x1, y1];
}
