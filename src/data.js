// Loads layer files on demand and turns items into map points.
// Items without an exact position are placed near their area's anchor on a small
// spiral, and flagged as approximate.
import { CONFIG } from '../config.js';

export const db = {
  layers: [], positions: {}, details: {}, exact: {}, exactSite: '', missions: new Map(), layerIndex: new Map(), areas: new Map(), counties: new Map(), chapters: null, external: [],
  items: [], byId: new Map(), loaded: new Map(),
  xs: new Float32Array(0), ys: new Float32Array(0), layerOf: new Uint8Array(0), placed: new Uint8Array(0)
};

const json = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });

export async function loadRegistry() {
  const [layers, areas, chapters, external, positions] = await Promise.all([
    json('data/layers.json'), json('data/areas.json').catch(() => ({ areas: [] })),
    json('data/chapters.json').catch(() => null), json('data/external.json').catch(() => ({ items: [] })),
    json('data/positions.json').catch(() => ({ items: {} }))
  ]);
  db.positions = positions.items || {};
  const [missions, details, exact] = await Promise.all([json('data/missions.json').catch(() => ({ missions: [] })), json('data/details.json').catch(() => ({ items: {} })), json('data/exact-links.json').catch(() => ({ items: {} }))]);
  db.exact = exact.items || {}; db.exactSite = exact.site || '';
  for (const m of missions.missions || []) { db.missions.set(m.slug, m); if (m.en) db.missions.set(m.en.toLowerCase(), m); }
  db.details = details.items || {};
  db.layers = layers.layers;
  db.layers.forEach((l, i) => db.layerIndex.set(l.id, i));
  for (const a of areas.areas || []) {
    const m = a.kind === 'county' ? db.counties : db.areas;
    m.set(a.id, a);
    for (const al of a.aliases || []) if (!m.has(al)) m.set(al, a);
  }
  db.chapters = chapters; db.external = external.items || [];
}

export async function loadLayer(id) {
  if (db.loaded.has(id)) return db.loaded.get(id);
  const L = db.layers[db.layerIndex.get(id)];
  if (!L) return Promise.resolve([]);
  const p = Promise.all((L.files || [L.file]).map(f => json('data/' + f).catch(() => ({ items: [] }))))
    .then(parts => {
      const items = parts.flatMap(p => p.items || []);
      for (const it of items) {
        if (!it || !it.id || db.byId.has(it.id)) continue;
        const dt = db.details[it.id];
        if (dt) { // fuller texts written later: merge field by field, keep the original sources too
          for (const [lang, tx] of Object.entries(dt.text || {})) it.text[lang] = { ...(it.text[lang] || {}), ...tx };
          for (const sx of dt.src || []) if (!(it.src || []).some(o => o.url === sx.url)) (it.src = it.src || []).push(sx);
        }
        const ov = db.positions[it.id];
        if (ov && !Array.isArray(it.pos)) { it.pos = ov.pos; it.posQuality = 'approx'; it._basis = ov.basis; }
        if (!it.county || it.county === 'unknown') { const a = db.areas.get(it.area); if (a && a.county) it.county = a.county; }
        it._layer = db.layerIndex.get(id);
        it._i = db.items.length;
        db.items.push(it); db.byId.set(it.id, it);
      }
      rebuildPoints();
      return items;
    });
  db.loaded.set(id, p);
  return p;
}

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

function rebuildPoints() {
  const { w, h } = CONFIG.map.ref;
  const n = db.items.length;
  db.xs = new Float32Array(n); db.ys = new Float32Array(n); db.layerOf = new Uint8Array(n); db.placed = new Uint8Array(n);
  // group unplaced items per anchor for a tidy spiral
  const groups = new Map();
  for (const it of db.items) {
    db.layerOf[it._i] = it._layer;
    if (Array.isArray(it.pos)) { db.xs[it._i] = it.pos[0] * w; db.ys[it._i] = it.pos[1] * h; db.placed[it._i] = 1; it._approx = it.posQuality !== 'exact'; continue; }
    const ar = db.areas.get(it.area), a = (ar && ar.anchor) ? ar : db.counties.get(it.county);
    if (!a || !a.anchor) { db.placed[it._i] = 0; it._approx = true; continue; }
    it._anchor = a === ar ? 'area' : 'county';
    if (!groups.has(a.id)) groups.set(a.id, { a, list: [] });
    groups.get(a.id).list.push(it);
  }
  for (const { a, list } of groups.values()) {
    list.sort((p, q) => hash(p.id) - hash(q.id));
    const R = (a.r || .006) * w, m = list.length;
    if (Array.isArray(a.line)) { // along an island's spine, alternating sides
      const [x0, y0, x1, y1] = [a.line[0] * w, a.line[1] * h, a.line[2] * w, a.line[3] * h];
      const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
      list.forEach((it, k) => {
        const tt = (k + .5) / m, side = (k % 3) - 1;
        db.xs[it._i] = x0 + (x1 - x0) * tt + nx * side * 7; db.ys[it._i] = y0 + (y1 - y0) * tt + ny * side * 7;
        db.placed[it._i] = 1; it._approx = true; it._byArea = true;
      });
      continue;
    }
    list.forEach((it, k) => {
      const ang = k * 2.399963 + (hash(a.id) % 628) / 100, rad = R * Math.sqrt((k + .5) / m);
      db.xs[it._i] = a.anchor[0] * w + Math.cos(ang) * rad;
      db.ys[it._i] = a.anchor[1] * h + Math.sin(ang) * rad;
      db.placed[it._i] = 1; it._approx = true; it._byArea = true;
    });
  }
}

// ----- chapter logic -----
export function availability(it, ch) {
  const f = it.chapter?.from ?? null, to = it.chapter?.to ?? null;
  if (f != null && ch < f) return 'future';
  if (to != null && ch > to) return 'gone';
  return 'now';
}
export function losesThisChapter(it, ch) { return it.missable && it.chapter?.to === ch; }

export function areaName(id, lang) {
  const a = db.areas.get(id) || db.counties.get(id);
  if (!a) return id && id !== 'unknown' ? id.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '';
  return (a.name && (a.name[lang] || a.name.en)) || id;
}

// Mission title in the UI language: "Official Russian (English)" when Rockstar's Russian
// title is confirmed, else the English title. Same rule for es / zh when known.
export function missionName(key, lang) {
  const m = db.missions.get(String(key || '').toLowerCase()) || db.missions.get(String(key || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
  const slugTitle = String(key || '').replace(/-/g, ' ').replace(/\w/g, c => c.toUpperCase());
  if (!m) return slugTitle;
  const ok = st => st === 'official' || st === 'likely';
  if (lang === 'ru' && m.ru && ok(m.ruStatus)) return `${m.ru} (${m.en})`;
  if (lang === 'es' && m.es && ok(m.esStatus)) return `${m.es} (${m.en})`;
  if (lang === 'zh' && m.zh && ok(m.zhStatus)) return `${m.zh}（${m.en}）`;
  return m.en;
}
