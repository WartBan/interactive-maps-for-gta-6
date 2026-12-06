// Overlay over the game: only when the page runs as an installed Claude desktop app
// (desktop capability). Always-on-top transparent window, opacity, click-through,
// global hotkeys and a tray icon. Everywhere else the section explains how to get it.
const KEY_SHOW = 'Alt+Shift+M', KEY_THROUGH = 'Alt+Shift+C';

export async function setupOverlay(box, store, t) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  box.replaceChildren(el('div', null, t('overlay.checking')));
  const use = window.claude && window.claude.use;
  if (!use) { box.replaceChildren(el('div', null, t('overlay.web'))); return; }
  let desktop = null;
  try { desktop = await window.claude.use('desktop'); } catch (e) { desktop = null; }
  if (!desktop || !desktop.window) {
    box.replaceChildren(el('div', null, t('overlay.install')));
    const state = desktop?.install ? await desktop.install.state().catch(() => 'unavailable') : 'unavailable';
    if (state === 'available' || (state === 'installed' && desktop.install.open)) {
      const b = el('button', 'btn hot', t(state === 'installed' ? 'overlay.openApp' : 'overlay.installBtn'));
      b.onclick = () => (state === 'installed' ? desktop.install.open() : desktop.install.request()).catch(() => {});
      const row = el('div', 'row'); row.append(b); box.append(row);
    }
    return;
  }

  // ---- inside the installed app window ----
  const o = () => store.s.overlay;
  desktop.app.dock.setIcon(drawIcon()).catch(() => {});
  const opts = o().on ? { frame: false, transparent: true, alwaysOnTop: true } : {};
  desktop.window.setOptions(opts).catch(() => {});
  document.body.classList.toggle('overlay', !!o().on);
  if (o().on) document.querySelector('.brand')?.classList.add('drag');
  for (const c of document.querySelectorAll('.brand select, .brand button')) c.classList.add('nodrag');
  const applyOpacity = () => { document.getElementById('app').style.opacity = o().on ? o().opacity : 1; };
  applyOpacity();

  let through = false;
  const setThrough = async v => {
    through = v;
    try { await desktop.window.setIgnoreMouseEvents(v, { forward: true }); } catch (e) { through = false; }
    note.textContent = through ? t('overlay.throughOn', { k: KEY_THROUGH }) : '';
  };
  const toggleShow = async () => { if (document.visibilityState === 'visible' && document.hasFocus()) await desktop.window.hide().catch(() => {}); else await desktop.window.show().catch(() => {}); };

  box.replaceChildren();
  const on = el('label', 'sw'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!o().on; cb.id = 'ovOn';
  on.append(cb, el('span', null, t('overlay.mode'))); box.append(on);
  cb.onchange = () => {
    store.set({ overlay: { ...o(), on: cb.checked } });
    desktop.window.setOptions(cb.checked ? { frame: false, transparent: true, alwaysOnTop: true } : {}).catch(() => {});
  };
  const op = el('label', 'sel'); const rng = el('input'); rng.type = 'range'; rng.min = .25; rng.max = 1; rng.step = .05; rng.value = o().opacity; rng.id = 'ovOp';
  op.append(el('span', null, t('overlay.opacity')), rng); box.append(op);
  rng.oninput = () => { store.set({ overlay: { ...o(), opacity: +rng.value } }, true); applyOpacity(); };
  const row = el('div', 'row');
  const tb = el('button', 'btn', t('overlay.through')); tb.onclick = () => setThrough(!through);
  const kb = el('button', 'btn', t('overlay.keys'));
  row.append(tb, kb); box.append(row);
  const note = el('p', 'hint'); box.append(note);
  box.append(el('p', 'hint', t('overlay.keysHelp', { show: KEY_SHOW, through: KEY_THROUGH })));

  const register = async () => {
    try {
      await desktop.globalShortcut.register(KEY_SHOW, toggleShow);
      await desktop.globalShortcut.register(KEY_THROUGH, () => setThrough(!through));
      kb.hidden = true;
    } catch (e) { note.textContent = t('overlay.keysFail'); }
    desktop.tray.set({
      icon: drawIcon(32), iconIsTemplate: false, toolTip: 'Interactive Maps for GTA 6',
      menu: [
        { label: t('overlay.trayShow'), click: () => toggleShow() },
        { label: t('overlay.through'), click: () => setThrough(!through) }
      ]
    }).catch(() => {});
  };
  kb.onclick = async () => { await desktop.permissions.request(['shortcuts', 'menu-bar']).catch(() => {}); register(); };
  const st = await desktop.permissions.state().catch(() => ({}));
  if (st.shortcuts === 'granted') register();
}

function drawIcon(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), s = size;
  const bg = x.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#2a1250'); bg.addColorStop(1, '#140a26');
  x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, s, s, s * .2); x.fill();
  const g = x.createLinearGradient(0, s * .2, 0, s * .8); g.addColorStop(0, '#ffd166'); g.addColorStop(.55, '#ff8a3d'); g.addColorStop(1, '#ff4fa3');
  x.fillStyle = g; x.beginPath(); x.arc(s / 2, s * .48, s * .3, 0, 7); x.fill();
  x.fillStyle = '#140a26';
  for (let i = 0; i < 3; i++) x.fillRect(s * (.18 + i * .05), s * (.53 + i * .08), s * (.64 - i * .1), s * .035);
  x.strokeStyle = '#2ee6d6'; x.lineWidth = s * .04;
  x.beginPath(); x.arc(s * .72, s * .3, s * .09, 0, 7); x.stroke();
  x.beginPath(); x.moveTo(s * .72, s * .39); x.lineTo(s * .72, s * .48); x.stroke();
  return c.toDataURL('image/png');
}
