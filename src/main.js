import { CONFIG } from '../config.js';
import { MapView } from './map.js';
import { db, loadRegistry, loadLayer, availability, losesThisChapter, areaName, missionName, frame, rebuildPoints, hasXY, stageOf, chapterMissions } from './data.js';
import { store, readHash, writeHash } from './store.js';
import { t, setLang, getLang, pickLang, mtext, applyStatic, setMissionResolver } from './i18n.js';
import { iconURL } from './icons.js';
import { VList } from './vlist.js';
import { planRoute, routeLength } from './route.js';
import { buildGrid, Router, POSTER_PALETTE, GAME_PALETTE } from './roadgrid.js';
import { setupOverlay } from './overlay.js';
import { setupLocalMap } from './localmap.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const S = () => store.s;
const layerOf = it => db.layers[it._layer];
const icons = new Map();
const icon = L => { if (!icons.has(L.id)) icons.set(L.id, iconURL(L.color, L.glyph)); return icons.get(L.id); };
const revealed = new Set();
// Where the player is in the story: chapter, and the last story mission finished in it.
const lastDone = () => (S().lastMission || {})[S().chapter] || null;
const stage = it => stageOf(it, S().chapter, lastDone());
const mName = m => missionName(m, getLang());
// a placement note: plain text, or one per language
const basisText = b => (b && typeof b === 'object' ? (b[getLang()] || b.en || '') : (b || '')).replace(/[.\s]+$/, '');
let map, mask = null, results, checkList, pickingStart = false, mapSourceId = null, movingId = null;

// ---------------- boot ----------------
(async function boot() {
  store.load();
  const h = readHash();
  const lang = pickLang(h.lang || S().lang);
  if (h.ch && +h.ch >= 1 && +h.ch <= 5) S().chapter = +h.ch;
  if (h.l) S().layers = h.l.split(',').filter(Boolean);
  await setLang(lang); S().lang = lang;
  applyStatic();
  $('lang').value = lang;
  await loadRegistry();
  setMissionResolver(missionName);
  map = new MapView($('map'), CONFIG.map.ref);
  if (/[?&]debug\b/.test(location.search)) Object.assign(window, { __map: map, __db: db, __store: store, __mask: () => mask });
  wireMap(); wireUI(); buildChapters(); buildLayerList(); buildExternal(); buildLabels();
  setupBase();
  await Promise.all([...new Set([...S().layers, 'missables', 'unique-weapons'])].map(loadLayer)); // the story-stage lists need these two
  syncPoints();
  if (h.v) { const [x, y, s] = h.v.split(',').map(Number); if (isFinite(x + y + s)) { map.cam = { x, y, s }; map.clampCam(); map.changed(); } }
  if (h.m) { await loadAll(); const it = db.byId.get(h.m); if (it) openCard(it, true); }
  if (h.r) { await loadAll(); activateRoute(h.r); } else if (S().activeRoute) { await loadAll(); activateRoute(S().activeRoute, true); }
  store.connectAccount(() => { applyAll(); }).then(where => { if (where === 'account') $('ioMsg').textContent = t('sync.account'); });
  setupOverlay($('overlayBox'), store, t);
  setupLocalMap($('localMap'), store, t, useLocalTiles, () => S().baseMap === 'poster');
  setupReset();
  registerSW();
  $('perf').textContent = '';
})();

function loadAll() { return Promise.all(db.layers.map(L => loadLayer(L.id))).then(syncPoints); }

function registerSW() {
  if (!('serviceWorker' in navigator) || window.claude || location.protocol === 'file:') return;
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {}); return; }
  try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* sandboxed */ }
}

// ---------------- base map ----------------
// A local map the page reads itself: from disk in the desktop app, or a folder the player picks.
async function useLocalTiles(metaPath, io, id) {
  await map.setBaseTiles(metaPath, io, frame);
  mapSourceId = id; showMapNote(); mask = await buildMask(); if (active) replan(true);
}
// The in-game map first unless the player chose the poster; the other kind is the fallback.
async function setupBase() {
  const want = S().baseMap === 'poster' ? 'poster' : 'game', all = CONFIG.map.sources;
  for (const src of [...all.filter(x => x.base === want), ...all.filter(x => x.base !== want)]) {
    try {
      if (src.type === 'tiles') await map.setBaseTiles(src.meta, null, frame);
      else await Promise.race([map.setBaseImage(src.url, src.fit), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 20000))]);
      mapSourceId = src.id; break;
    } catch (e) { /* try next */ }
  }
  showMapNote();
  mask = await buildMask();
  if (active) replan(true, true);
}
function showMapNote() {
  const k = mapSourceId ? 'map.src.' + mapSourceId : 'map.src.none';
  $('mapnote').textContent = t(k) + (db.openData ? ' ' + t('map.credit.open') : '');
  $('mapInfo').textContent = t(k) + ' ' + t('map.how');
}
// Road/land/water grid from the loaded base map, for routes along roads.
// Rebuilt whenever the base changes, so a new base needs no code changes.
const router = new Router();
let grid = null;
// The visible map first: the grid reads a few hundred tiles of its own.
async function visibleTilesLoaded(ms = 4000) {
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    if (![...map.tiles.values()].some(t => !t.ok && t.tries < 2)) return;
    await new Promise(r => setTimeout(r, 150));
  }
}
async function buildMask() {
  if (map.base && map.base.kind === 'tiles') await visibleTilesLoaded();
  const src = CONFIG.map.sources.find(x => x.id === mapSourceId) || {};
  const game = src.palette === 'game' || !!(map.base && map.base.meta && map.base.meta.world);
  grid = await buildGrid(map.base, CONFIG.map.ref.w, CONFIG.map.ref.h, game ? GAME_PALETTE : POSTER_PALETTE);
  router.init(grid, CONFIG.map.metersPerRef);
  return grid;
}

// ---------------- points & filters ----------------
function syncPoints() {
  rebuildPoints(S().game, S().moved || {});
  map.setPoints(db.xs, db.ys, db.layerOf);
  map.setStyles(db.layers.map(L => ({ color: L.color, glyph: L.glyph })));
  refilter();
}
function itemState(it) {
  if (S().found[it.id]) return 1;
  const sg = stage(it).state;
  if (sg === 'future' && S().spoiler === 'blur' && !revealed.has(it.id)) return 2;
  if (sg === 'locked' || sg === 'missed' || sg === 'gone') return 3;
  if (sg === 'mission') return 4;
  return 0;
}
// On through its own layer, or through a layer that lists it as a reference (it._also), each with its kind chips.
function layerOn(it) {
  const s = S(), hk = s.hiddenKinds || {};
  const on = (lid, kind) => s.layers.includes(lid) && !(hk[lid] || []).includes(kind || '');
  return on(layerOf(it).id, it.kind) || (it._also || []).some(a => on(db.layers[a.li].id, a.kind));
}
const inLayer = (it, li) => it._layer === li || (it._also || []).some(a => a.li === li);
function visible(it) {
  const s = S(), av = availability(it, s.chapter);
  if (!layerOn(it)) return false;
  if (av === 'future' && s.spoiler === 'hide') return false;
  if (s.onlyAvail && !['now', 'mission'].includes(stage(it).state)) return false;
  if (s.hideFound && s.found[it.id]) return false;
  return true;
}
function refilter() {
  const idx = [];
  for (const it of db.items) {
    map.setState(it._i, itemState(it));
    if (db.placed[it._i] && visible(it)) idx.push(it._i);
  }
  map.setSubset(Uint32Array.from(idx));
  updateLayerCounts(); updatePonr(); renderChecklist(); renderProgress(); saveHash();
  for (const k of document.querySelectorAll('.kinds:not([hidden])')) renderKinds(k.dataset.id, k);
  if ($('q').value.trim()) runSearch(); // also the first search, which waited for every layer to load
}
function applyAll() {
  $('lang').value = getLang();
  for (const b of $('chapters').children) b.setAttribute('aria-checked', +b.dataset.ch === S().chapter);
  $('onlyAvail').checked = S().onlyAvail; $('hideFound').checked = S().hideFound; $('spoiler').value = S().spoiler; $('transport').value = S().transport;
  buildLayerList(); refilter(); renderRoutes();
}

// ---------------- panel ----------------
function wireUI() {
  for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => showTab(b.dataset.tab);
  $('lang').onchange = async e => { await setLang(e.target.value); store.set({ lang: e.target.value }); applyStatic(); buildChapters(); buildExternal(); buildLabels(); showMapNote(); applyAll(); if (current) openCard(current, true); };
  $('labels').checked = S().labels !== false;
  $('labels').onchange = e => { store.set({ labels: e.target.checked }); buildLabels(); };
  $('onlyAvail').checked = S().onlyAvail; $('hideFound').checked = S().hideFound; $('spoiler').value = S().spoiler; $('transport').value = S().transport;
  $('onlyAvail').onchange = e => { store.set({ onlyAvail: e.target.checked }); refilter(); };
  $('hideFound').onchange = e => { store.set({ hideFound: e.target.checked }); refilter(); };
  $('spoiler').onchange = e => { store.set({ spoiler: e.target.value }); refilter(); };
  $('baseMap').value = S().baseMap === 'poster' ? 'poster' : 'game';
  $('baseMap').onchange = e => { store.set({ baseMap: e.target.value }); setupBase(); };
  let qt = 0; $('q').oninput = () => { clearTimeout(qt); qt = setTimeout(runSearch, 120); };
  $('zin').onclick = () => map.zoomAt(map.css.w / 2, map.css.h / 2, 1.6);
  $('zout').onclick = () => map.zoomAt(map.css.w / 2, map.css.h / 2, 1 / 1.6);
  $('zfit').onclick = () => map.fitAll();
  $('ptoggle').onclick = () => document.body.classList.toggle('collapsed');
  $('exportBtn').onclick = () => showIO(store.exportJSON(), 'more.exported');
  $('corrBtn').onclick = () => showIO(store.exportCorrections(), 'more.corrExported');
  $('importBtn').onclick = () => {
    const io = $('io');
    if (io.hidden || !io.value.trim() || io.dataset.mode !== 'import') { io.hidden = false; io.value = ''; io.dataset.mode = 'import'; io.focus(); $('ioMsg').textContent = t('more.pasteHint'); return; }
    try { store.importJSON(io.value); applyAll(); $('ioMsg').textContent = t('more.imported'); } catch (e) { $('ioMsg').textContent = t('more.importBad'); }
  };
  if (!['car', 'boat'].includes(S().transport)) S().transport = 'car';
  $('transport').onchange = e => { store.set({ transport: e.target.value }); replan(); };
  $('replan').onclick = () => replan();
  $('pickStart').onclick = () => { pickingStart = true; movingId = null; $('pickHint').textContent = t('routes.pickHint'); $('pickHint').hidden = false; };
  $('routeClose').onclick = () => { active = null; store.set({ activeRoute: null }); map.setRoute(null); $('routeActive').hidden = true; saveHash(); };
  addEventListener('keydown', e => { if (e.key === 'Escape') { closeCard(); pickingStart = false; movingId = null; $('pickHint').hidden = true; } });
}
async function showIO(text, msgKey) {
  const io = $('io'); io.hidden = false; io.value = text; io.dataset.mode = 'export'; io.select();
  try { await navigator.clipboard.writeText(text); $('ioMsg').textContent = t(msgKey); } catch (e) { $('ioMsg').textContent = t('more.copyManual'); }
}
function showTab(name) {
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', b.dataset.tab === name);
  for (const p of document.querySelectorAll('.pane')) p.hidden = p.id !== 'pane-' + name;
  if (name === 'routes' || name === 'check' || name === 'more') loadAll().then(() => { if (name === 'routes') renderRoutes(); if (name === 'check') renderChecklist(); if (name === 'more') { renderProgress(); renderFoundList(); } });
  document.body.classList.remove('collapsed');
}
function buildChapters() {
  const box = $('chapters'); box.replaceChildren();
  for (const ch of CONFIG.chapters) {
    const b = el('button', null, String(ch)); b.dataset.ch = ch; b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', ch === S().chapter); b.title = t('chapter.n', { n: ch });
    b.onclick = () => { store.set({ chapter: ch }); for (const x of box.children) x.setAttribute('aria-checked', x === b); buildStagePicker(); stageChanged(); };
    box.append(b);
  }
  buildStagePicker();
}
// The last story mission the player finished in the chosen chapter.
function buildStagePicker() {
  const sel = $('lastMission'), list = chapterMissions(S().chapter), cur = lastDone();
  sel.replaceChildren(el('option', null, t('stage.none')));
  sel.firstChild.value = '';
  list.forEach((m, i) => { const o = el('option', null, `${i + 1}. ${mName(m)}`); o.value = m; sel.append(o); });
  sel.value = list.includes(cur) ? cur : '';
  sel.disabled = !list.length;
  sel.onchange = () => { store.set({ lastMission: { ...(S().lastMission || {}), [S().chapter]: sel.value || null } }); stageChanged(); };
}
function stageChanged() {
  refilter(); renderRoutes();
  if (active && active.id !== 'my') activateRoute(active.id);
  if (current) openCard(current, true);
}
function buildLayerList() {
  const box = $('layerList'); box.replaceChildren();
  for (const L of db.layers) {
    const r = el('div', 'lrow'); r.setAttribute('role', 'button'); r.tabIndex = 0; r.dataset.id = L.id;
    r.setAttribute('aria-pressed', S().layers.includes(L.id));
    const img = el('img'); img.src = icon(L); img.alt = '';
    const mid = el('div'); mid.append(el('div', 'nm', t('layer.' + L.id)), el('div', 'ct', t('layerd.' + L.id)));
    const bar = el('div', 'bar'); const fill = el('i'); fill.style.width = '0%'; bar.append(fill); mid.append(bar);
    const right = el('div', 'rt'); right.append(el('div', 'num', '…'));
    const ex = el('button', 'exp', '▾'); ex.type = 'button'; ex.title = t('layer.kinds'); ex.setAttribute('aria-label', t('layer.kinds')); ex.setAttribute('aria-expanded', 'false');
    right.append(ex); r.append(img, mid, right);
    const kinds = el('div', 'kinds'); kinds.hidden = true; kinds.dataset.id = L.id;
    ex.onclick = async e => {
      e.stopPropagation();
      const open = kinds.hidden; kinds.hidden = !open; ex.setAttribute('aria-expanded', String(open));
      if (open) { await loadLayer(L.id); syncPoints(); renderKinds(L.id, kinds); }
    };
    const toggle = async () => {
      const on = !S().layers.includes(L.id);
      store.set({ layers: on ? [...S().layers, L.id] : S().layers.filter(x => x !== L.id) });
      r.setAttribute('aria-pressed', on);
      if (on) { await loadLayer(L.id); syncPoints(); } else refilter();
    };
    r.onclick = toggle; r.onkeydown = e => { if (e.target === r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(); } };
    box.append(r, kinds);
  }
  updateLayerCounts();
}
// Will a vehicle stay yours? Chapter 1 loses personal vehicles at the switch to Chapter 2 (data/chapters.json carryOver);
// from Chapter 2 on, a car registered with Moses carries over. Vehicle-specific notes from the guides follow.
function keepText(it) {
  const v = it.vehicle; if (!v) return '';
  const k = v.keep || 'unknown', ch = S().chapter;
  const ch1 = ch <= 1 && (it.chapter?.from ?? 1) <= 1;
  const base = k === 'kept' ? t('keep.kept') : k === 'lost-after-mission' ? t('keep.mission') : k === 'stays' ? t('keep.stays')
    : k === 'lost-ch1' ? t('keep.ch1') : k === 'unknown' ? t('keep.unknown') : ch1 ? t('keep.ch1') + ' ' + t('keep.moses') : t('keep.moses');
  const n = v.keepNote && (v.keepNote[getLang()] || v.keepNote.en);
  return n ? base + ' ' + n : base;
}
function kindLabel(it) { const k = it.kind || 'other', s = kindName(k); return s !== k ? (k === 'set' && it.set ? `${t('kind.setOne')}: ${it.set}` : s) : (it.set || s); }
// Sub-filters inside a layer: one chip per kind (card set, collection set, weapon type...).
function renderKinds(lid, box) {
  const li = db.layerIndex.get(lid), by = new Map();
  for (const it of db.items) {
    const ref = it._layer === li ? null : (it._also || []).find(a => a.li === li);
    if (it._layer !== li && !ref) continue;
    const k = ref ? ref.kind : it.kind || '', lb = ref ? kindName(k) : kindLabel(it);
    if (!by.has(k)) by.set(k, { label: lb, n: 0, f: 0 }); const o = by.get(k); if (o.label !== lb) o.label = kindName(k); o.n++; if (S().found[it.id]) o.f++;
  }
  box.replaceChildren();
  const hidden = new Set((S().hiddenKinds || {})[lid] || []);
  for (const [k, o] of [...by].sort((a, b) => b[1].n - a[1].n)) {
    const c = el('button', 'kchip', `${o.label} · ${o.f}/${o.n}`); c.type = 'button'; c.setAttribute('aria-pressed', String(!hidden.has(k)));
    c.onclick = () => {
      const hk = { ...(S().hiddenKinds || {}) }, set = new Set(hk[lid] || []);
      if (set.has(k)) set.delete(k); else set.add(k);
      hk[lid] = [...set]; store.set({ hiddenKinds: hk });
      c.setAttribute('aria-pressed', String(!set.has(k))); refilter();
    };
    box.append(c);
  }
}
function updateLayerCounts() {
  const ch = S().chapter;
  for (const r of $('layerList').querySelectorAll('.lrow')) {
    const L = db.layers[db.layerIndex.get(r.dataset.id)];
    if (!db.loaded.has(L.id)) { r.querySelector('.num').textContent = ''; continue; }
    const its = db.items.filter(it => inLayer(it, db.layerIndex.get(L.id)));
    const found = its.filter(it => S().found[it.id]).length;
    const now = its.filter(it => stage(it).state === 'now').length;
    r.querySelector('.num').textContent = `${found}/${its.length}`;
    r.querySelector('.ct').textContent = t('layer.countNow', { n: now });
    r.querySelector('.bar i').style.width = (its.length ? found / its.length * 100 : 0) + '%';
  }
}
// Our own place-name layer in the chosen language (official names where Rockstar has them).
function buildLabels() {
  if (!map) return;
  if (S().labels === false) { map.setLabels([]); return; }
  const lang = getLang(), seen = new Set(), out = [];
  const CHAR = { xl: 30, l: 20, s: 10 }, HGT = { xl: 64, l: 42, s: 24 };
  for (const a of [...db.counties.values(), ...db.areas.values()]) {
    if (seen.has(a.id) || a.label === false || !a.anchor) continue; seen.add(a.id);
    const at = a.labelAt || a.anchor, ls = a.ls || 's', en = (a.name && a.name.en) || a.id;
    out.push({ x: at[0] * CONFIG.map.ref.w, y: at[1] * CONFIG.map.ref.h, text: (a.name && (a.name[lang] || en)) || en, ls, cover: a.cover !== false, pw: en.length * CHAR[ls], ph: HGT[ls] });
  }
  const rank = { xl: 0, l: 1, s: 2 };
  out.sort((p, q) => rank[p.ls] - rank[q.ls]);
  map.setLabels(out);
}
function buildExternal() {
  const box = $('external'); box.replaceChildren();
  for (const x of db.external) {
    if (!/^https:\/\//.test(x.url)) continue;
    const a = el('a'); a.href = x.url; a.target = '_blank'; a.rel = 'noopener';
    a.append(el('b', null, (x.name && (x.name[getLang()] || x.name.en)) || x.id), el('span', null, x.site));
    box.append(a);
  }
}

// ---------------- search ----------------
function runSearch() {
  const q = $('q').value.trim().toLowerCase();
  const box = $('results');
  if (!q) { box.hidden = true; return; }
  // every layer has to be in first; when that load ends, syncPoints -> refilter calls back here
  if (!db.layers.every(L => db.loaded.has(L.id))) { loadAll(); return; }
  {
    const hits = [];
    for (const it of db.items) {
      const tx = mtext(it);
      const hay = ((tx.title || '') + ' ' + (tx.where || '') + ' ' + (it.area || '') + ' ' + areaName(it.area, getLang()) + ' ' + (it.kind || '') + ' ' + kindLabel(it) + ' ' + (it.text?.en?.title || '') + ' ' + (it.vehicle?.name || '')).toLowerCase();
      if (hay.includes(q)) hits.push(it);
      if (hits.length > 5000) break;
    }
    box.hidden = false;
    if (!results) results = new VList(box, 48, (it) => itemRow(it, 'ritem'));
    results.set(hits.length ? hits : [null]);
  }
}
function itemRow(it, cls) {
  if (!it) { const e = el('div', 'hint', t('search.none')); e.style.padding = '12px'; return e; }
  const L = layerOf(it), tx = mtext(it), fut = itemState(it) === 2;
  const b = el('button', cls + (S().found[it.id] ? ' done' : '')); b.type = 'button';
  const img = el('img'); img.src = icon(L); img.alt = '';
  const mid = el('div'); mid.append(el('div', 't', fut ? t('spoiler.title', { n: it.chapter.from }) : tx.title), el('div', 's', areaName(it.area, getLang()) || areaName(it.county, getLang())));
  b.append(img, mid, el('div', 'x', chapterShort(it)));
  b.onclick = () => openCard(it);
  return b;
}
function kindName(k) { const s = t('kind.' + k); return s === 'kind.' + k ? k : s; }
function maxUsefulZoom() { return map.maxS() * .8; }
function deadlineText(it) {
  const d = it.deadline; if (!d || !d.mission) return '';
  return t(d.when === 'during' ? 'dl.during' : 'dl.before', { m: missionName(d.mission, getLang()) });
}
function chapterShort(it) {
  const f = it.chapter?.from, to = it.chapter?.to;
  if (it.missable && to) return t('ch.until', { n: to });
  if (f) return t('ch.from', { n: f });
  return '';
}

// ---------------- map events ----------------
function wireMap() {
  map.onPick = (i, sx, sy) => {
    if (movingId) { // the player puts a marker where the item really is
      const [x, y] = map.toWorld(sx, sy), id = movingId; movingId = null; $('pickHint').hidden = true;
      const u = x / CONFIG.map.ref.w, v = y / CONFIG.map.ref.h, [gx, gy] = frame.toWorld(u, v);
      store.set({ moved: { ...(S().moved || {}), [id]: { pos: [+u.toFixed(5), +v.toFixed(5)], world: [Math.round(gx), Math.round(gy)] } } }, true);
      syncPoints(); const it = db.byId.get(id); if (it) openCard(it, true); return;
    }
    if (pickingStart) {
      const [x, y] = map.toWorld(sx, sy); pickingStart = false; $('pickHint').hidden = true;
      store.set({ start: [x / CONFIG.map.ref.w, y / CONFIG.map.ref.h] }); replan(); return;
    }
    if (i < 0) { closeCard(); return; }
    openCard(db.items[i]);
  };
  map.onHover = (i, sx, sy) => {
    const tip = $('tip');
    if (i < 0) { tip.hidden = true; return; }
    const it = db.items[i];
    tip.textContent = itemState(it) === 2 ? t('spoiler.title', { n: it.chapter.from }) : mtext(it).title;
    tip.hidden = false; tip.style.left = Math.min(sx + 16, map.css.w - 290) + 'px'; tip.style.top = (sy + 14) + 'px';
  };
  map.onView = () => saveHash();
}

// ---------------- marker passport ----------------
let current = null;
function openCard(it, noFly) {
  current = it;
  const card = $('card'), L = layerOf(it), tx = mtext(it), s = S();
  const fut = availability(it, s.chapter) === 'future', masked = fut && s.spoiler !== 'off' && !revealed.has(it.id);
  card.replaceChildren();
  const top = el('div', 'top'); const img = el('img'); img.src = icon(L); img.alt = '';
  const hd = el('div'); hd.append(el('div', 'lay', t('layer.' + L.id) + (it.kind && !masked && kindLabel(it).toLowerCase() !== t('layer.' + L.id).toLowerCase() ? ' · ' + kindLabel(it) : '')), el('h2', null, masked ? t('spoiler.title', { n: it.chapter.from }) : tx.title));
  const x = el('button', 'x', '×'); x.title = t('card.close'); x.onclick = closeCard;
  top.append(img, hd, x); card.append(top);
  const chips = el('div', 'chips');
  chips.append(el('span', 'chip c-' + (it.status || 'unconfirmed'), t('status.' + (it.status || 'unconfirmed'))));
  const f = it.chapter?.from, to = it.chapter?.to;
  chips.append(el('span', 'chip c-ch', f ? (to ? (f === to ? t('ch.only', { n: f }) : t('ch.range', { a: f, b: to })) : t('ch.fromLong', { n: f })) : (to ? t('ch.untilLong', { n: to }) : t('ch.unknown'))));
  if (it.missable) chips.append(el('span', 'chip c-miss', t('card.missable')));
  const sg = stage(it), one = it.stage && it.stage.single ? ' ' + t('stage.single') : '';
  if (sg.state === 'mission') chips.append(el('span', 'chip c-miss', t('stage.during', { m: mName(sg.mission) }) + one));
  else if (sg.state === 'missed') chips.append(el('span', 'chip c-gone', t('stage.missed', { m: mName(sg.mission) })));
  else if (sg.state === 'locked') chips.append(el('span', 'chip c-lock', t('stage.locked', { m: mName(sg.mission) }) + one));
  else if (sg.state === 'gone' && sg.mission) chips.append(el('span', 'chip c-gone', t('stage.goneAt', { m: mName(sg.mission) })));
  else if (sg.state === 'now') {
    if (sg.after) chips.append(el('span', 'chip c-ch', t('stage.after', { m: mName(sg.after) }) + one));
    if (sg.until) chips.append(el('span', 'chip c-miss', t('stage.until', { m: mName(sg.until) })));
    if (sg.unknown) chips.append(el('span', 'chip c-unk', t('stage.unknown')));
  }
  if (it.char) chips.append(el('span', 'chip c-ch', t('char.' + it.char)));
  if (it.vehicle && it.vehicle.class) chips.append(el('span', 'chip c-ch', t('vclass.' + it.vehicle.class)));
  card.append(chips);
  if (masked) {
    const sp = el('div', 'spoil', t('spoiler.text', { n: it.chapter.from }));
    const b = el('button', 'btn', t('spoiler.reveal')); b.style.marginTop = '8px';
    b.onclick = () => { revealed.add(it.id); map.setState(it._i, itemState(it)); openCard(it, true); };
    sp.append(el('br'), b); card.append(sp);
  } else {
    const dl = el('dl');
    const add = (k, v) => { if (v) dl.append(el('dt', null, t(k)), el('dd', null, v)); };
    { const an = areaName(it.area, getLang()), w = tx.where || ''; add('card.where', an && w.toLowerCase().startsWith(an.toLowerCase()) ? w : [an, w].filter(Boolean).join(' — ')); }
    add('card.when', tx.when); add('card.stage', it.stage && it.stage.note ? (it.stage.note[getLang()] || it.stage.note.en) : ''); add('card.how', tx.how); add('card.deadline', tx.deadline || deadlineText(it)); add('card.ifMissed', tx.ifMissed); add('card.note', tx.note); add('card.keep', keepText(it));
    add('card.pos', (it._pending && it._byArea ? t('pos.pending') + ' ' : '') + (!db.placed[it._i] ? t('pos.none') : it._byPlayer ? t('pos.moved') : it._byGame ? t(it._byGame === 'mine' ? 'pos.mine' : 'pos.game') : it.posQuality === 'data' ? t('pos.data', { b: basisText(it._basis) || 'Open GTA 6 Map' }) : it.posQuality === 'landmark' ? t('pos.landmark', { b: basisText(it._basis) }) : it.posQuality === 'shot' ? t('pos.shot', { b: basisText(it._basis) }) : it._byArea ? (it._anchor === 'county' ? t('pos.county', { c: areaName(it.county, getLang()) }) : t('pos.area', { a: areaName(it.area, getLang()) })) : it.posQuality === 'exact' ? t('pos.exact') : it._basis ? t(it._basisMap === 'game' ? 'pos.basisGame' : 'pos.basis', { b: basisText(it._basis) }) : t('pos.approx')));
    if (tx.fallback) add('card.lang', t('card.fallback'));
    card.append(dl);
    const src = el('div', 'src'); src.append(el('div', 'lay', t('card.sources')));
    for (const sx of it.src || []) if (/^https:\/\//.test(sx.url)) { const a = el('a', null, sx.name || new URL(sx.url).hostname); a.href = sx.url; a.target = '_blank'; a.rel = 'noopener'; src.append(a); }
    card.append(src);
    const gl = el('div', 'lay', t('card.game')); gl.style.marginTop = '8px';
    const gc = el('div', 'gc'); const gv = s.game[it.id] || it.game || {};
    for (const k of ['x', 'y', 'z']) {
      const inp = el('input'); inp.inputMode = 'decimal'; inp.placeholder = k; inp.value = gv[k] ?? ''; inp.id = 'gc-' + k; inp.setAttribute('aria-label', k);
      inp.onchange = () => {
        const v = inp.value.trim().replace(',', '.'), g = { ...(S().game[it.id] || {}) }; g[k] = v === '' || !isFinite(+v) ? undefined : +v;
        const had = hasXY(S().game[it.id]);
        store.set({ game: { ...S().game, [it.id]: g } }, true);
        // with x and y the marker moves to that exact spot (and back when they are cleared)
        if (had || hasXY(g)) { syncPoints(); openCard(it, true); }
      };
      gc.append(inp);
    }
    card.append(gl, gc);
  }
  const acts = el('div', 'acts');
  const mk = (key, on, fn, hot) => { const b = el('button', 'btn' + (on ? ' on' : '') + (hot ? ' hot' : ''), t(key)); b.onclick = fn; acts.append(b); return b; };
  mk(s.found[it.id] ? 'card.unfound' : 'card.found', !!s.found[it.id], () => setFound(it, !S().found[it.id]), !s.found[it.id]);
  mk('card.here', !!s.here[it.id], () => { store.toggle('here', it.id); openCard(it, true); });
  mk('card.notHere', !!s.notHere[it.id], () => { store.toggle('notHere', it.id); openCard(it, true); });
  mk('card.move', false, () => { movingId = it.id; pickingStart = false; $('pickHint').textContent = t('card.moveHint'); $('pickHint').hidden = false; $('card').hidden = true; });
  if ((s.moved || {})[it.id]) mk('card.unmove', false, () => { const m = { ...(S().moved || {}) }; delete m[it.id]; store.set({ moved: m }, true); syncPoints(); openCard(it, true); });
  mk('card.addRoute', false, () => addToMyRoute(it));
  mk('card.link', false, async () => { const u = location.href.split('#')[0] + '#' + hashString({ m: it.id }); try { await navigator.clipboard.writeText(u); } catch (e) { /* ignore */ } });
  card.append(acts);
  card.hidden = false;
  map.select(it._i);
  if (!noFly && db.placed[it._i]) map.flyTo(db.xs[it._i], db.ys[it._i], Math.max(map.cam.s, Math.min(3.4, maxUsefulZoom())));
  saveHash();
}
// ---------------- collected: one place that marks, unmarks and offers undo ----------------
function setFound(it, on, quiet) {
  const m = { ...S().found };
  if (on) m[it.id] = Date.now(); else delete m[it.id];
  store.set({ found: m });
  map.setState(it._i, itemState(it)); refilter();
  if (active) { drawRoute(); renderStops(); }
  if (current === it) openCard(it, true);
  renderFoundList(); if (!$('pane-routes').hidden) renderRoutes();
  if (!quiet) toast(t(on ? 'toast.found' : 'toast.unfound', { x: mtext(it).title }), t(on ? 'toast.undo' : 'toast.redo'), () => setFound(it, !on, true));
}
let toastTimer = 0;
function toast(text, actionLabel, action) {
  const box = $('toast'); clearTimeout(toastTimer);
  box.querySelector('span').textContent = text;
  const b = box.querySelector('button'); b.hidden = !action; b.textContent = actionLabel || '';
  b.onclick = () => { box.hidden = true; action && action(); };
  box.hidden = false;
  toastTimer = setTimeout(() => { box.hidden = true; }, 6000);
}
let foundList = null;
function renderFoundList() {
  const pane = $('pane-more'); if (!pane || pane.hidden) return;
  const ids = Object.keys(S().found).filter(id => db.byId.has(id)).sort((a, b) => S().found[b] - S().found[a]);
  $('foundCount').textContent = t('more.found', { n: ids.length });
  if (!foundList) foundList = new VList($('foundList'), 50, it => {
    if (!it) { const e = el('div', 'hint', t('more.foundEmpty')); e.style.padding = '12px'; return e; }
    const row = el('div', 'chk');
    const ck = el('input', 'ck'); ck.type = 'checkbox'; ck.checked = !!S().found[it.id]; ck.setAttribute('aria-label', t('more.unmark') + ': ' + mtext(it).title);
    ck.onchange = () => setFound(it, ck.checked);
    const mid = el('div'); const tt = el('div', 't', mtext(it).title); tt.onclick = () => openCard(it);
    const when = S().found[it.id] ? new Date(S().found[it.id]).toLocaleString(getLang() === 'zh' ? 'zh-CN' : getLang(), { dateStyle: 'short', timeStyle: 'short' }) : '';
    mid.append(tt, el('div', 's', [t('layer.' + layerOf(it).id), when].filter(Boolean).join(' · ')));
    row.append(ck, mid); return row;
  });
  foundList.set(ids.length ? ids.map(id => db.byId.get(id)) : [null]);
}
// Reset: everything, one layer or one chapter, after showing how many marks go.
function resetTargets() {
  const scope = $('resetScope').value, f = S().found;
  let ids = Object.keys(f).filter(id => db.byId.has(id));
  if (scope === 'layer') { const li = db.layerIndex.get($('resetLayer').value); ids = ids.filter(id => inLayer(db.byId.get(id), li)); }
  if (scope === 'chapter') { const ch = +$('resetChapter').value; ids = ids.filter(id => { const c = db.byId.get(id).chapter || {}; return c.from === ch || (c.from == null && c.to === ch); }); }
  return ids;
}
function setupReset() {
  const sel = $('resetLayer'); sel.replaceChildren(...db.layers.map(L => { const o = el('option', null, t('layer.' + L.id)); o.value = L.id; return o; }));
  const chs = $('resetChapter'); chs.replaceChildren(...CONFIG.chapters.map(c => { const o = el('option', null, t('chapter.n', { n: c })); o.value = c; return o; }));
  const sync = () => { sel.hidden = $('resetScope').value !== 'layer'; chs.hidden = $('resetScope').value !== 'chapter'; $('resetNote').hidden = $('resetScope').value !== 'chapter'; $('resetConfirm').hidden = true; };
  $('resetScope').onchange = sync; sel.onchange = sync; chs.onchange = sync; sync();
  $('resetGo').onclick = async () => {
    await loadAll();
    const n = resetTargets().length, box = $('resetConfirm');
    box.replaceChildren(); box.hidden = false;
    if (!n) { box.append(el('p', 'hint', t('reset.none'))); return; }
    box.append(el('p', null, t('reset.confirm', { n })));
    const row = el('div', 'row');
    const ex = el('button', 'btn', t('reset.export')); ex.onclick = () => showIO(store.exportJSON(), 'more.exported');
    const yes = el('button', 'btn hot', t('reset.yes')); yes.onclick = () => {
      const ids = resetTargets(), m = { ...S().found }; for (const id of ids) delete m[id];
      store.set({ found: m }); refilter(); if (active) { drawRoute(); renderStops(); } renderFoundList();
      box.replaceChildren(el('p', 'hint', t('reset.done', { n: ids.length })));
    };
    const no = el('button', 'ghost', t('reset.no')); no.onclick = () => { box.hidden = true; };
    row.append(ex, yes, no); box.append(row);
  };
}
function closeCard() { current = null; $('card').hidden = true; map.select(-1); saveHash(); }

// ---------------- chapter warnings & checklist ----------------
function chapterInfo(ch) {
  const c = db.chapters; if (!c) return null;
  const list = c.chapters || c;
  return Array.isArray(list) ? list.find(x => (x.n ?? x.number ?? x.chapter) === ch) : null;
}
function ponrText(ci) {
  if (!ci) return null;
  const p = ci.ponr;
  if (!p) return null;
  if (typeof p === 'string') return { mission: p };
  const lang = getLang(), pick = o => (o && typeof o === 'object') ? (o[lang] || o.en || '') : (o || '');
  const mission = missionName(typeof p.mission === 'object' ? pick(p.mission.value || p.mission) : (p.mission || ''), lang);
  return { mission, note: pick(p.trigger), locks: Array.isArray(p.locks) ? p.locks.map(pick).filter(Boolean) : [] };
}
function updatePonr() {
  const ch = S().chapter, box = $('ponr');
  const p = ponrText(chapterInfo(ch));
  const left = db.items.filter(it => losesThisChapter(it, ch) && !S().found[it.id] && ['now', 'mission', 'locked'].includes(stage(it).state)).length;
  if (!p && !left) { box.hidden = true; return; }
  box.replaceChildren();
  const b = el('b', null, p && p.mission ? t('ponr.title', { m: p.mission }) : t('ponr.titleNo'));
  box.append(b, el('div', null, t('ponr.left', { n: left })));
  const go = el('button', 'btn', t('ponr.open')); go.onclick = () => showTab('check'); box.append(go);
  box.hidden = false;
}
function renderChecklist() {
  const pane = $('pane-check'); if (pane.hidden) return;
  const ch = S().chapter;
  const p = ponrText(chapterInfo(ch));
  const head = $('checkHead'); head.replaceChildren(el('h3', 'sub', t('check.title', { n: ch })), el('p', 'hint', p && p.mission ? t('check.hint', { m: p.mission }) : t('check.hintNo')));
  if (p && p.note) head.append(el('p', 'hint', p.note));
  if (p && p.locks && p.locks.length) { const ul = el('ul', 'hint'); ul.style.paddingLeft = '18px'; for (const x of p.locks) ul.append(el('li', null, x)); head.append(el('div', 'lay', t('check.locks')), ul); }
  head.append(missionReminders(ch));
  const items = db.items.filter(it => losesThisChapter(it, ch)).sort((a, b) => (S().found[a.id] ? 1 : 0) - (S().found[b.id] ? 1 : 0) || (a._layer - b._layer) || mtext(a).title.localeCompare(mtext(b).title));
  if (!checkList) checkList = new VList($('checkList'), 50, (it) => {
    if (!it) { const e = el('div', 'hint', t('check.empty')); e.style.padding = '12px'; return e; }
    const row = el('div', 'chk' + (S().found[it.id] ? ' done' : ''));
    const ck = el('input', 'ck'); ck.type = 'checkbox'; ck.checked = !!S().found[it.id]; ck.id = 'ck-' + it.id; ck.setAttribute('aria-label', mtext(it).title);
    ck.onchange = () => setFound(it, ck.checked);
    const mid = el('div'); const tt = el('div', 't', mtext(it).title); tt.onclick = () => openCard(it);
    mid.append(tt, el('div', 's', [deadlineText(it), t('layer.' + layerOf(it).id), mtext(it).where].filter(Boolean).join(' · ')));
    row.append(ck, mid); return row;
  });
  checkList.set(items.length ? items : [null]);
}
// "Don't miss during missions": for each story mission still ahead, what exists only inside it,
// and what is timed right after it.
function missionReminders(ch) {
  const box = el('div', 'remind'), list = chapterMissions(ch), last = lastDone(), li = last ? list.indexOf(last) : -1;
  box.append(el('h3', 'sub', t('remind.title')));
  let any = false;
  list.forEach((m, i) => {
    if (i <= li) return;
    const during = db.items.filter(it => it.stage && it.stage.during === m && !S().found[it.id]);
    const after = db.items.filter(it => it.stage && it.stage.after === m && it.missable && !S().found[it.id]);
    if (!during.length && !after.length) return;
    any = true;
    const sec = el('div', 'rm'); sec.append(el('b', null, mName(m)));
    const ul = el('ul');
    const row = (it, k) => {
      const li2 = el('li'); const a = el('a', null, mtext(it).title); a.href = '#'; a.onclick = e => { e.preventDefault(); openCard(it); };
      const tx = mtext(it); li2.append(el('span', 'k', t(k) + ' '), a, el('span', null, tx.how ? ' — ' + tx.how : ''));
      ul.append(li2);
    };
    during.forEach(it => row(it, 'remind.during')); after.forEach(it => row(it, 'remind.after'));
    sec.append(ul); box.append(sec);
  });
  if (!any) box.append(el('p', 'hint', t('remind.none')));
  return box;
}
function renderProgress() {
  const box = $('progress'); if ($('pane-more').hidden) return;
  box.replaceChildren();
  for (const L of db.layers) {
    const its = db.items.filter(it => inLayer(it, db.layerIndex.get(L.id)));
    if (!its.length) continue;
    const f = its.filter(it => S().found[it.id]).length;
    const r = el('div', 'prow'); const bar = el('div', 'bar'); const i = el('i'); i.style.width = (f / its.length * 100) + '%'; bar.append(i);
    r.append(el('span', null, t('layer.' + L.id)), el('span', 'num', `${f} / ${its.length}`), bar); box.append(r);
  }
  const st = map.stats();
  $('perf').textContent = t('perf.line', { n: db.items.length, p50: st.p50.toFixed(1), p95: st.p95.toFixed(1) });
}

// ---------------- routes ----------------
const ROUTE_LAYERS = ['unique-weapons', 'cards', 'kenton', 'flamingos', 'waink', 'street-art', 'packages', 'collectibles', 'secrets', 'animals', 'vehicles', 'missables'];
const REGION_LAYERS = ['unique-weapons', 'cards', 'kenton', 'flamingos', 'waink', 'street-art', 'packages', 'collectibles', 'secrets', 'missables'];
// Chapter 1 region: the Leonida Keys, Key Lento and the Hamlet / Pelican Valley marshes.
const CH1_AREAS = new Set(['key-lento', 'jasons-house', 'permit-keys', 'riquezas-keys', 'goose-key', 'mile-zero-air-station', 'southwind', 'maroon-key', 'abismo-key', 'corsair-key', 'shoreless-keys', 'shoeless-keys', 'gambit-bay', 'hamlet', 'th-power-station', 'turtle-head-power-station', 'pelican-valley', 'cottonmouth-lake', 'wetman-bay', 'watson-bay', 'grassrivers', 'gullet-marsh', 'southpoint-airfield', 'leonida-straits', 'pelican-river', 'gloriana-key']);
const inCh1Region = it => CH1_AREAS.has(it.area) || it.county === 'mariana';
// In a route: only what can be taken in free roam at this point of the story (never items
// that exist only inside a story mission, nor what opens after a mission still ahead).
function routeOk(it) { return db.placed[it._i] && stage(it).state === 'now' && !(S().chapter === 1 && it.kind === 'money'); }
function routeCandidates() {
  const ch = S().chapter, out = [];
  const ok = routeOk;
  const lose = db.items.filter(it => ok(it) && losesThisChapter(it, ch));
  if (lose.length) out.push({ id: `lose-${ch}`, group: 'chapter', name: t('route.lose', { n: ch }), ids: lose.map(i => i.id), icon: db.layers[db.layerIndex.get('missables')] });
  if (ch === 1) {
    const region = db.items.filter(it => ok(it) && inCh1Region(it) && REGION_LAYERS.includes(layerOf(it).id));
    if (region.length) out.push({ id: 'ch1-region', group: 'chapter', name: t('route.ch1region'), ids: region.map(i => i.id), icon: db.layers[db.layerIndex.get('unique-weapons')] });
    const guns = db.items.filter(it => ok(it) && layerOf(it).id === 'unique-weapons' && (it.ch1Reachable === true || (it.ch1Reachable !== false && inCh1Region(it))));
    if (guns.length) out.push({ id: 'ch1-guns', group: 'chapter', name: t('route.ch1guns'), ids: guns.map(i => i.id), icon: db.layers[db.layerIndex.get('unique-weapons')] });
  }
  for (const lid of ROUTE_LAYERS) {
    const L = db.layers[db.layerIndex.get(lid)]; if (!L) continue;
    const by = new Map();
    for (const it of db.items) if (it._layer === db.layerIndex.get(lid) && ok(it)) { const k = it.county || 'unknown'; if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
    for (const [county, list] of by) if (list.length >= 2 && county !== 'unknown') out.push({ id: `${lid}~${county}`, group: lid, name: t('route.layerCounty', { l: t('layer.' + lid), c: areaName(county, getLang()) }), ids: list.map(i => i.id), icon: L });
    // per district: the Chapter 1 region from 3 stops, elsewhere from 6
    const byArea = new Map();
    for (const it of db.items) if (it._layer === db.layerIndex.get(lid) && ok(it) && it._anchor === 'area' && it.area) { if (!byArea.has(it.area)) byArea.set(it.area, []); byArea.get(it.area).push(it); }
    for (const [area, list] of byArea) {
      const need = CH1_AREAS.has(area) ? 3 : 6;
      if (list.length >= need && list.length < (by.get(list[0].county) || []).length) out.push({ id: `${lid}@${area}`, group: lid, name: t('route.layerCounty', { l: t('layer.' + lid), c: areaName(area, getLang()) }), ids: list.map(i => i.id), icon: L, ch1: CH1_AREAS.has(area) });
    }
  }
  const my = S().routes.my;
  if (my && my.ids.length) out.unshift({ id: 'my', group: 'mine', name: t('route.mine'), ids: my.ids, icon: db.layers[0] });
  return out;
}
function renderRoutes() {
  if ($('pane-routes').hidden) return;
  const box = $('routeList'); box.replaceChildren();
  // where the player is, and what the routes leave out for that reason
  const ch = S().chapter, last = lastDone();
  let nm = 0, nl = 0;
  for (const it of db.items) { const s = stage(it).state; if (s === 'mission') nm++; else if (s === 'locked') nl++; }
  $('routeStage').textContent = [last ? t('stage.where', { n: ch, m: mName(last) }) : t('stage.whereStart', { n: ch }), nm || nl ? t('stage.excluded', { n: nm, k: nl }) : ''].filter(Boolean).join(' ');
  let group = '';
  for (const r of routeCandidates()) {
    if (r.group !== group) { group = r.group; box.append(el('div', 'rgroup', t('rgroup.' + (['chapter', 'mine'].includes(group) ? group : 'layer'), { l: t('layer.' + group) }))); }
    const b = el('button', 'rcard'); b.type = 'button';
    const img = el('img'); img.src = icon(r.icon); img.alt = '';
    const left = r.ids.filter(id => !S().found[id]).length;
    const mid = el('div'); mid.append(el('b', null, r.name), el('small', null, t('route.count', { n: r.ids.length, left })));
    b.append(img, mid, el('span', 'num', '›'));
    b.onclick = () => activateRoute(r.id);
    box.append(b);
  }
  if (!box.children.length) box.append(el('p', 'hint', t('route.none')));
  if (S().activeRoute) renderStops();
}
let active = null;
function activateRoute(id, keepOrder) {
  const cand = routeCandidates().find(r => r.id === id);
  const saved = S().routes[id];
  if (!cand && !saved) return;
  active = { id, name: cand ? cand.name : saved.name, ids: (keepOrder && saved ? saved.ids : cand ? cand.ids : saved.ids).filter(x => db.byId.has(x) && (id === 'my' || routeOk(db.byId.get(x)))) };
  $('routeActive').hidden = false; $('routeName').textContent = active.name;
  if (!(keepOrder && saved)) replan(true); else { store.set({ activeRoute: id }, true); replan(true, true); }
  showTabIfHidden();
}
function showTabIfHidden() { if ($('pane-routes').hidden) showTab('routes'); }
// Visiting order by travel time along roads (car, or car + boat), computed in a worker.
// keep = only lay the legs for the current order (after a manual reorder or a reload).
let roadRes = null, planSeq = 0;
async function replan(silent, keep) {
  if (!active) return;
  const items = active.ids.map(id => db.byId.get(id)).filter(it => it && db.placed[it._i]);
  const pts = items.map(it => [db.xs[it._i], db.ys[it._i]]);
  const st = startPoint(), mode = S().transport === 'boat' ? 'boat' : 'car', my = ++planSeq;
  roadRes = null;
  if (router.ready && items.length) {
    $('routeInfo').textContent = t('route.computing');
    try {
      const res = await router.plan(pts, st, mode, p => { if (my === planSeq) $('routeInfo').textContent = t('route.computingP', { p: Math.round(p * 100) }); }, keep);
      if (my !== planSeq || res.error) throw new Error(res.error || 'stale');
      active.ids = res.order.map(k => items[k].id);
      roadRes = { ids: active.ids.slice(), legs: res.legs, stops: res.order.map(k => res.stops[k]), km: res.km, mode };
    } catch (e) { if (my !== planSeq) return; }
  }
  if (!roadRes && !keep) active.ids = planRoute(pts, st).map(k => items[k].id);
  store.set({ routes: { ...S().routes, [active.id]: { name: active.name, ids: active.ids } }, activeRoute: active.id }, true);
  drawRoute(); renderStops();
  if (!silent) saveHash();
}
// Where a route starts: the point picked on the map, else Jason's house for chapter 1 routes.
function startPoint() {
  if (S().start) return [S().start[0] * CONFIG.map.ref.w, S().start[1] * CONFIG.map.ref.h];
  const home = db.areas.get('jasons-house');
  if (active && /^(ch1|lose-1)/.test(active.id) && home) return [home.anchor[0] * CONFIG.map.ref.w, home.anchor[1] * CONFIG.map.ref.h];
  return null;
}
function drawRoute() {
  if (!active) return;
  const its = active.ids.map(id => db.byId.get(id)).filter(it => it && db.placed[it._i]);
  const st = startPoint();
  const pts = its.map(it => [db.xs[it._i], db.ys[it._i]]);
  const road = roadRes && roadRes.ids.join() === its.map(it => it.id).join() ? roadRes : null;
  map.setRoute({ pts: st ? [st, ...pts] : pts, legs: road ? road.legs : null, start: st, done: (st ? [false] : []).concat(its.map(it => !!S().found[it.id])) });
  const tr = t('tr.' + (S().transport === 'boat' ? 'boat' : 'car'));
  if (road) {
    const boat = road.stops.filter(x => !x.reach).length;
    $('routeInfo').textContent = t('route.infoRoad', { n: its.length, km: road.km.toFixed(1), tr }) + (boat ? ' ' + t('route.boatCount', { n: boat }) : '');
  } else {
    const len = routeLength(st ? [st, ...pts] : pts) / CONFIG.map.ref.w;
    $('routeInfo').textContent = t('route.info', { n: its.length, len: len.toFixed(2), tr }) + ' ' + t('route.noMask');
  }
  saveHash();
}
function renderStops() {
  if (!active) return;
  const ol = $('stops'); ol.replaceChildren();
  active.ids.forEach((id, k) => {
    const it = db.byId.get(id); if (!it) return;
    const li = el('li', 'stop' + (S().found[id] ? ' done' : ''));
    const ck = el('input', 'ck'); ck.type = 'checkbox'; ck.checked = !!S().found[id]; ck.setAttribute('aria-label', mtext(it).title);
    ck.onchange = () => setFound(it, ck.checked);
    const tt = el('div', 't', itemState(it) === 2 ? t('spoiler.title', { n: it.chapter.from }) : mtext(it).title);
    const rs = roadRes && roadRes.ids[k] === id ? roadRes.stops[k] : null;
    const note = rs ? (!rs.reach ? t('route.needBoat') : rs.off > 25 ? t('route.lastMeters', { m: rs.off }) : '') : '';
    const sg = stage(it), sn = sg.state === 'mission' ? t('stage.during', { m: mName(sg.mission) }) : sg.state === 'locked' ? t('stage.locked', { m: mName(sg.mission) }) : sg.until ? t('stage.until', { m: mName(sg.until) }) : sg.unknown ? t('stage.unknownShort') : '';
    tt.append(el('small', null, [areaName(it.area, getLang()) || areaName(it.county, getLang()), sn, note].filter(Boolean).join(' · ')));
    tt.onclick = () => openCard(it);
    const mv = el('div', 'mv');
    const btn = (txt, title, fn) => { const b = el('button', null, txt); b.title = title; b.setAttribute('aria-label', title); b.onclick = fn; mv.append(b); };
    btn('↑', t('route.up'), () => move(k, -1)); btn('↓', t('route.down'), () => move(k, 1)); btn('×', t('route.remove'), () => { active.ids.splice(k, 1); saveActive(); });
    li.append(el('span', 'n', String(k + 1)), ck, tt, mv); ol.append(li);
  });
}
function move(k, d) { const j = k + d; if (j < 0 || j >= active.ids.length) return; [active.ids[k], active.ids[j]] = [active.ids[j], active.ids[k]]; saveActive(); }
function saveActive() { store.set({ routes: { ...S().routes, [active.id]: { name: active.name, ids: active.ids } } }, true); replan(true, true); }
function addToMyRoute(it) {
  const my = S().routes.my || { name: t('route.mine'), ids: [] };
  if (!my.ids.includes(it.id)) my.ids.push(it.id);
  store.set({ routes: { ...S().routes, my: { ...my } } });
  showTab('routes'); activateRoute('my', true);
}

// ---------------- URL state ----------------
function hashString(extra = {}) {
  const c = map.cam;
  const o = { l: S().layers.join(','), ch: S().chapter, lang: getLang(), m: current ? current.id : '', r: S().activeRoute || '', v: [c.x.toFixed(0), c.y.toFixed(0), c.s.toFixed(3)].join(','), ...extra };
  return Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + encodeURIComponent(v).replace(/%2C/g, ',')).join('&');
}
function saveHash() {
  if (!map) return;
  const c = map.cam;
  writeHash({ l: S().layers.join(','), ch: S().chapter, lang: getLang(), m: current ? current.id : '', r: S().activeRoute || '', v: [c.x.toFixed(0), c.y.toFixed(0), c.s.toFixed(3)].join(',') });
}
