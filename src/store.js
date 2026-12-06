// App state that survives visits: localStorage always; the Claude account too
// when the page runs as a Claude artifact (db capability). URL hash for sharing.
import { CONFIG } from '../config.js';

const DEFAULTS = {
  lang: null, chapter: 1, spoiler: 'blur', onlyAvail: false, hideFound: false,
  layers: ['unique-weapons', 'missables', 'cards'],
  found: {}, notHere: {}, here: {}, game: {}, moved: {},
  routes: {}, activeRoute: null, transport: 'car', start: null, baseMap: 'game',
  // last story mission finished, per chapter (the site's author is past Buck Me in chapter 1)
  lastMission: { 1: 'Buck Me' },
  overlay: { on: false, opacity: .88, through: false }, t: 0
};

export const store = {
  s: structuredClone(DEFAULTS),
  subs: new Set(),
  dref: null, writing: false, dirty: false, timer: 0,
  load() {
    try { const raw = JSON.parse(localStorage.getItem(CONFIG.storageKey) || 'null'); if (raw) this.s = { ...structuredClone(DEFAULTS), ...raw }; } catch (e) { /* storage blocked */ }
    return this.s;
  },
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  set(patch, quiet) {
    Object.assign(this.s, patch); this.s.t = Date.now();
    this.persist();
    if (!quiet) for (const f of this.subs) f(patch);
  },
  toggle(mapName, id) {
    const m = { ...this.s[mapName] };
    if (m[id]) delete m[id]; else m[id] = Date.now();
    this.set({ [mapName]: m });
    return !!m[id];
  },
  persist() {
    try { localStorage.setItem(CONFIG.storageKey, JSON.stringify(this.s)); } catch (e) { /* ignore */ }
    if (this.dref) { this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 900); }
  },
  async flush() {
    if (this.writing || !this.dirty || !this.dref) return;
    this.writing = true; this.dirty = false;
    try { await this.dref.set({ state: JSON.stringify(this.s), t: this.s.t }); this.syncNote = 'account'; }
    catch (e) { this.syncNote = 'local'; if (e && ['invalid_argument', 'revoked', 'not_granted'].includes(e.code)) this.dref = null; }
    this.writing = false;
    if (this.dirty) this.flush();
  },
  // Optional sync with the viewer's Claude account (only inside a Claude artifact).
  async connectAccount(onRemote) {
    const use = window.claude && window.claude.use;
    if (!use) return 'local';
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      const id = db && user ? await user.id() : null;
      if (!id) return 'local';
      const ref = db.doc('data/users/' + id + '/progress');
      const snap = await ref.get();
      this.dref = ref;
      const d = snap.exists ? snap.data() : null;
      if (d && typeof d.state === 'string' && (d.t || 0) > (this.s.t || 0)) {
        this.s = { ...structuredClone(DEFAULTS), ...JSON.parse(d.state) };
        try { localStorage.setItem(CONFIG.storageKey, JSON.stringify(this.s)); } catch (e) { /* ignore */ }
        onRemote && onRemote();
      } else { this.dirty = true; this.flush(); }
      return 'account';
    } catch (e) { this.dref = null; return 'local'; }
  },
  exportJSON() { return JSON.stringify({ app: 'interactive-maps-gta6', v: 1, at: new Date().toISOString(), progress: this.s }, null, 1); },
  importJSON(text) {
    const o = JSON.parse(text);
    if (!o || o.app !== 'interactive-maps-gta6' || !o.progress) throw new Error('bad file');
    this.s = { ...structuredClone(DEFAULTS), ...o.progress }; this.persist();
    for (const f of this.subs) f({ all: true });
  },
  // Corrections a player made locally ("found it here", "not here", game coords, markers moved
  // to where the item really is: [u, v] in the reference frame plus game metres),
  // exported as a JSON patch someone can attach to a GitHub issue or pull request.
  exportCorrections() {
    const { here, notHere, game, moved } = this.s;
    return JSON.stringify({ app: 'interactive-maps-gta6', kind: 'corrections', v: 2, at: new Date().toISOString(), here, notHere, game, moved }, null, 1);
  }
};

// ---- URL hash: #l=layers&ch=1&lang=ru&m=id&r=route&v=x,y,s ----
export function readHash() {
  const out = {};
  const h = location.hash.slice(1);
  if (!h.includes('=')) return out;
  for (const part of h.split('&')) {
    const [k, v = ''] = part.split('=');
    out[decodeURIComponent(k)] = decodeURIComponent(v);
  }
  return out;
}
let hashTimer = 0;
export function writeHash(obj) {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    const s = Object.entries(obj).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + encodeURIComponent(v).replace(/%2C/g, ',')).join('&');
    try { history.replaceState(null, '', '#' + s); } catch (e) { /* sandboxed frame */ }
  }, 300);
}
