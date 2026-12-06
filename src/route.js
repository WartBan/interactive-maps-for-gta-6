// Visiting order for a set of points: nearest neighbour, then 2-opt and Or-opt.
// Open path (no return to start). Distances are straight lines in map units,
// optionally weighted by a cost function (e.g. water crossings for a car).

export function planRoute(points, start, cost = euclid, opts = {}) {
  // points: [[x, y], ...]; start: [x, y] | null. Returns indices into points.
  const n = points.length;
  if (n <= 1) return points.map((_, i) => i);
  const P = start ? [start, ...points] : points.slice();
  const N = P.length;
  const D = new Float64Array(N * N);
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) D[i * N + j] = D[j * N + i] = cost(P[i], P[j]);
  const d = (a, b) => D[a * N + b];

  // nearest neighbour from the start (or from the best of a few seeds without a start)
  const seeds = start ? [0] : pickSeeds(N, 6);
  let best = null, bestLen = Infinity;
  for (const s of seeds) {
    const used = new Uint8Array(N), tour = [s]; used[s] = 1;
    for (let k = 1; k < N; k++) {
      const last = tour[tour.length - 1]; let nb = -1, nd = Infinity;
      for (let j = 0; j < N; j++) if (!used[j] && d(last, j) < nd) { nd = d(last, j); nb = j; }
      tour.push(nb); used[nb] = 1;
    }
    const len = pathLen(tour, d);
    if (len < bestLen) { bestLen = len; best = tour; }
  }
  let tour = best;
  const fixed = start ? 1 : 0;
  const deadline = performance.now() + (opts.ms || 120);
  let improved = true;
  while (improved && performance.now() < deadline) {
    improved = false;
    // 2-opt on an open path: reverse tour[i..j]
    for (let i = fixed; i < N - 1; i++) {
      for (let j = i + 1; j < N; j++) {
        const a = i > 0 ? tour[i - 1] : -1, b = tour[i], c = tour[j], e = j + 1 < N ? tour[j + 1] : -1;
        const before = (a >= 0 ? d(a, b) : 0) + (e >= 0 ? d(c, e) : 0);
        const after = (a >= 0 ? d(a, c) : 0) + (e >= 0 ? d(b, e) : 0);
        if (after < before - 1e-9) { reverse(tour, i, j); improved = true; }
      }
    }
    // Or-opt: move one point elsewhere
    for (let i = fixed; i < N; i++) {
      const p = tour[i], a = i > 0 ? tour[i - 1] : -1, b = i + 1 < N ? tour[i + 1] : -1;
      const gain = (a >= 0 ? d(a, p) : 0) + (b >= 0 ? d(p, b) : 0) - (a >= 0 && b >= 0 ? d(a, b) : 0);
      let bj = -1, bc = gain - 1e-9;
      for (let j = fixed; j <= N; j++) {
        if (j === i || j === i + 1) continue;
        const x = j > 0 ? tour[j - 1] : -1, y = j < N ? tour[j] : -1;
        if (x === p || y === p) continue;
        const c = (x >= 0 ? d(x, p) : 0) + (y >= 0 ? d(p, y) : 0) - (x >= 0 && y >= 0 ? d(x, y) : 0);
        if (c < bc) { bc = c; bj = j; }
      }
      if (bj >= 0) { tour.splice(i, 1); tour.splice(bj > i ? bj - 1 : bj, 0, p); improved = true; }
    }
  }
  return start ? tour.slice(1).map(i => i - 1) : tour;
}

export function euclid(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
export function routeLength(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += euclid(pts[i - 1], pts[i]); return s; }

function pathLen(t, d) { let s = 0; for (let i = 1; i < t.length; i++) s += d(t[i - 1], t[i]); return s; }
function reverse(a, i, j) { while (i < j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; } }
function pickSeeds(N, k) { const s = new Set([0]); for (let i = 1; s.size < Math.min(k, N); i++) s.add(Math.floor(i * N / k) % N); return [...s]; }

// Transport profiles. Without a road network the cost is a straight line with a
// penalty: a car pays extra for every stretch over water when a land mask is known.
export function costFor(transport, mask) {
  if (transport === 'heli' || !mask) return euclid;
  return (a, b) => {
    const len = euclid(a, b), steps = Math.max(2, Math.ceil(len / mask.step));
    let water = 0;
    for (let k = 1; k < steps; k++) {
      const x = a[0] + (b[0] - a[0]) * k / steps, y = a[1] + (b[1] - a[1]) * k / steps;
      if (!mask.land(x, y)) water++;
    }
    const wf = water / (steps - 1);
    return transport === 'boat' ? len * (1 + (1 - wf) * 1.5) : len * (1 + wf * 3);
  };
}
