// Écran Réglages : catégories, recherche, profils, et effets sur la page (variables et classes CSS).
import { CATS, SETTINGS, BY_ID, PRESETS, LEVELS, THEMES, opt, tone, changedOpt, cleanValue, encodeOpt, decodeOpt, searchOpt, showValue } from './settings.js';
import { t as tr } from './i18n.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const XHAIR = { white: '#ffffff', green: '#4dff6a', cyan: '#45f0ff', yellow: '#ffe94a', pink: '#ff6ad5' };
const LENS = { black: 'rgba(0, 0, 0, .85)', red: 'rgba(255, 40, 40, .9)', green: 'rgba(70, 255, 110, .9)' };
const FILTERS = { none: '', noir: 'grayscale(1) contrast(1.15)', sepia: 'sepia(.65) contrast(1.05)', virus: 'sepia(.55) hue-rotate(52deg) saturate(1.5)', cold: 'sepia(.35) hue-rotate(170deg) saturate(1.25)' };
const TINTS = { film: 'contrast(1.12) sepia(.08) hue-rotate(-8deg)', none: '', night: 'sepia(.4) hue-rotate(175deg) brightness(.6)', green: 'grayscale(1) sepia(1) hue-rotate(60deg) saturate(2.6) contrast(1.15)' };
// Réglages « afficher ou non » : une classe no-<id> sur la page (css/style.css).
const HIDE = ['mapOn', 'hpNum', 'xpBar', 'playerTag', 'mission', 'topBar', 'killfeed', 'bossBar', 'teamBox', 'hints', 'hitMark', 'targetLabel', 'xOutline', 'xKick', 'xHot', 'blur', 'chatShow', 'lowFx', 'homeFx'];
const ON = ['lefty', 'bold', 'contrastUi', 'calm', 'stream'];

export function applyPage() {
  const root = document.documentElement, body = document.body, v = (k, x) => root.style.setProperty(`--${k}`, x);
  root.style.fontSize = `${opt.text}%`;
  v('toxic', THEMES[opt.theme]); v('hp', tone('good')); v('danger', tone('bad')); v('gold', tone('warn'));
  v('hud-scale', opt.hudScale / 100); v('hud-opacity', opt.hudOpacity / 100);
  v('map-scale', opt.mapSize / 100); v('map-opacity', opt.mapOpacity / 100);
  v('joy-scale', opt.joySize / 100); v('joy-opacity', opt.joyOpacity / 100);
  v('fire-scale', opt.fireSize / 100); v('btn-scale', opt.btnSize / 100); v('btn-opacity', opt.btnOpacity / 100);
  v('ammo-scale', opt.ammoSize / 100); v('dmg-scale', opt.dmgSize / 100); v('hit-scale', opt.hitSize / 100);
  v('x-color', XHAIR[opt.xColor]); v('x-size', opt.xSize / 100); v('x-thick', `${opt.xThick}px`); v('x-gap', `${opt.xGap}px`); v('x-opacity', opt.xOpacity / 100);
  v('lens', LENS[opt.scopeColor]); v('lens-mask', opt.scopeMask / 100);
  v('grain', 0.09 * opt.grain / 100); v('vig', opt.vignette / 100); v('flash', opt.flashPow / 100);
  // Filtre seulement s'il sert : il coûte un peu d'images par seconde.
  const f = [opt.contrast !== 100 && `contrast(${opt.contrast / 100})`, opt.sat !== 100 && `saturate(${opt.sat / 100})`, FILTERS[opt.filter]].filter(Boolean).join(' ');
  v('view-filter', f || 'none');
  v('cam-filter', `brightness(${opt.camLight / 100}) saturate(${opt.camSat / 100}) ${TINTS[opt.camTint]}`);
  for (const k of HIDE) body.classList.toggle(`no-${k}`, !opt[k]);
  body.classList.toggle('is-gunAmmo', opt.ammoShow === 'gun' && opt.gunShow);
  for (const k of ON) body.classList.toggle(`is-${k}`, opt[k]);
  for (const k of ['full', 'cross', 'dot', 'circle', 'none']) body.classList.toggle(`x-${k}`, opt.xStyle === k);
}

const XH = '<span></span><span></span><span></span><span></span><i></i>';
const ICONS = {
  home: 'M4 6h16M4 12h10M4 18h13', ctl: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3', aim: 'M12 2v5M12 17v5M2 12h5M17 12h5M12 6a6 6 0 100 12 6 6 0 000-12',
  hud: 'M3 5h18v14H3zM6 15h5M6 8h3M16 8h2', gfx: 'M12 3a9 9 0 100 18V3M12 3a9 9 0 010 18', snd: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M18.5 6a8 8 0 010 12', acc: 'M12 5.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3M4 8l8 1.5L20 8M12 9.5V14M12 14l-4 7M12 14l4 7',
  cam: 'M4 7h4l2-2h4l2 2h4v12H4zM12 10a3 3 0 100 6 3 3 0 000-6', game: 'M7 8h10a4 4 0 014 4v2a3 3 0 01-5 2H8a3 3 0 01-5-2v-2a4 4 0 014-4M8 11v3M6.5 12.5h3M16 12h.01', rules: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4',
};
const pct = (s, v) => Math.round((v - s.min) / (s.max - s.min) * 100);
const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[k]}"/></svg>`;

/**
 * Pose l'écran dans `box`. o : { change(ids) après chaque modification, cats : catégories montrées,
 * note : { catégorie: texte }, tail : élément de la page montré sous les profils }
 */
export function mountSettings(box, o) {
  const cats = ['home', ...(o.cats || Object.keys(CATS))];
  let cur = 'home', q = '', armed = 0;
  box.innerHTML = `<div class="set-find"><input type="search" class="set-q" placeholder="Chercher un réglage" aria-label="Chercher un réglage" autocomplete="off" spellcheck="false" enterkeyhint="search"></div>
    <nav class="set-nav" aria-label="Catégories">${cats.map((c) => `<button type="button" data-c="${c}">${icon(c)}<span>${c === 'home' ? 'Profils' : CATS[c]}</span><em></em></button>`).join('')}</nav>
    <div class="set-list" tabindex="-1"></div>`;
  const list = box.querySelector('.set-list'), find = box.querySelector('.set-q');

  const control = (s) => {
    const v = opt[s.id];
    if (s.type === 'bool') return `<button type="button" class="sw" role="switch" aria-checked="${v}" aria-label="${esc(s.name)}" data-k="${s.id}"><i></i></button>`;
    if (s.type === 'num') return `<div class="set-num"><button type="button" data-step="-1" data-k="${s.id}" aria-label="Moins">−</button><input type="range" style="--p:${pct(s, v)}%" min="${s.min}" max="${s.max}" step="${s.step}" value="${v}" data-k="${s.id}" aria-label="${esc(s.name)}"><button type="button" data-step="1" data-k="${s.id}" aria-label="Plus">+</button></div>`;
    return `<div class="ctl-seg" role="group" aria-label="${esc(s.name)}">${Object.entries(s.values).sort((a, b) => (s.def === '0' || s.id === 'rBoss' || s.id === 'camRes' ? a[0] - b[0] : 0)).map(([k, n]) => `<button type="button" data-k="${s.id}" data-v="${k}" class="${k === v ? 'on' : ''}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`;
  };
  const row = (s) => `<div class="set-row t-${s.type} ${opt[s.id] !== s.def ? 'mod' : ''}" data-id="${s.id}">
      <div class="set-name"><span>${s.name}</span>${s.type === 'num' ? `<b>${showValue(s, opt[s.id])}</b>` : ''}<button type="button" class="undo" data-undo="${s.id}" aria-label="Valeur d'origine">↺</button></div>
      ${control(s)}${s.hint ? `<small>${s.hint}</small>` : ''}</div>`;
  const preview = () => `<div class="set-preview" aria-hidden="true"><div class="xh">${XH}</div><div class="xh hot on-target">${XH}</div></div>`;
  const levels = () => `<div class="set-row"><div class="set-name"><span>Niveau d'image</span></div><div class="ctl-seg" role="group" aria-label="Niveau d'image">${Object.entries(LEVELS).map(([k, p]) => { const on = Object.entries(p.set).every(([id, v]) => opt[id] === v); return `<button type="button" data-level="${k}" class="${on ? 'on' : ''}" aria-pressed="${on}">${p.name}</button>`; }).join('')}</div></div>`;
  const home = () => `<h3>Profils</h3><p class="note">Un profil change plusieurs réglages d'un coup. Tu peux ensuite tout ajuster.</p>
      <div class="set-presets">${Object.entries(PRESETS).map(([k, p]) => `<button type="button" data-preset="${k}" class="${Object.entries(p.set).every(([id, v]) => opt[id] === v) ? 'on' : ''}"><b>${p.name}</b><small>${p.hint}</small></button>`).join('')}</div>
      <h3>Mes réglages</h3><p class="note set-count">${`${Object.keys(changedOpt()).length} réglages modifiés sur ${SETTINGS.length}.`}</p>
      <div class="set-share"><button type="button" class="btn" data-act="copy">Copier mes réglages</button><button type="button" class="btn" data-act="paste">Coller des réglages</button><button type="button" class="btn danger" data-act="reset">Tout remettre à zéro</button></div>
      <p class="note set-msg" role="status"></p>`;

  function count() {
    const ch = changedOpt();
    for (const b of box.querySelectorAll('.set-nav button')) {
      const n = SETTINGS.filter((s) => s.cat === b.dataset.c && s.id in ch).length;
      b.querySelector('em').textContent = n || ''; b.classList.toggle('on', !q && b.dataset.c === cur); b.setAttribute('aria-current', !q && b.dataset.c === cur);
    }
  }
  // Bloc fixe de la page (langue, tutoriel, installation), montré au bas des profils.
  const tail = o.tail;
  function draw() {
    if (tail) { box.append(tail); tail.classList.add('hidden'); }
    if (q) {
      const hits = searchOpt(q, tr).filter((s) => cats.includes(s.cat));
      list.innerHTML = hits.length ? hits.map((s, i) => `${i === 0 || hits[i - 1].cat !== s.cat ? `<h3>${CATS[s.cat]}</h3>` : ''}${row(s)}`).join('') : '<p class="note">Aucun réglage trouvé.</p>';
    } else if (cur === 'home') list.innerHTML = home();
    else list.innerHTML = `<h3>${CATS[cur]}</h3>${o.note?.[cur] ? `<p class="note">${o.note[cur]}</p>` : ''}${cur === 'aim' ? preview() : ''}${cur === 'gfx' ? levels() : ''}${SETTINGS.filter((s) => s.cat === cur).map(row).join('')}
      <button type="button" class="link" data-act="resetcat">Remettre cette page à zéro</button>`;
    if (tail && !q && cur === 'home') { list.append(tail); tail.classList.remove('hidden'); }
    count();
  }
  // Une ligne change sans redessiner la liste : le curseur garde le doigt.
  function sync(id) {
    const s = BY_ID[id], v = opt[id];
    for (const el of list.querySelectorAll(`.set-row[data-id="${id}"]`)) {
      el.classList.toggle('mod', v !== s.def);
      const n = el.querySelector('.set-name b'); if (n) n.textContent = showValue(s, v);
      const r = el.querySelector('input[type=range]'); if (r) { if (+r.value !== v) r.value = v; r.style.setProperty('--p', `${pct(s, v)}%`); }
      el.querySelector('.sw')?.setAttribute('aria-checked', v);
      for (const b of el.querySelectorAll('.ctl-seg button')) { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    }
    count();
  }
  function set(values) {
    const ids = [];
    for (const [id, v] of Object.entries(values)) { const s = BY_ID[id]; if (!s) continue; const x = cleanValue(s, v); if (x !== opt[id]) { opt[id] = x; ids.push(id); } }
    if (ids.length) o.change(ids);
    ids.forEach(sync);
  }
  const say = (m) => { const p = list.querySelector('.set-msg'); if (p) p.textContent = m; };

  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || !box.contains(b)) return;
    const d = b.dataset;
    if (d.c) { cur = d.c; q = ''; find.value = ''; draw(); list.scrollTop = 0; b.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    else if (d.undo) set({ [d.undo]: BY_ID[d.undo].def });
    else if (d.v !== undefined && d.k) set({ [d.k]: d.v });
    else if (d.step) set({ [d.k]: opt[d.k] + +d.step * BY_ID[d.k].step });
    else if (b.classList.contains('sw')) set({ [d.k]: !opt[d.k] });
    else if (d.level) { set(LEVELS[d.level].set); draw(); }
    else if (d.preset) { set(PRESETS[d.preset].set); draw(); say(`Profil « ${PRESETS[d.preset].name} » appliqué.`); }
    else if (d.act === 'resetcat') { set(Object.fromEntries(SETTINGS.filter((s) => s.cat === cur).map((s) => [s.id, s.def]))); draw(); }
    else if (d.act === 'reset') {
      if (Date.now() - armed > 3000) { armed = Date.now(); say('Appuie encore une fois pour tout remettre à zéro.'); return; }
      armed = 0; set(Object.fromEntries(SETTINGS.map((s) => [s.id, s.def]))); draw(); say('Tous les réglages sont à leur valeur d\'origine.');
    } else if (d.act === 'copy') {
      try { await navigator.clipboard.writeText(encodeOpt()); say('Réglages copiés : colle-les dans un message.'); } catch { say('Copie impossible sur ce navigateur.'); }
    } else if (d.act === 'paste') {
      let text = ''; try { text = await navigator.clipboard.readText(); } catch { text = prompt(tr('Colle le code ici')) || ''; }
      const got = decodeOpt(text);
      if (!got) { say('Aucun code de réglages dans ce que tu as copié.'); return; }
      set({ ...Object.fromEntries(SETTINGS.map((s) => [s.id, s.def])), ...got }); draw(); say('Réglages collés.');
    }
  });
  list.addEventListener('input', (e) => { const k = e.target.dataset?.k; if (k && e.target.type === 'range') set({ [k]: +e.target.value }); });
  find.addEventListener('input', () => { q = find.value.trim(); draw(); list.scrollTop = 0; });
  draw();
  return { draw, open(c) { if (cats.includes(c)) { cur = c; q = ''; find.value = ''; draw(); list.scrollTop = 0; } }, set };
}
