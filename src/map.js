// Canvas map engine: base image or tiles, clustered markers, route, picking.
// Draws only what is on screen; heavy work (clustering, indexing) is cached per filter.
import { ClusterIndex, SpatialGrid } from './cluster.js';
import { sprite } from './icons.js';
import { tileInfo, fitFromWorld } from './tiles.js';

const MARK = 26;          // marker size, css px
const S_MAX = 24;         // max zoom (screen px per world unit); the base map may cap it lower
const S_RAW = 3.2;        // from this zoom on, no clustering
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class MapView {
  constructor(canvas, ref) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.W = ref.w; this.H = ref.h;
    this.cam = { x: ref.w / 2, y: ref.h / 2, s: .2 };
    this.base = null; this.tiles = new Map(); this.tileTick = 0;
    this.n = 0; this.xs = new Float32Array(0); this.ys = new Float32Array(0); this.layer = new Uint8Array(0);
    this.subset = new Uint32Array(0); this.state = new Uint8Array(0); this.styles = [];
    this.cluster = new ClusterIndex(46); this.grid = null;
    this.route = null; this.selected = -1; this.hover = -1; this.labels = [];
    this.hits = { x: new Float32Array(4096), y: new Float32Array(4096), r: new Float32Array(4096), k: new Uint8Array(4096), id: new Int32Array(4096), n: 0 };
    this.frameMs = new Float32Array(240); this.frameI = 0; this.frames = 0;
    this.onPick = null; this.onView = null; this.onHover = null; this.onClusterPick = null;
    this.ptrs = new Map(); this.anim = null; this.needs = true;
    this.css = { w: 1, h: 1 }; this.dpr = 1;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.bind();
    this.resize();
    const loop = () => { if (this.needs || this.anim || (this.selected >= 0 && !reduceMotion)) this.draw(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ---------- data ----------
  setPoints(xs, ys, layer) { this.xs = xs; this.ys = ys; this.layer = layer; this.n = xs.length; this.state = new Uint8Array(this.n); }
  setStyles(styles) { this.styles = styles; this.needs = true; }
  setSubset(subset) {
    this.subset = subset;
    this.cluster.setData(this.xs, this.ys, this.layer, subset);
    this.grid = new SpatialGrid(this.xs, this.ys, subset, this.W, this.H, 64);
    this.needs = true;
  }
  setState(i, v) { if (this.state[i] !== v) { this.state[i] = v; this.needs = true; } }
  setRoute(r) { this.route = r; this.needs = true; }
  // Place names drawn by us in the chosen language. Each covers the label printed
  // on the poster (box pw x ph in world units) so other languages stay readable.
  setLabels(list) { this.labels = list || []; this.needs = true; }
  select(i) { this.selected = i; this.needs = true; }

  // ---------- base map ----------
  async setBaseImage(url, fit) {
    const img = new Image(); img.decoding = 'async';
    img.src = url;
    await img.decode();
    this.base = { kind: 'image', img, rect: this.rectFor(img.naturalWidth, img.naturalHeight, fit) };
    this.clampCam(); this.needs = true;
  }
  // io (optional): { readText(path), urlFor(path) } to read tiles from disk or a picked folder.
  // frame (optional): reference frame <-> world, to line up tiles that know their game coordinates.
  async setBaseTiles(metaUrl, io, frame) {
    const readText = io && io.readText ? io.readText : u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.text(); });
    const meta = JSON.parse(await readText(metaUrl));
    const dir = metaUrl.replace(/meta\.json$/, '');
    for (const t of this.tiles.values()) if (t.img.src.startsWith('blob:')) URL.revokeObjectURL(t.img.src);
    this.tiles.clear();
    const ti = tileInfo(meta);
    this.base = { kind: 'tiles', meta, ti, dir, rect: this.rectFor(meta.w, meta.h, fitFromWorld(meta, frame) || meta.fit), urlFor: io && io.urlFor };
    // keep the coarsest level always loaded as an underlay
    const [x0, y0, x1, y1] = ti.range(0);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.tile(0, x, y);
    this.needs = true;
  }
  rectFor(iw, ih, fit) {
    const [fx0, fy0, fx1, fy1] = fit || [0, 0, iw, ih];
    const kx = this.W / (fx1 - fx0), ky = this.H / (fy1 - fy0);
    return { x0: -fx0 * kx, y0: -fy0 * ky, x1: (iw - fx0) * kx, y1: (ih - fy0) * ky, kx, ky, iw, ih };
  }
  tile(z, x, y, peek) {
    const key = z + '/' + x + '/' + y;
    let t = this.tiles.get(key);
    if (!t && peek) return null;
    if (!t) {
      t = { img: new Image(), ok: false, last: 0, tries: 0 };
      const base = this.base, path = base.dir + base.ti.path(z, x, y);
      const load = () => {
        if (base.urlFor) base.urlFor(path).then(u => { t.img.src = u; }).catch(() => t.img.onerror());
        else t.img.src = t.tries ? path + (path.includes('?') ? '&' : '?') + 'retry=' + t.tries : path;
      };
      t.img.onload = () => { t.ok = true; this.needs = true; };
      // a busy server or a dropped connection: try again twice, a little later each time
      t.img.onerror = () => { if (t.tries < 2 && this.base === base) { t.tries++; setTimeout(load, 700 * t.tries); } };
      load();
      this.tiles.set(key, t);
      if (this.tiles.size > 400) this.evict();
    }
    t.last = this.tileTick;
    return t;
  }
  evict() {
    const arr = [...this.tiles.entries()].filter(([k]) => !k.startsWith('0/')).sort((a, b) => a[1].last - b[1].last);
    for (let i = 0; i < arr.length - 300; i++) {
      const src = arr[i][1].img.src; if (src.startsWith('blob:')) URL.revokeObjectURL(src);
      this.tiles.delete(arr[i][0]);
    }
  }

  // ---------- camera ----------
  fitScale() { return Math.min(this.css.w / this.W, this.css.h / this.H) * .96; }
  // Never magnify the map image past 2x its real pixels: beyond that it only gets blurrier.
  maxS() { return this.base ? Math.min(S_MAX, 2 / this.base.rect.kx) : S_MAX; }
  rawS() { return Math.min(S_RAW, this.maxS() * .8); }
  fitAll() { this.cam = { x: this.W / 2, y: this.H / 2, s: this.fitScale() }; this.changed(); }
  toScreen(x, y) { const c = this.cam; return [(x - c.x) * c.s + this.css.w / 2, (y - c.y) * c.s + this.css.h / 2]; }
  toWorld(sx, sy) { const c = this.cam; return [(sx - this.css.w / 2) / c.s + c.x, (sy - this.css.h / 2) / c.s + c.y]; }
  clampCam() {
    const c = this.cam, fs = this.fitScale();
    c.s = Math.min(this.maxS(), Math.max(fs * .7, c.s));
    const mx = this.css.w / 2 / c.s, my = this.css.h / 2 / c.s;
    c.x = Math.min(this.W + mx * .5, Math.max(-mx * .5, c.x));
    c.y = Math.min(this.H + my * .5, Math.max(-my * .5, c.y));
  }
  zoomAt(sx, sy, f) {
    const [wx, wy] = this.toWorld(sx, sy);
    this.cam.s *= f; this.clampCam();
    const [nx, ny] = this.toWorld(sx, sy);
    this.cam.x += wx - nx; this.cam.y += wy - ny; this.clampCam(); this.changed();
  }
  flyTo(x, y, s, ms = 420) {
    const from = { ...this.cam }, to = { x, y, s: Math.min(this.maxS(), s ?? Math.max(this.cam.s, 2)) };
    if (reduceMotion) { this.cam = to; this.clampCam(); this.changed(); return; }
    const t0 = performance.now();
    this.anim = (now) => {
      const t = Math.min(1, (now - t0) / ms), e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const ls = Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e;
      this.cam = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, s: Math.exp(ls) };
      if (t >= 1) { this.anim = null; this.clampCam(); this.changed(); }
    };
  }
  changed() { this.needs = true; if (this.onView) { clearTimeout(this.vt); this.vt = setTimeout(() => this.onView(this.cam), 250); } }

  // ---------- input ----------
  bind() {
    const cv = this.cv;
    cv.addEventListener('wheel', e => { e.preventDefault(); this.anim = null; const r = cv.getBoundingClientRect(); this.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016))); }, { passive: false });
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); this.anim = null;
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() });
    });
    cv.addEventListener('pointermove', e => {
      const p = this.ptrs.get(e.pointerId);
      const r = cv.getBoundingClientRect();
      if (!p) { if (e.pointerType === 'mouse') this.hoverAt(e.clientX - r.left, e.clientY - r.top); return; }
      if (this.ptrs.size === 1) {
        this.cam.x -= (e.clientX - p.x) / this.cam.s; this.cam.y -= (e.clientY - p.y) / this.cam.s;
        this.clampCam(); this.changed();
      } else if (this.ptrs.size === 2) {
        const [a, b] = [...this.ptrs.values()];
        const d0 = Math.hypot(a.x - b.x, a.y - b.y);
        p.x = e.clientX; p.y = e.clientY;
        const d1 = Math.hypot(a.x - b.x, a.y - b.y);
        if (d0 > 0) this.zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, d1 / d0);
        return;
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    const up = e => {
      const p = this.ptrs.get(e.pointerId); this.ptrs.delete(e.pointerId);
      if (p && this.ptrs.size === 0 && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 6 && performance.now() - p.t < 600) {
        const r = cv.getBoundingClientRect(); this.click(e.clientX - r.left, e.clientY - r.top);
      }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => this.ptrs.delete(e.pointerId));
    cv.addEventListener('dblclick', e => { const r = cv.getBoundingClientRect(); this.zoomAt(e.clientX - r.left, e.clientY - r.top, 2); });
    cv.addEventListener('keydown', e => {
      const k = e.key, step = 80 / this.cam.s;
      if (k === '+' || k === '=') this.zoomAt(this.css.w / 2, this.css.h / 2, 1.5);
      else if (k === '-') this.zoomAt(this.css.w / 2, this.css.h / 2, 1 / 1.5);
      else if (k === 'ArrowLeft') this.cam.x -= step; else if (k === 'ArrowRight') this.cam.x += step;
      else if (k === 'ArrowUp') this.cam.y -= step; else if (k === 'ArrowDown') this.cam.y += step;
      else return;
      e.preventDefault(); this.clampCam(); this.changed();
    });
  }
  pick(sx, sy) {
    const h = this.hits; let best = -1, bd = 1e9;
    for (let i = 0; i < h.n; i++) {
      const d = Math.hypot(h.x[i] - sx, h.y[i] - sy);
      if (d <= h.r[i] + 4 && d < bd) { bd = d; best = i; }
    }
    return best;
  }
  click(sx, sy) {
    const i = this.pick(sx, sy);
    if (i < 0) { this.onPick && this.onPick(-1, sx, sy); return; }
    if (this.hits.k[i] === 1) {
      const [wx, wy] = this.toWorld(this.hits.x[i], this.hits.y[i]);
      this.flyTo(wx, wy, this.cam.s * 2.2);
      this.onClusterPick && this.onClusterPick();
    } else this.onPick && this.onPick(this.hits.id[i], sx, sy);
  }
  hoverAt(sx, sy) {
    const i = this.pick(sx, sy);
    const id = i >= 0 && this.hits.k[i] === 0 ? this.hits.id[i] : -1;
    this.cv.style.cursor = i >= 0 ? 'pointer' : 'grab';
    if (id !== this.hover) { this.hover = id; this.onHover && this.onHover(id, sx, sy); }
  }

  // ---------- drawing ----------
  resize() {
    const r = this.cv.getBoundingClientRect();
    const first = this.css.w <= 1;
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.css = { w: Math.max(1, r.width), h: Math.max(1, r.height) };
    this.cv.width = Math.round(this.css.w * this.dpr); this.cv.height = Math.round(this.css.h * this.dpr);
    if (first) this.fitAll(); else this.clampCam();
    this.needs = true;
  }
  addHit(x, y, r, k, id) {
    const h = this.hits;
    if (h.n >= h.x.length) for (const key of ['x', 'y', 'r', 'k', 'id']) { const a = new h[key].constructor(h.x.length * 2); a.set(h[key]); h[key] = a; }
    h.x[h.n] = x; h.y[h.n] = y; h.r[h.n] = r; h.k[h.n] = k; h.id[h.n] = id; h.n++;
  }
  draw() {
    const t0 = performance.now();
    if (this.anim) this.anim(t0);
    this.needs = false;
    const { ctx, dpr, css, cam } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b1d2e'; ctx.fillRect(0, 0, css.w, css.h);
    const [vx0, vy0] = this.toWorld(0, 0), [vx1, vy1] = this.toWorld(css.w, css.h);
    this.drawBase(vx0, vy0, vx1, vy1);
    this.hits.n = 0;
    this.drawLabels(vx0, vy0, vx1, vy1);
    this.drawRoute();
    this.drawMarkers(vx0, vy0, vx1, vy1, t0);
    const ms = performance.now() - t0;
    this.frameMs[this.frameI++ % this.frameMs.length] = ms; this.frames++;
  }
  drawBase(vx0, vy0, vx1, vy1) {
    const { ctx, base, cam } = this;
    if (!base) {
      ctx.save(); ctx.strokeStyle = 'rgba(80,220,230,.08)'; ctx.lineWidth = 1;
      const [ax, ay] = this.toScreen(0, 0), [bx, by] = this.toScreen(this.W, this.H);
      for (let i = 0; i <= 10; i++) {
        const x = ax + (bx - ax) * i / 10, y = ay + (by - ay) * i / 10;
        ctx.beginPath(); ctx.moveTo(x, ay); ctx.lineTo(x, by); ctx.moveTo(ax, y); ctx.lineTo(bx, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,90,170,.35)'; ctx.strokeRect(ax, ay, bx - ax, by - ay); ctx.restore();
      return;
    }
    const R = base.rect;
    ctx.imageSmoothingQuality = 'high';
    if (base.kind === 'image') {
      const x0 = Math.max(vx0, R.x0), y0 = Math.max(vy0, R.y0), x1 = Math.min(vx1, R.x1), y1 = Math.min(vy1, R.y1);
      if (x1 <= x0 || y1 <= y0) return;
      const sx = (x0 - R.x0) / R.kx, sy = (y0 - R.y0) / R.ky, sw = (x1 - x0) / R.kx, sh = (y1 - y0) / R.ky;
      const [dx, dy] = this.toScreen(x0, y0);
      ctx.drawImage(base.img, sx, sy, sw, sh, dx, dy, (x1 - x0) * cam.s, (y1 - y0) * cam.s);
      return;
    }
    // tiles: the coarsest level underneath, a level two steps up while the wanted one loads
    const m = base.meta, ti = base.ti, o = m.origin || [0, 0]; this.tileTick++;
    const imgPerScreen = 1 / (cam.s * R.kx);
    const zWant = Math.max(0, Math.min(m.maxZoom, m.maxZoom - Math.floor(Math.log2(Math.max(1e-6, imgPerScreen)) + .3)));
    const levels = zWant > 2 ? [0, zWant - 2, zWant] : zWant > 0 ? [0, zWant] : [0];
    for (const z of levels) {
      const span = ti.span(z), [rx0, ry0, rx1, ry1] = ti.range(z), peek = z !== 0 && z !== zWant;
      const ix0 = Math.max(rx0, Math.floor(((vx0 - R.x0) / R.kx + o[0]) / span)), iy0 = Math.max(ry0, Math.floor(((vy0 - R.y0) / R.ky + o[1]) / span));
      const ix1 = Math.min(rx1, Math.floor(((vx1 - R.x0) / R.kx + o[0]) / span));
      const iy1 = Math.min(ry1, Math.floor(((vy1 - R.y0) / R.ky + o[1]) / span));
      for (let ty = iy0; ty <= iy1; ty++) for (let tx = ix0; tx <= ix1; tx++) {
        const t = this.tile(z, tx, ty, peek);
        if (!t || !t.ok) continue;
        const wx = R.x0 + ti.x0(z, tx) * R.kx, wy = R.y0 + ti.y0(z, ty) * R.ky;
        const [dx, dy] = this.toScreen(wx, wy);
        const tw = t.img.naturalWidth * 2 ** (m.maxZoom - z) * R.kx * cam.s, th = t.img.naturalHeight * 2 ** (m.maxZoom - z) * R.ky * cam.s;
        ctx.drawImage(t.img, dx, dy, tw + .5, th + .5);
      }
    }
  }
  drawLabels(vx0, vy0, vx1, vy1) {
    const { ctx, cam } = this, s = cam.s, L = this.labels;
    if (!L.length) return;
    const SPEC = {
      xl: { min: 0, max: 1.1, font: '800 FPXpx Unbounded,Onest,system-ui,sans-serif', size: Math.min(26, Math.max(12, 64 * s * .55)), up: true },
      l: { min: .28, max: 99, font: '800 FPXpx Onest,system-ui,sans-serif', size: Math.min(20, Math.max(11, 42 * s * .6)), up: false },
      s: { min: .55, max: 99, font: '700 FPXpx Onest,system-ui,sans-serif', size: Math.min(15, Math.max(10, 24 * s * .75)), up: false }
    };
    const taken = [];
    // the poster prints its own names, which our labels cover; the in-game map has none to cover
    const cover = !(this.base && this.base.meta && this.base.meta.world);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const lb of L) {
      const sp = SPEC[lb.ls] || SPEC.s;
      if (s < sp.min || s > sp.max) continue;
      if (lb.x < vx0 - 300 || lb.x > vx1 + 300 || lb.y < vy0 - 100 || lb.y > vy1 + 100) continue;
      const [sx, sy] = this.toScreen(lb.x, lb.y);
      ctx.font = sp.font.replace('FPX', sp.size.toFixed(1));
      const text = sp.up ? lb.text.toUpperCase() : lb.text;
      const tw = ctx.measureText(text).width;
      const big = cover && lb.cover;
      const w = Math.max(tw + 14, big ? lb.pw * s : 0), h = Math.max(sp.size + 8, big ? lb.ph * s : 0);
      const box = [sx - w / 2, sy - h / 2, sx + w / 2, sy + h / 2];
      if (taken.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      taken.push(box);
      if (big) {
        ctx.fillStyle = 'rgba(20,10,38,.8)';
        ctx.beginPath(); ctx.roundRect(box[0], box[1], w, h, Math.min(10, h / 2)); ctx.fill();
      }
      ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,10,38,.9)';
      ctx.strokeText(text, sx, sy + .5);
      ctx.fillStyle = lb.ls === 'xl' ? '#ffd166' : '#ffffff';
      ctx.fillText(text, sx, sy + .5);
    }
    ctx.restore();
  }
  drawRoute() {
    const r = this.route; if (!r || r.pts.length < 1) return;
    const { ctx } = this;
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    // legs along roads are solid; legs a car cannot drive (boat, or no road grid) are dashed
    const legs = r.legs && r.legs.length ? r.legs : [{ pts: r.pts, ok: false }];
    for (const solid of [true, false]) {
      ctx.beginPath();
      for (const leg of legs) if (!!leg.ok === solid) leg.pts.forEach(([x, y], k) => { const [sx, sy] = this.toScreen(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
      ctx.setLineDash([]); ctx.strokeStyle = 'rgba(12,6,28,.75)'; ctx.lineWidth = 7; ctx.stroke();
      ctx.strokeStyle = solid ? '#ff4fa3' : '#2ee6d6'; ctx.lineWidth = 3.5;
      if (!solid) ctx.setLineDash([9, 8]);
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (r.start) {
      const [sx, sy] = this.toScreen(r.start[0], r.start[1]);
      ctx.fillStyle = '#2ee6d6'; ctx.strokeStyle = '#0c061c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(sx, sy, 8, 0, 7); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  drawRouteNumbers() {
    const r = this.route; if (!r) return;
    const { ctx } = this;
    ctx.save(); ctx.font = '700 11px Onest,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    r.pts.forEach(([x, y], k) => {
      if (r.start && k === 0) return;
      const n = r.start ? k : k + 1;
      const [sx, sy] = this.toScreen(x, y);
      const bx = sx + 13, by = sy - 13;
      ctx.fillStyle = r.done && r.done[k] ? '#2fe39b' : '#ffb347';
      ctx.beginPath(); ctx.arc(bx, by, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#0c061c'; ctx.fillText(String(n), bx, by + .5);
    });
    ctx.restore();
  }
  drawMarkers(vx0, vy0, vx1, vy1, now) {
    const { ctx, cam, dpr } = this;
    if (!this.subset.length || !this.styles.length) return;
    const pad = 30 / cam.s;
    const X0 = vx0 - pad, Y0 = vy0 - pad, X1 = vx1 + pad, Y1 = vy1 + pad;
    const half = MARK / 2;
    const drawPoint = i => {
      const x = this.xs[i], y = this.ys[i];
      if (x < X0 || x > X1 || y < Y0 || y > Y1) return;
      const [sx, sy] = this.toScreen(x, y);
      const st = this.styles[this.layer[i]];
      const spr = sprite(st.color, st.glyph, this.state[i], MARK, dpr);
      ctx.drawImage(spr, sx - spr.width / dpr / 2, sy - spr.height / dpr / 2, spr.width / dpr, spr.height / dpr);
      this.addHit(sx, sy, half, 0, i);
    };
    if (cam.s >= this.rawS()) {
      this.grid.query(X0, Y0, X1, Y1, drawPoint);
    } else {
      const s0 = this.fitScale();
      const L = Math.max(0, Math.round(2 * Math.log2(cam.s / s0)));
      const lv = this.cluster.level(L, s0 * 2 ** (L / 2));
      ctx.font = '800 12px Onest,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let c = 0; c < lv.m; c++) {
        const x = lv.cx[c], y = lv.cy[c];
        if (x < X0 || x > X1 || y < Y0 || y > Y1) continue;
        if (lv.cnt[c] === 1) { drawPoint(lv.rep[c]); continue; }
        const [sx, sy] = this.toScreen(x, y);
        const r = Math.min(26, 13 + Math.log2(lv.cnt[c]) * 2.6);
        const col = lv.mixed[c] ? '#ff4fa3' : this.styles[this.layer[lv.rep[c]]].color;
        ctx.fillStyle = 'rgba(12,6,28,.88)'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(sx, sy, r - 2, 0, 7); ctx.stroke();
        if (lv.mixed[c]) { ctx.strokeStyle = '#2ee6d6'; ctx.beginPath(); ctx.arc(sx, sy, r - 2, -.6, 1.2); ctx.stroke(); }
        ctx.fillStyle = '#fff'; ctx.fillText(lv.cnt[c] > 999 ? (lv.cnt[c] / 1000).toFixed(1) + 'k' : String(lv.cnt[c]), sx, sy + .5);
        this.addHit(sx, sy, r, 1, c);
      }
    }
    if (this.route) this.drawRouteNumbers();
    if (this.selected >= 0 && this.selected < this.n) {
      const [sx, sy] = this.toScreen(this.xs[this.selected], this.ys[this.selected]);
      const pulse = reduceMotion ? 0 : (Math.sin(now / 260) + 1) * 3;
      ctx.lineWidth = 3; ctx.strokeStyle = '#2ee6d6';
      ctx.beginPath(); ctx.arc(sx, sy, half + 5 + pulse, 0, 7); ctx.stroke();
    }
  }
  stats() {
    const n = Math.min(this.frames, this.frameMs.length);
    const a = Array.from(this.frameMs.slice(0, n)).sort((p, q) => p - q);
    return { frames: this.frames, p50: a[Math.floor(n * .5)] || 0, p95: a[Math.floor(n * .95)] || 0, max: a[n - 1] || 0 };
  }
}
