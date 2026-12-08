// Routing worker: travel costs on the road/land/water grid, visiting order, and
// the path of every leg along roads. Runs off the main thread.
import { planRoute } from './route.js';

let G = null, dist = null, stamp = null, par = null, tick = 0, comp = null;
const NEAR = 24;     // exact road costs to this many nearest stops; farther ones are estimated
// cost per cell step: water, open land, built-up, road
const COST = { car: [Infinity, 4, 1.7, 1], boat: [1.3, 4, 1.7, 1] };
const BOARD = 30;   // getting on or off a boat, in road-cell units
const UNREACH = 1e9;

self.onmessage = e => {
  const m = e.data;
  if (m.type === 'grid') {
    G = { GW: m.GW, GH: m.GH, cell: m.cell, types: m.types, mpr: m.metersPerRef || 1 };
    const n = m.GW * m.GH; dist = new Float32Array(n); stamp = new Int32Array(n); par = new Int32Array(n); tick = 0; comp = null;
  } else if (m.type === 'plan') {
    try { self.postMessage(plan(m)); } catch (err) { self.postMessage({ id: m.id, error: String(err && err.message || err) }); }
  }
};

// ---- binary heap of (cost, cell) ----
let hk = new Float32Array(1 << 16), hv = new Int32Array(1 << 16), hn = 0;
function push(k, v) {
  if (hn >= hk.length) { const a = new Float32Array(hk.length * 2), b = new Int32Array(hv.length * 2); a.set(hk); b.set(hv); hk = a; hv = b; }
  let i = hn++;
  while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
  hk[i] = k; hv[i] = v;
}
function pop() {
  const v = hv[0], last = --hn, k = hk[last], lv = hv[last];
  let i = 0;
  for (;;) {
    let c = 2 * i + 1; if (c >= hn) break;
    if (c + 1 < hn && hk[c + 1] < hk[c]) c++;
    if (hk[c] >= k) break;
    hk[i] = hk[c]; hv[i] = hv[c]; i = c;
  }
  hk[i] = k; hv[i] = lv;
  return v;
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1], DW = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

// Connected pieces of drivable ground (a car cannot leave its piece).
function components() {
  if (comp) return comp;
  const { GW, GH, types } = G, n = GW * GH; comp = new Int32Array(n).fill(-1);
  const q = new Int32Array(n); let id = 0;
  for (let s0 = 0; s0 < n; s0++) {
    if (types[s0] === 0 || comp[s0] >= 0) continue;
    let h = 0, t = 0; q[t++] = s0; comp[s0] = id;
    while (h < t) {
      const c = q[h++], cx = c % GW, cy = (c / GW) | 0;
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX[k], ny = cy + DY[k]; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const nn = ny * GW + nx; if (types[nn] !== 0 && comp[nn] < 0) { comp[nn] = id; q[t++] = nn; }
      }
    }
    id++;
  }
  return comp;
}
// Dijkstra (or A* when goal >= 0) from src. Stops when `need` targets are settled.
function search(src, mode, targets, goal, need) {
  const { GW, GH, types } = G, C = COST[mode];
  tick++; hn = 0;
  const gx = goal >= 0 ? goal % GW : 0, gy = goal >= 0 ? (goal / GW) | 0 : 0;
  const h = c => (goal >= 0 ? Math.hypot((c % GW) - gx, ((c / GW) | 0) - gy) : 0);
  stamp[src] = tick; dist[src] = 0; par[src] = -1; push(h(src), src);
  let left = targets ? Math.min(targets.size, need || targets.size) : 0;
  while (hn) {
    const c = pop(), dc = dist[c];
    if (stamp[c] !== tick || dc < 0) continue;
    if (c === goal) return dc;
    if (targets && targets.has(c)) { if (--left <= 0 && goal < 0) { dist[c] = dc; break; } }
    const cx = c % GW, cy = (c / GW) | 0, tc = types[c], cc = C[tc];
    for (let k = 0; k < 8; k++) {
      const nx = cx + DX[k], ny = cy + DY[k];
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const n = ny * GW + nx, tn = types[n], cn = C[tn];
      if (!isFinite(cn) || !isFinite(cc)) continue;
      let w = (cc + cn) / 2 * DW[k];
      if ((tc === 0) !== (tn === 0)) w += BOARD;
      const nd = dc + w;
      if (stamp[n] !== tick || nd < dist[n]) { stamp[n] = tick; dist[n] = nd; par[n] = c; push(nd + h(n), n); }
    }
    dist[c] = -dc - 1; // mark settled (negative), keep value recoverable
  }
  return -1;
}
const settledCost = c => (stamp[c] === tick ? (dist[c] < 0 ? -dist[c] - 1 : dist[c]) : Infinity);

// Snap a reference-px point to a cell; for a car, onto the nearest land within 80 cells.
function snap([x, y], mode) {
  const { GW, GH, cell, types } = G;
  const cx = Math.min(GW - 1, Math.max(0, (x / cell) | 0)), cy = Math.min(GH - 1, Math.max(0, (y / cell) | 0));
  const c0 = cy * GW + cx;
  if (mode === 'boat' || types[c0] !== 0) return { c: c0, off: 0, water: types[c0] === 0 };
  for (let r = 1; r <= 80; r++) {
    let best = -1, bd = 1e9;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const n = ny * GW + nx;
      if (types[n] !== 0) { const d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = n; } }
    }
    if (best >= 0) return { c: best, off: bd * cell, water: true };
  }
  return { c: c0, off: 0, water: true, stuck: true };
}

function pathCells(a, b, mode) {
  if (a === b) return [a];
  if (search(a, mode, null, b) < 0) return null;
  const out = []; for (let c = b; c !== -1; c = par[c]) out.push(c);
  return out.reverse();
}
function simplify(pts, eps) { // Ramer-Douglas-Peucker
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [i, j] = st.pop(); let bi = -1, bd = eps;
    const [x1, y1] = pts[i], [x2, y2] = pts[j], L = Math.hypot(x2 - x1, y2 - y1) || 1;
    for (let k = i + 1; k < j; k++) { const d = Math.abs((x2 - x1) * (y1 - pts[k][1]) - (x1 - pts[k][0]) * (y2 - y1)) / L; if (d > bd) { bd = d; bi = k; } }
    if (bi >= 0) { keep[bi] = 1; st.push([i, bi], [bi, j]); }
  }
  return pts.filter((_, k) => keep[k]);
}

function plan({ id, points, start, mode, fixed }) {
  if (!G) throw new Error('no grid');
  mode = mode === 'boat' ? 'boat' : 'car';
  const cell = G.cell, center = c => [(c % G.GW + .5) * cell, (((c / G.GW) | 0) + .5) * cell];
  const all = start ? [start, ...points] : points.slice();
  const snaps = all.map(p => snap(p, mode));
  const N = all.length, D = new Float64Array(N * N);
  const cp = mode === 'car' ? components() : null, part = i => (cp ? cp[snaps[i].c] : 0);
  const cxy = i => [snaps[i].c % G.GW, (snaps[i].c / G.GW) | 0];
  for (let i = 0; i < N; i++) {
    // exact road costs to the nearest stops on the same drivable piece; an estimate beyond
    const same = [];
    for (let j = 0; j < N; j++) if (part(j) === part(i)) same.push(j);
    const [ix, iy] = cxy(i);
    same.sort((a, b) => { const [ax, ay] = cxy(a), [bx, by] = cxy(b); return Math.hypot(ax - ix, ay - iy) - Math.hypot(bx - ix, by - iy); });
    const near = new Set(same.slice(0, NEAR + 1).map(j => snaps[j].c));
    search(snaps[i].c, mode, near, -1, near.size);
    let ratio = 0, rn = 0;
    for (const j of same.slice(0, NEAR + 1)) { const v = settledCost(snaps[j].c), [jx, jy] = cxy(j), e = Math.hypot(jx - ix, jy - iy); if (isFinite(v) && e > 3) { ratio += v / e; rn++; } }
    const k = rn ? Math.max(1.2, ratio / rn) : 2;
    for (let j = 0; j < N; j++) {
      if (part(j) !== part(i)) { D[i * N + j] = UNREACH; continue; }
      const v = settledCost(snaps[j].c), [jx, jy] = cxy(j);
      D[i * N + j] = isFinite(v) ? v : Math.hypot(jx - ix, jy - iy) * k * 1.15;
    }
    if (N > 40 && i % 10 === 0) self.postMessage({ id, progress: i / N });
  }
  // reachable from the start, or else from the drivable piece that holds most of the stops
  // (not simply the first stop, which may sit on an island of its own)
  let root = 0;
  if (!start && cp) {
    const cnt = new Map(); for (let j = 0; j < N; j++) cnt.set(part(j), (cnt.get(part(j)) || 0) + 1);
    let best = part(0); for (const [p, c] of cnt) if (c > cnt.get(best)) best = p;
    root = Math.max(0, snaps.findIndex((_, j) => part(j) === best));
  }
  const reach = all.map((_, j) => D[root * N + j] < UNREACH);
  const idx = all.map((_, i) => [i]);
  // fixed: keep the player's own order and only lay the legs along roads
  const ordered = fixed ? points.map((_, i) => i) : planRoute((start ? idx.slice(1) : idx), start ? idx[0] : null, (a, b) => D[a[0] * N + b[0]]);
  const seq = (start ? [0] : []).concat(ordered.map(k => (start ? k + 1 : k)));
  // legs along the grid
  const legs = [];
  for (let k = 1; k < seq.length; k++) {
    const a = seq[k - 1], b = seq[k];
    const cells = D[a * N + b] < UNREACH ? pathCells(snaps[a].c, snaps[b].c, mode) : null;
    let pts = cells ? simplify(cells.map(center), cell * .8) : [all[a], all[b]];
    if (cells) { pts = [all[a], ...pts, all[b]]; }
    let len = 0; for (let q = 1; q < pts.length; q++) len += Math.hypot(pts[q][0] - pts[q - 1][0], pts[q][1] - pts[q - 1][1]);
    legs.push({ pts, len, ok: !!cells });
  }
  return {
    id, order: ordered,
    legs,
    stops: (start ? snaps.slice(1) : snaps).map((s, k) => ({ off: Math.round(s.off * G.mpr), water: s.water, reach: reach[start ? k + 1 : k] })),
    km: legs.reduce((s, l) => s + l.len, 0) * G.mpr / 1000
  };
}
