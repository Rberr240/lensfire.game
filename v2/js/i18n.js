// Langues : français (textes d'origine), darija et arabe. La traduction se fait à l'affichage :
// un observateur traduit les textes ajoutés à la page. En français, rien ne tourne.
import { DICT } from './lang.js';

export const LANGS = { fr: 'Français', ary: 'الدارجة', ar: 'العربية' };
let lang = 'fr', col = -1;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Modèles avec valeurs, du plus précis (plus long) au plus court.
const PATTERNS = Object.keys(DICT).filter((k) => k.includes('{}')).sort((a, b) => b.length - a.length)
  .map((k) => [new RegExp(`^${k.split('{}').map(escRe).join('(.+?)')}$`), k]);

function one(s) {
  if (Object.hasOwn(DICT, s)) return DICT[s][col];
  for (const [re, k] of PATTERNS) {
    const m = re.exec(s); if (!m) continue;
    let i = 1;
    return DICT[k][col].replace(/\{\}/g, () => { const v = m[i++]; return one(v) ?? v; });
  }
  return null;
}
// Traduit un texte ; le rend tel quel s'il n'est pas connu.
export function t(text) {
  if (col < 0 || !text) return text;
  const s = String(text).replace(/\s+/g, ' ').trim();
  if (!s) return text;
  if (!s.includes(' · ')) return one(s) ?? text;
  return s.split(' · ').map((p) => one(p) ?? p).join(' · ');
}
export const getLang = () => lang;
export function setLang(l) { lang = Object.hasOwn(LANGS, l) ? l : 'fr'; col = { fr: -1, ary: 0, ar: 1 }[lang]; return lang; }
export function detectLang(list = []) {
  for (const l of list) { if (/^ary|^ar-MA/i.test(l)) return 'ary'; if (/^ar/i.test(l)) return 'ar'; if (/^fr/i.test(l)) return 'fr'; }
  return 'fr';
}

// ---------- Page ----------
// Jamais traduits : pseudos et messages des joueurs.
const KEEP = '#player-list b, #end-ranking b, #scores-list b, #player-tag, #dash-name, #chat-feed, #lobby-chat p:not(.muted), .lang-row, #set-lang, script, style, textarea';
const ATTRS = ['placeholder', 'aria-label', 'title'];
const seen = new WeakMap(); // nœud (ou élément) -> { clé: [origine, traduit] }
function swap(node, key, value, write) {
  let m = seen.get(node); if (!m) seen.set(node, m = {});
  const src = m[key] && m[key][1] === value ? m[key][0] : value;
  // Garde les espaces autour du texte.
  const out = t(src), full = out === src ? src : (/^\s*/.exec(src)[0] + out + /\s*$/.exec(src)[0]);
  m[key] = [src, full];
  if (full !== value) write(full);
}
function visit(root) {
  if (root.nodeType === 3) { if (root.data.trim() && !root.parentElement?.closest(KEEP)) swap(root, 'x', root.data, (v) => { root.data = v; }); return; }
  if (root.nodeType !== 1 || root.closest(KEEP)) return;
  for (const a of ATTRS) if (root.hasAttribute(a)) swap(root, a, root.getAttribute(a), (v) => root.setAttribute(a, v));
  for (const c of root.childNodes) visit(c);
}
let obs = null;
export function applyLang(l) {
  setLang(l);
  const html = document.documentElement;
  html.lang = lang; html.toggleAttribute('data-rtl', lang !== 'fr');
  obs?.disconnect();
  visit(document.body);
  if (lang === 'fr') return;
  obs ||= new MutationObserver((list) => {
    for (const m of list) { if (m.type === 'characterData') visit(m.target); else m.addedNodes.forEach(visit); }
  });
  obs.observe(document.body, { childList: true, characterData: true, subtree: true });
}
