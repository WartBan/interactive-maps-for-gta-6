// UI strings per language, loaded on demand. Marker texts live inside the data
// files (text.<lang>), with English, then Russian, as the fallback.
import { CONFIG } from '../config.js';

let dict = {}, fallback = {}, lang = 'en';
const loaded = {};

async function fetchLang(l) {
  if (!loaded[l]) loaded[l] = fetch(`i18n/${l}.json`).then(r => r.json()).catch(() => ({}));
  return loaded[l];
}

export function pickLang(wanted) {
  const ok = CONFIG.languages;
  if (wanted && ok.includes(wanted)) return wanted;
  for (const l of navigator.languages || [navigator.language || 'en']) {
    const short = String(l).slice(0, 2).toLowerCase();
    if (ok.includes(short)) return short;
  }
  return CONFIG.defaultLang;
}

export async function setLang(l) {
  lang = l;
  [dict, fallback] = await Promise.all([fetchLang(l), fetchLang('en')]);
  document.documentElement.lang = l === 'zh' ? 'zh-Hans' : l;
  return l;
}

export function getLang() { return lang; }

// Plural forms in strings: {n:one|few|many} (forms in Intl.PluralRules order one, few, many, other).
const ORDER = ['one', 'two', 'few', 'many', 'other'];
export function t(key, vars) {
  let s = dict[key] ?? fallback[key] ?? key;
  if (vars) {
    s = s.replace(/\{(\w+):([^}]+)\}/g, (_, k, forms) => {
      const f = forms.split('|'), n = Number(vars[k]);
      const cats = new Intl.PluralRules(lang === 'zh' ? 'zh' : lang).resolvedOptions().pluralCategories.sort((p, q) => ORDER.indexOf(p) - ORDER.indexOf(q));
      const i = cats.indexOf(new Intl.PluralRules(lang === 'zh' ? 'zh' : lang).select(n));
      return f[Math.min(i < 0 ? f.length - 1 : i, f.length - 1)];
    });
    s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }
  return s;
}

// Text of a marker in the current language; tells whether it fell back.
let missionResolver = k => k;
export function setMissionResolver(fn) { missionResolver = fn; }
const fillMissions = v => (typeof v === 'string' ? v.replace(/\{m:([a-z0-9-]+)\}/g, (_, k) => missionResolver(k, lang)) : v);
export function mtext(item) {
  const tx = item.text || {};
  const v = tx[lang] || tx.en || tx.ru || {};
  const out = { fallback: !tx[lang] };
  for (const [k, x] of Object.entries(v)) out[k] = fillMissions(x);
  return out;
}

export function applyStatic(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-ph]')) el.placeholder = t(el.dataset.i18nPh);
  for (const el of root.querySelectorAll('[data-i18n-title]')) { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); }
}
