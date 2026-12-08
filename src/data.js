// Loads layer files on demand and turns items into map points.
// Items without an exact position are placed near their area's anchor on a small
// spiral, and flagged as approximate.
import { CONFIG } from '../config.js';
import { worldFrame } from './tiles.js';

// Reference frame <-> game coordinates in metres
export const frame = worldFrame(CONFIG.map.world.uv);
const num = v => typeof v === 'number' && isFinite(v);
export const hasXY = g => !!g && num(g.x) && num(g.y);

export const db = {
  layers: [], positions: {}, details: {}, stages: {}, missionAt: new Map(), missions: new Map(), layerIndex: new Map(), areas: new Map(), counties: new Map(), chapters: null, external: [],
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
  db.pending = new Set(positions.pending || []); // exact spot found, still being checked: stays near its area for now
  // spots from the open Open GTA 6 Map data (CC BY 4.0) need its credit on the map
  db.openData = Object.values(db.positions).some(p => p && (p.quality === 'data' || p.quality === 'landmark'));
  const [missions, details, stages] = await Promise.all([json('data/missions.json').catch(() => ({ missions: [] })), json('data/details.json').catch(() => ({ items: {} })), json('data/stages.json').catch(() => ({ items: {} }))]);
  db.stages = stages.items || {};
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
  // story missions in order, per chapter: name -> { ch, i }
  for (const c of (chapters && chapters.chapters) || []) (c.missions && c.missions.list || []).forEach((m, i) => db.missionAt.set(m.toLowerCase(), { ch: c.n, i }));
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
        if (ov && !Array.isArray(it.pos)) {
          it.pos = ov.pos; it.posQuality = ['shot', 'data', 'landmark'].includes(ov.quality) ? ov.quality : 'approx'; it._basis = ov.basis; it._basisMap = ov.map || 'poster';
          // where the spot comes from (a guide frame or an open-data entry) is listed first among the sources
          for (const sx of [...(ov.src || [])].reverse()) { it.src = (it.src || []).filter(o => o.url !== sx.url); it.src.unshift(sx); }
        }
        if (db.pending.has(it.id)) it._pending = true;
        if (db.stages[it.id]) it.stage = db.stages[it.id];
        if (!it.county || it.county === 'unknown') { const a = db.areas.get(it.area); if (a && a.county) it.county = a.county; }
        it._layer = db.layerIndex.get(id);
        it._i = db.items.length;
        db.items.push(it); db.byId.set(it.id, it);
      }
      rebuildPoints();
      // items that live in another layer but belong here too (e.g. Wyman's cars in "Unique vehicles"):
      // shown when either layer is on, never as a second point
      const refs = parts.flatMap(p => p.refs || []);
      if (!refs.length) return items;
      const li = db.layerIndex.get(id);
      return Promise.all([...new Set(refs.map(r => r.layer))].map(loadLayer)).then(() => {
        for (const r of refs) {
          const it = db.byId.get(r.item); if (!it) continue;
          it._also = (it._also || []).filter(a => a.li !== li).concat({ li, kind: r.kind || '' });
          if (r.vehicle && !it.vehicle) it.vehicle = r.vehicle;
        }
        return items;
      });
    });
  db.loaded.set(id, p);
  return p;
}

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// The player's own corrections win over everything: `mine` = game coordinates per item id,
// `moved` = a spot they picked on the map ({ pos: [u, v], world: [x, y] } per item id).
export function rebuildPoints(mine, moved) {
  if (mine) db.mine = mine; mine = db.mine || {};
  if (moved) db.moved = moved; moved = db.moved || {};
  const { w, h } = CONFIG.map.ref;
  const n = db.items.length;
  db.xs = new Float32Array(n); db.ys = new Float32Array(n); db.layerOf = new Uint8Array(n); db.placed = new Uint8Array(n);
  // group unplaced items per anchor for a tidy spiral
  const groups = new Map();
  for (const it of db.items) {
    db.layerOf[it._i] = it._layer; it._byGame = null; it._byArea = false; it._byPlayer = false;
    const mv = moved[it.id];
    if (!hasXY(mine[it.id]) && mv && Array.isArray(mv.pos)) { db.xs[it._i] = mv.pos[0] * w; db.ys[it._i] = mv.pos[1] * h; db.placed[it._i] = 1; it._approx = false; it._byPlayer = true; continue; }
    const g = hasXY(mine[it.id]) ? mine[it.id] : hasXY(it.game) ? it.game : null;
    if (g) { const [u, v] = frame.toUV(g.x, g.y); db.xs[it._i] = u * w; db.ys[it._i] = v * h; db.placed[it._i] = 1; it._approx = false; it._byGame = g === it.game ? 'data' : 'mine'; continue; }
    if (Array.isArray(it.pos)) { db.xs[it._i] = it.pos[0] * w; db.ys[it._i] = it.pos[1] * h; db.placed[it._i] = 1; it._approx = !['exact', 'data', 'shot'].includes(it.posQuality); continue; } // landmark: the building, not the spot inside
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

// Story missions of a chapter, in order (names as in chapters.json).
export function chapterMissions(ch) {
  const c = ((db.chapters && db.chapters.chapters) || []).find(x => x.n === ch);
  return (c && c.missions && c.missions.list) || [];
}
// Layers whose items depend on the story within a chapter; for the others (collectibles)
// the guides only say where, so no "stage not stated" note there.
const STAGE_LAYERS = new Set(['unique-weapons', 'missables']);
// Where an item stands for a player in chapter `ch` whose last finished story mission there
// is `last` (a name, or null at the chapter's start).
//   state: 'now' | 'future' | 'gone' | 'locked' (opens after a mission still ahead)
//          | 'mission' (only inside a mission still ahead) | 'missed' (that mission is done)
//   mission: the mission concerned; unknown: the guides give only the chapter, not when in it
export function stageOf(it, ch, last) {
  const av = availability(it, ch), st = it.stage || {};
  const lp = last ? db.missionAt.get(String(last).toLowerCase()) : null, li = lp && lp.ch === ch ? lp.i : -1;
  // -1: done (or in an earlier chapter), 1: still ahead, 0: unknown mission
  const cmp = m => { const p = db.missionAt.get(String(m).toLowerCase()); if (!p) return 0; return p.ch !== ch ? (p.ch < ch ? -1 : 1) : p.i <= li ? -1 : 1; };
  if (st.during) return { state: av === 'now' ? (cmp(st.during) < 0 ? 'missed' : 'mission') : av, mission: st.during };
  if (av !== 'now') return { state: av };
  if (st.until && cmp(st.until) < 0) return { state: 'gone', mission: st.until };
  if (st.after && cmp(st.after) > 0) return { state: 'locked', mission: st.after };
  const L = db.layers[it._layer];
  const unknown = !st.free && !st.after && (it.chapter?.from == null || it.chapter.from === ch) && !!L && STAGE_LAYERS.has(L.id);
  return { state: 'now', unknown, until: st.until || null, after: st.after || null };
}

export function areaName(id, lang) {
  const a = db.areas.get(id) || db.counties.get(id);
  if (!a) return id && id !== 'unknown' ? id.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '';
  return (a.name && (a.name[lang] || a.name.en)) || id;
}

// Mission title in the UI language: "Official Russian (English)" when Rockstar's Russian
// title is confirmed, else the English title. Same rule for es / zh when known.
export function missionName(key, lang) {
  const m = db.missions.get(String(key || '').toLowerCase()) || db.missions.get(String(key || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
  const slugTitle = String(key || '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  if (!m) return /^[a-z0-9-]+$/.test(String(key || '')) ? slugTitle : String(key || ''); // a title as given stays as given
  // official / likely: read off the game; guides: not seen by us, but Russian guides that get every title we read right agree on it
  const ok = st => st === 'official' || st === 'likely' || st === 'guides';
  const same = (a, b) => a.replace(/\s+/g, '').toLowerCase() === b.replace(/\s+/g, '').toLowerCase(); // BuckMe / Buck Me
  if (lang === 'ru' && m.ru && ok(m.ruStatus)) return same(m.ru, m.en) ? `«${m.ru}»` : `«${m.ru.replace(/«/g, '„').replace(/»/g, '“')}» (${m.en})`; // titles in Russian take «»
  if (lang === 'es' && m.es && ok(m.esStatus)) return `${m.es} (${m.en})`;
  if (lang === 'zh' && m.zh && ok(m.zhStatus)) return `${m.zh}（${m.en}）`;
  return m.en;
}
