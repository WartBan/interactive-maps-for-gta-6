// Road / land / water grid read from whatever base map is loaded, so a new base
// (the in-game map) only needs its own colour rules in config.js.
// Cell types: 0 water, 1 open land, 2 built-up area, 3 road or bridge.
export const CELL = 5;   // reference px per grid cell
const K = 3;             // image pixels sampled per cell edge (thin roads survive)

// Default colour rules fit Rockstar's Leonida poster.
export const POSTER_PALETTE = {
  road: { min: 222, spread: 25 },               // near-white lines
  water: { rMax: 100, gMin: 115, bMin: 140, bg: -12, gr: 0, share: .6 },
  urban: { spread: 30, min: 110, share: .4 }     // grey blocks
};
// The in-game map (GTADB "day" tiles): pale grey roads, teal water, blue-grey blocks.
export const GAME_PALETTE = {
  road: { min: 194, spread: 25 },
  water: { rMax: 135, gMin: 125, bMin: 150, bg: -40, gr: 30, share: .6 },
  urban: { spread: 40, min: 140, share: .4 }
};

// Draw the base map into one canvas aligned with the reference frame.
async function compose(base, refW, refH, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  // whatever a missing tile leaves blank counts as water: a gap is never a road
  x.fillStyle = 'rgb(41,163,187)'; x.fillRect(0, 0, w, h);
  const R = base.rect;
  const dx = R.x0 / refW * w, dy = R.y0 / refH * h, dw = (R.x1 - R.x0) / refW * w, dh = (R.y1 - R.y0) / refH * h;
  if (base.kind === 'image') { x.drawImage(base.img, dx, dy, dw, dh); return x; }
  const m = base.meta, ti = base.ti, z = Math.min(3, m.maxZoom), sc = 2 ** (m.maxZoom - z);
  const kx = dw / m.w, ky = dh / m.h; // canvas px per deepest-level image px
  const [x0, y0, x1, y1] = ti.range(z), span = ti.span(z);
  const jobs = [];
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const px = dx + ti.x0(z, tx) * kx, py = dy + ti.y0(z, ty) * ky;
    if (px + span * kx < 0 || py + span * ky < 0 || px > w || py > h) continue; // outside the frame
    jobs.push(new Promise(res => {
      const im = new Image(); im.crossOrigin = 'anonymous';
      const path = base.dir + ti.path(z, tx, ty);
      let tries = 0;
      const load = () => { if (base.urlFor) base.urlFor(path).then(u => { im.src = u; }).catch(fail); else im.src = tries ? path + '?retry=' + tries : path; };
      const fail = () => { if (tries < 2) { tries++; setTimeout(load, 700 * tries); } else res(); };
      im.onload = () => { x.drawImage(im, px, py, im.naturalWidth * sc * kx, im.naturalHeight * sc * ky); res(); };
      im.onerror = fail;
      load();
    }));
  }
  await Promise.all(jobs);
  return x;
}

export async function buildGrid(base, refW, refH, palette = POSTER_PALETTE) {
  if (!base) return null;
  const GW = Math.ceil(refW / CELL), GH = Math.ceil(refH / CELL);
  let d;
  try { d = (await compose(base, refW, refH, GW * K, GH * K)).getImageData(0, 0, GW * K, GH * K).data; }
  catch (e) { return null; } // a cross-origin image cannot be read
  const P = palette, types = new Uint8Array(GW * GH), rowW = GW * K;
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
    let road = 0, water = 0, urban = 0;
    for (let yy = 0; yy < K; yy++) for (let xx = 0; xx < K; xx++) {
      const i = ((gy * K + yy) * rowW + gx * K + xx) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (r >= P.road.min && g >= P.road.min && b >= P.road.min && mx - mn <= P.road.spread) road++;
      else if (r < P.water.rMax && g > P.water.gMin && b > P.water.bMin && b >= g + P.water.bg && g - r >= (P.water.gr || 0)) water++;
      else if (mx - mn <= P.urban.spread && r >= P.urban.min) urban++;
    }
    types[gy * GW + gx] = road ? 3 : water >= K * K * P.water.share ? 0 : urban >= K * K * P.urban.share ? 2 : 1;
  }
  return { GW, GH, cell: CELL, types };
}

// Talks to the routing worker; one request at a time, latest wins.
export class Router {
  constructor() { this.w = null; this.seq = 0; this.wait = new Map(); this.ready = false; }
  init(grid, metersPerRef) {
    if (!grid) { this.ready = false; return; }
    if (!this.w) {
      this.w = new Worker(new URL('./roadworker.js', import.meta.url), { type: 'module' });
      this.w.onmessage = e => { const p = this.wait.get(e.data.id); if (!p) return; if (e.data.progress != null) { p.onProgress && p.onProgress(e.data.progress); return; } this.wait.delete(e.data.id); p.res(e.data); };
      this.w.onerror = () => { for (const p of this.wait.values()) p.rej(new Error('worker')); this.wait.clear(); this.ready = false; };
    }
    const types = grid.types.slice();
    this.w.postMessage({ type: 'grid', GW: grid.GW, GH: grid.GH, cell: grid.cell, metersPerRef, types }, [types.buffer]);
    this.ready = true;
  }
  plan(points, start, mode, onProgress, fixed) {
    if (!this.ready) return Promise.reject(new Error('no grid'));
    const id = ++this.seq;
    for (const [k, p] of this.wait) { p.rej(new Error('superseded')); this.wait.delete(k); }
    return new Promise((res, rej) => { this.wait.set(id, { res, rej, onProgress }); this.w.postMessage({ type: 'plan', id, points, start, mode, fixed: !!fixed }); });
  }
}
