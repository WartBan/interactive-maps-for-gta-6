// Your own copy of the official map, read where it lies: never uploaded anywhere.
// 1) any browser: pick the tiles folder (made by tools/make_tiles.py) for this visit;
// 2) the installed Claude desktop app: read it from a folder on disk every launch.
const DEFAULT_DIR = '~/Documents/GTA6-map/tiles';

// autoOk(): whether to load the remembered folder at start (only when the player chose that kind of base)
export async function setupLocalMap(box, store, t, useLocalTiles, autoOk = () => true) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  box.replaceChildren();
  const note = el('p', 'hint');

  // folder picker (works everywhere, nothing leaves the device)
  const pick = el('label', 'btn', t('localmap.pick'));
  const inp = el('input'); inp.type = 'file'; inp.multiple = true; inp.webkitdirectory = true; inp.hidden = true; inp.id = 'mapFolder';
  pick.append(inp);
  inp.onchange = async () => {
    const files = new Map(); let root = null;
    for (const f of inp.files) {
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, '/');
      files.set(rel, f);
      if (rel === 'meta.json' || rel.endsWith('/meta.json')) root = rel.slice(0, rel.length - 'meta.json'.length);
    }
    if (root == null) { note.textContent = t('localmap.noMeta'); return; }
    const io = {
      readText: p => (files.get(p) ? files.get(p).text() : Promise.reject(new Error(p))),
      urlFor: p => (files.get(p) ? Promise.resolve(URL.createObjectURL(files.get(p))) : Promise.reject(new Error(p)))
    };
    try { await useLocalTiles(root + 'meta.json', io, 'picked-tiles'); note.textContent = t('localmap.ok'); }
    catch (e) { note.textContent = t('localmap.fail'); }
  };
  const row = el('div', 'row'); row.append(pick); box.append(row);

  // desktop app: a folder on disk, remembered
  const desktop = window.claude && window.claude.use ? await window.claude.use('desktop').catch(() => null) : null;
  if (desktop && desktop.fs) {
    const lab = el('label', 'sel'); lab.style.marginTop = '8px';
    const path = el('input'); path.id = 'mapDir'; path.value = store.s.mapDir || DEFAULT_DIR; path.style.width = '100%';
    path.className = 'gcpath'; path.setAttribute('aria-label', t('localmap.dir'));
    lab.append(el('span', null, t('localmap.dir')), path);
    const go = el('button', 'btn hot', t('localmap.connect'));
    const r2 = el('div', 'row'); r2.append(go);
    box.append(lab, r2);
    const load = async () => {
      const dir = path.value.trim().replace(/\\/g, '/').replace(/\/?$/, '/');
      const io = {
        readText: p => desktop.fs.readFile(p, 'utf8'),
        urlFor: async p => URL.createObjectURL(new Blob([await desktop.fs.readFile(p)], { type: 'image/jpeg' }))
      };
      try { await useLocalTiles(dir + 'meta.json', io, 'desktop-tiles'); store.set({ mapDir: path.value.trim() }, true); note.textContent = t('localmap.ok'); }
      catch (e) { note.textContent = t('localmap.fail') + ' ' + String(e.message || e).slice(0, 120); }
    };
    go.onclick = async () => {
      const st = await desktop.permissions.request(['full-access']).catch(() => ({}));
      if (st['full-access'] === 'granted') load(); else note.textContent = t('localmap.denied');
    };
    const st = await desktop.permissions.state('full-access').catch(() => 'unavailable');
    if (st === 'granted' && store.s.mapDir && autoOk()) load();
  }
  box.append(note);
}
