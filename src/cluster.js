// Spatial index + per-zoom-level grid clustering for many points.
// Points live in "world" units (reference map pixels). Everything is typed arrays,
// rebuilt only when the visible subset changes (filters), never per frame.

export class SpatialGrid {
  constructor(xs, ys, subset, w, h, cells = 64) {
    this.cw = w / cells; this.ch = h / cells; this.n = cells;
    const counts = new Uint32Array(cells * cells + 1);
    const cellOf = new Uint32Array(subset.length);
    for (let k = 0; k < subset.length; k++) {
      const i = subset[k];
      const gx = Math.min(cells - 1, Math.max(0, (xs[i] / this.cw) | 0));
      const gy = Math.min(cells - 1, Math.max(0, (ys[i] / this.ch) | 0));
      const c = gy * cells + gx; cellOf[k] = c; counts[c + 1]++;
    }
    for (let c = 1; c < counts.length; c++) counts[c] += counts[c - 1];
    this.start = counts.slice(0, -1); this.end = counts.slice(1);
    const fill = this.start.slice();
    this.items = new Uint32Array(subset.length);
    for (let k = 0; k < subset.length; k++) this.items[fill[cellOf[k]]++] = subset[k];
  }
  // Calls fn(pointIndex) for points inside the world rectangle (cell-granular).
  query(x0, y0, x1, y1, fn) {
    const n = this.n;
    const gx0 = Math.max(0, (x0 / this.cw) | 0), gy0 = Math.max(0, (y0 / this.ch) | 0);
    const gx1 = Math.min(n - 1, (x1 / this.cw) | 0), gy1 = Math.min(n - 1, (y1 / this.ch) | 0);
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const c = gy * n + gx;
      for (let k = this.start[c]; k < this.end[c]; k++) fn(this.items[k]);
    }
  }
}

export class ClusterIndex {
  constructor(cellPx = 44) { this.cellPx = cellPx; this.cache = new Map(); }
  setData(xs, ys, layer, subset) {
    this.xs = xs; this.ys = ys; this.layer = layer; this.subset = subset; this.cache.clear();
  }
  // Level L clusters for a given screen scale (px per world unit) at that level.
  level(L, scale) {
    let lv = this.cache.get(L);
    if (lv) return lv;
    const { xs, ys, layer, subset } = this;
    const cell = this.cellPx / scale;
    const map = new Map();
    const n = subset.length;
    const sx = new Float64Array(n), sy = new Float64Array(n);
    const cnt = new Uint32Array(n), rep = new Uint32Array(n), mixed = new Uint8Array(n);
    let m = 0;
    for (let k = 0; k < n; k++) {
      const i = subset[k];
      const key = Math.floor(xs[i] / cell) * 1048576 + Math.floor(ys[i] / cell);
      let c = map.get(key);
      if (c === undefined) { c = m++; map.set(key, c); rep[c] = i; }
      else if (layer[rep[c]] !== layer[i]) mixed[c] = 1;
      sx[c] += xs[i]; sy[c] += ys[i]; cnt[c]++;
    }
    const cx = new Float32Array(m), cy = new Float32Array(m);
    for (let c = 0; c < m; c++) { cx[c] = sx[c] / cnt[c]; cy[c] = sy[c] / cnt[c]; }
    lv = { m, cx, cy, cnt: cnt.slice(0, m), rep: rep.slice(0, m), mixed: mixed.slice(0, m) };
    this.cache.set(L, lv);
    return lv;
  }
}
