// Lensfire : interface, boucle de jeu et HUD.

import { WEAPONS, WEAPON_ORDER, COOP_WEAPON_ORDER, WEAPON_UNLOCK, HIT_MULT, RULES, COLOR_MATCH_MAX, VERSION, MODES, TEAMS, OBJ, ZOMBIE, ITEMS, MISSIONS, BASE, levelOf, xpForLevel, DIFFICULTY, SQUADS, moveSpeed } from './config.js';
import { PALETTE, css, colorDist, matchPlayer } from './color.js';
import { unlockAudio, wakeAudio, play, buzz, setAmbience, tuneAmbience } from './audio.js';
import { opt, loadOpt, changedOpt, rulesFrom, rulesText, fullRules, RULE_DEFAULTS, DEFAULTS, tone, CATS } from './settings.js';
import { applyPage, mountSettings } from './settingsui.js';
import { initVision, visionReady, detect, hitTest, scanOutfit, voteIdentity } from './vision.js';
import { hostSession, joinSession, normCode, localSession } from './net.js';
import { distanceM, bearingDeg, zoneRadius, isTeamMode, isCoop, toLocal } from './host.js';
import { setVirtualHeading, initCompass, getHeading, getPitch, sensorLive, nudgeHeading, setTouchLook } from './compass.js';
import { ASSIST, SNAP, pickTarget, snapTarget, pullStep, lookGain, press, bindTouch } from './controls.js';
import { createZombieView } from './zombies3d.js';
import { DRONE_H } from './drone3d.js';
import { applyVoiceVolume, attachVoice, detachVoice, startMic, setMuted, syncVoice, resumeAudio, status as voiceStatus } from './voice.js';
import { createWeaponView } from './weapon3d.js';
import { story, INTRO, CHAPTERS, storyHtml } from './story.js';
import { playCinematic } from './cinematic.js';
import { gameScore, mergeScores, encodeScore, decodeScore } from './scores.js';
import { applyLang, detectLang, getLang, t as tr } from './i18n.js';
import { createPerf } from './perf.js';
import { playTutorial } from './tutorial.js';
import { MAPS, mapArena, builtinMap } from './maps.js';
import { openArenaScan, arenaLabel, savedArena } from './scan.js';
import { decodeArena, encodeArena, nearestWalkable, walkable } from './arena.js';
import { drawMinimap, drawRadarMarkers } from './radar.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const video = $('video');
const overlay = $('overlay');
const octx = overlay.getContext('2d');

// ---------- État local ----------
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('lensfire.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('lensfire.' + k, JSON.stringify(v)); } catch { /* ignore */ } },
};

// Réglages du joueur (js/settings.js). Avant la v2.4 : trois réglages rangés à part, repris ici.
loadOpt(store.get('opt', null) || { ...store.get('controls', {}), quality: store.get('quality', 'auto'), fps: store.get('fps', false) });
applyPage();

const me = {
  name: store.get('name', ''),
  color: store.get('color', PALETTE[Math.floor(Math.random() * PALETTE.length)].rgb),
  bottom: store.get('bottom', null),
};

// Profil gardé dans le téléphone : XP cumulée (niveaux) et statistiques.
const profile = Object.assign({ xp: 0, zk: 0, best: 0, games: 0, hs: 0, mis: 0, shots: 0, hits: 0, secs: 0 }, store.get('profile', {}));
const saveProfile = () => store.set('profile', profile);
// Base : point GPS posé par le joueur, gardé d'une partie à l'autre.
let myBase = store.get('base', null);

// Champ horizontal de l'image. Caméra arrière : environ 65° sur son grand côté (réglable), environ 39° à la verticale
// (l'image est alors plus haute que large).
function camHfov() {
  // Carte intégrée : pas de caméra, champ large choisi pour l'écran.
  if (local.map) { const { w, h } = local.frame, t = Math.tan(opt.fov / 2 * Math.PI / 180); return 2 * Math.atan(w >= h ? t : t * w / h) * 180 / Math.PI; }
  const { w, h } = local.frame;
  if (!w || !h || w >= h) return opt.camFov;
  return 2 * Math.atan(Math.tan(opt.camFov / 2 * Math.PI / 180) * w / h) * 180 / Math.PI;
}

const outfitHtml = (p, cls = '') => `<span class="outfit ${cls}"><i style="background:${css(p.color)}"></i><i ${p.bottom ? `style="background:${css(p.bottom)}"` : 'class="none"'}></i></span>`;
let weaponView = null;
let zombieView = null;

let session = null;     // connexion multijoueur (null en entraînement)
let state = null;       // dernier état reçu de l'hôte
let training = false;
let stream = null;
let myPos = null;
let myAccuracy = null;   // précision du dernier point GPS (m)
let geoWatch = null;
let wakeLock = null;
let quitArmed = 0;

const local = {
  inGame: false, phase: null, clockOffset: 0,
  weapon: 'rifle', ammo: {}, reserve: {},
  lastShot: 0, reloading: false, reloadStart: 0, reloadUntil: 0,
  aiming: false, firing: false, healStart: 0,
  bodies: [], fakeBodies: null, lastDetect: 0, lastPos: 0, lastCount: null,
  score: 0, frame: { w: 1280, h: 720 },
  // Mode zombies
  zscreen: [], meLocal: null, aimItem: null, lastGroan: 0, xpShown: 0,
  arena: null, arenaV: -1, spot: null, // carte du lieu reçue de l'hôte, ma position d'alignement (lieu fermé)
};
// Accès en lecture pour les tests automatisés (comme window.__lensfireDemo).
window.__lensfire = { local, get session() { return session; }, get zombieView() { return zombieView; }, get state() { return state; } };

const hostNow = () => Date.now() + local.clockOffset;
const myId = () => (training ? 'me' : session?.id);
const myPlayer = () => state?.players?.[myId()] || null;

// ---------- Équipes et objectifs ----------
const teamMode = () => isTeamMode(state);
const coopMode = () => isCoop(state);
const teamCss = (t) => css(TEAMS[t ? 1 : 0].color);
const teamName = (t) => `Équipe ${TEAMS[t ? 1 : 0].fem}`;
const isAlly = (pid) => teamMode() && pid !== myId() && state.players[pid]?.team === myPlayer()?.team;

// ---------- Écrans ----------
const SCREENS = ['home', 'play', 'scores', 'settings', 'howto', 'profile', 'story', 'test', 'lobby', 'scan', 'loading', 'end'];
function show(name) {
  for (const s of SCREENS) $('screen-' + s).classList.toggle('hidden', s !== name);
  if (name === 'home') stopCamera(); // batterie : pas de caméra allumée sur l'accueil
}
function loading(text) { $('loading-text').textContent = text; show('loading'); }

let toastTimer = 0;
function toast(text, ms = 2200) {
  const t = $('toast'); t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms * opt.toastTime / 100);
}

function goFullscreen() {
  if (!opt.fullscreen) return;
  const el = document.documentElement;
  try {
    const p = (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
    p?.catch?.(() => {});
  } catch { /* non supporté (iPhone) */ }
}

async function keepAwake() {
  if (!opt.awake) return;
  try { if (!wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch { /* ignore */ }
}
document.addEventListener('visibilitychange', () => {
  soloPause(document.hidden || panelOpen);
  tuneAmbience(!document.hidden);
  if (document.hidden || !local.inGame) return;
  keepAwake(); wakeAudio();
  // Le téléphone peut couper la caméra pendant un appel ou un changement d'application.
  if (!local.fakeBodies && !local.map) ensureCamera().then(() => video.play()).catch(() => {});
});

// Partie solo : en pause tant que le jeu n'est pas à l'écran.
function soloPause(hidden) {
  const g = session?.solo && session.game; if (!g) return;
  if (hidden) { if (local.inGame) g.pause(); return; }
  const d = g.resume(); if (!d) return;
  if (local.run) local.run.t0 += d;
  if (local.inGame && !panelOpen && d > 1500) toast('La partie était en pause.', 1600);
}

// À chaque appui terminé : le son et le plein écran perdus (appel, geste système) reviennent.
let fsLost = false;
document.addEventListener('fullscreenchange', () => { fsLost = !document.fullscreenElement; });
for (const t of ['pointerup', 'touchend']) document.addEventListener(t, () => {
  wakeAudio();
  if (fsLost && local.inGame && matchMedia('(pointer: coarse)').matches) { fsLost = false; goFullscreen(); }
}, true);

// Geste ou bouton « retour » : en partie, il ne ferme plus la page.
function guardBack() { if (!history.state?.game) history.pushState({ game: 1 }, ''); }
addEventListener('popstate', () => {
  if (!local.inGame) return;
  guardBack();
  if (chatOpen) openChat(false);
  else if (panelOpen) openPanel(false);
  else askQuit();
});

// ---------- Caméra ----------
let cameraOpening = null; // ouverture en cours, partagée : jamais deux flux à la fois
function ensureCamera() {
  cameraOpening ||= openCamera().finally(() => { cameraOpening = null; });
  return cameraOpening;
}
function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null; video.srcObject = null;
}
const scanCamera = { getCamera: async () => { await ensureCamera(); return stream; }, releaseCamera: stopCamera };
async function openCamera() {
  if (stream && stream.getVideoTracks().some((t) => t.readyState === 'live')) return;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Caméra indisponible : ouvre la page en HTTPS dans Chrome ou Safari.');
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, ...camWish() },
    });
  } catch {
    throw new Error('Impossible d\'accéder à la caméra. Autorise-la dans les réglages du navigateur puis recharge la page.');
  }
  video.srcObject = stream; phoneTorch();
  await video.play().catch(() => {});
}
function camWish() { const h = +opt.camRes; return { width: { ideal: Math.round(h * 16 / 9) }, height: { ideal: h }, frameRate: { ideal: +opt.camFps } }; }
// Lampe du téléphone (Android) et définition changée pendant la partie. Sans effet si le téléphone refuse.
const camTrack = () => stream?.getVideoTracks()[0];
function phoneTorch() { if (camTrack()?.getCapabilities?.().torch) camTrack().applyConstraints({ advanced: [{ torch: opt.camTorch }] }).catch(() => {}); }

// Ferme la partie réseau en cours (et le vocal).
function closeSession() {
  detachVoice();
  session?.close(); session = null;
}

// ---------- Chat écrit ----------
const QUICK = {
  coop: ['À l\'aide !', 'Zombies ici !', 'Je vais à ma base', 'Objet ici', 'J\'ai besoin de munitions', 'OK'],
  pvp: ['À l\'aide !', 'Ennemi repéré', 'Je te couvre', 'On attaque', 'Je recule', 'OK'],
};
let chatOpen = false;

function clearChat() {
  $('lobby-chat').innerHTML = '<p class="muted">Les messages du salon s\'affichent ici.</p>';
  $('chat-feed').innerHTML = '';
}

function sendChat(text, quick = false) {
  const t = String(text || '').trim().slice(0, 140);
  if (!t || !session) return false;
  if (session.solo) { toast('Le chat sert à parler aux autres joueurs : partie solo.', 1600); return false; }
  session.send({ t: 'chat', text: t, quick });
  return true;
}

function onChat(ev) {
  const P = state?.players || {}, p = P[ev.id];
  const col = p ? (teamMode() ? teamCss(p.team) : css(p.color)) : '#fff';
  const html = `<i class="chat-dot" style="background:${col}"></i><b>${esc(ev.name)}</b>${esc(ev.text)}`;
  const log = $('lobby-chat');
  log.querySelector('.muted')?.remove();
  const line = document.createElement('p'); line.innerHTML = html; log.appendChild(line);
  while (log.children.length > 60) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  if (local.inGame) {
    const d = document.createElement('div'); d.innerHTML = html; if (ev.quick) d.classList.add('quick');
    const feedEl = $('chat-feed'); feedEl.appendChild(d);
    while (feedEl.children.length > 4) feedEl.firstChild.remove();
    d.style.animationDuration = `${opt.chatTime}s`; setTimeout(() => d.remove(), opt.chatTime * 1000);
    if (!chatOpen && ev.id !== myId()) $('btn-chat').classList.add('unread');
  }
  if (ev.id !== myId()) { if (opt.chatSnd) play('xp'); buzz(25); }
}

function openChat(open) {
  chatOpen = open;
  $('chat-box').classList.toggle('hidden', !open);
  $('btn-chat').classList.remove('unread');
  if (open) {
    const list = coopMode() ? QUICK.coop : QUICK.pvp;
    $('quick-chat').innerHTML = list.map((q) => `<button type="button">${esc(q)}</button>`).join('');
    $('quick-chat').querySelectorAll('button').forEach((b, i) => { b.onclick = () => { if (sendChat(list[i], true)) openChat(false); }; });
  } else $('game-chat-in').blur();
}

$('lobby-chat-form').onsubmit = (e) => {
  e.preventDefault();
  if (sendChat($('lobby-chat-in').value)) $('lobby-chat-in').value = '';
};
$('game-chat-form').onsubmit = (e) => {
  e.preventDefault();
  if (sendChat($('game-chat-in').value)) { $('game-chat-in').value = ''; openChat(false); }
};
press($('btn-chat'), () => openChat(!chatOpen));
press($('btn-chat-close'), () => openChat(false));

// ---------- Chat vocal ----------
function renderVoice(v = voiceStatus()) {
  const net = v.available;
  $('btn-voice').disabled = !net;
  $('btn-voice').classList.toggle('on', v.on);
  $('btn-voice-text').textContent = v.on ? 'Voix active' : 'Activer ma voix';
  $('btn-voice-mute').classList.toggle('hidden', !v.on);
  $('btn-voice-mute-text').textContent = v.muted ? 'Rallumer mon micro' : 'Couper mon micro';
  $('voice-mute-icon').setAttribute('href', v.muted ? '#i-mic' : '#i-mic-off');
  let st = !net ? 'Voix indisponible en solo.' : v.on ? (v.muted ? 'Micro coupé.' : 'Les autres t\'entendent.') : 'Micro éteint. Tu entends ceux qui ont activé leur voix.';
  if (net && v.listening) st += ` ${v.listening} joueur${v.listening > 1 ? 's' : ''} en vocal.`;
  if (v.blocked) st += ' Touche l\'écran pour entendre les voix.';
  $('voice-status').textContent = st;
  const mic = $('btn-mic');
  mic.classList.toggle('hidden', !net);
  mic.classList.toggle('on', v.on && !v.muted);
  mic.classList.toggle('muted', v.on && v.muted);
  $('mic-icon').setAttribute('href', v.on && !v.muted ? '#i-mic' : '#i-mic-off');
}

async function enableVoice() {
  try {
    await startMic();
    syncVoice(state?.players);
    toast('Voix active · utilisez des écouteurs pour éviter l\'écho', 2200);
  } catch (err) { toast(err.message, 2600); }
}

$('btn-voice').onclick = () => { if (!voiceStatus().on) enableVoice(); };
$('btn-voice-mute').onclick = () => setMuted(!voiceStatus().muted);
press($('btn-mic'), () => {
  const v = voiceStatus();
  if (!v.on) enableVoice();
  else { setMuted(!v.muted); toast(v.muted ? 'Micro rallumé' : 'Micro coupé', 1000); }
});
// iPhone : la lecture des voix peut attendre un geste de l'utilisateur.
document.addEventListener('pointerdown', () => resumeAudio(), true);
renderVoice();

// ---------- Accueil ----------
$('in-name').value = me.name;
const roomParam = normCode(params.get('room'));
if (roomParam) $('in-code').value = roomParam;

function readName() {
  const n = $('in-name').value.trim().slice(0, 14);
  if (!n) { $('home-error').textContent = 'Choisis un pseudo.'; $('in-name').focus(); return null; }
  me.name = n; store.set('name', n);
  return n;
}

function netError(err) {
  const t = err?.type;
  if (t === 'peer-unavailable') return 'Partie introuvable. Vérifie le code.';
  if (t === 'network' || t === 'server-error' || t === 'socket-error') return 'Serveur de mise en relation injoignable. Vérifie ta connexion.';
  if (err?.message === 'timeout') return 'Connexion impossible. Essayez sur le même Wi-Fi (voir README).';
  return err?.message || 'Erreur de connexion.';
}

function bindSession(s) {
  session = s; training = false;
  s.onState = onState;
  s.onEvent = onEvent;
  attachVoice(s, renderVoice);
  clearChat();
  s.onClose = (reason) => {
    detachVoice();
    if (local.inGame && coopMode() && /perdue|Erreur|fermé/.test(reason || '')) { $('in-code').value = s.code; reason = 'Connexion avec l\'hôte coupée. Si la partie continue, touche « Rejoindre » pour reprendre ta place.'; }
    leaveGame(); session = null; state = null;
    show('home'); $('home-error').textContent = reason || 'Déconnecté.';
  };
}

$('btn-create').onclick = async () => {
  unlockAudio(); initCompass(); const name = readName(); if (!name) return;
  goFullscreen(); loading('Création de la partie…');
  try {
    bindSession(await hostSession(name, me.color));
    sendMyOutfit(); enterLobby(session.game.s); onState(session.game.s);
  } catch (err) { show('home'); $('home-error').textContent = netError(err); }
};

$('btn-join').onclick = async () => {
  unlockAudio(); const name = readName(); if (!name) return;
  const code = normCode($('in-code').value);
  if (code.length !== 5) { $('home-error').textContent = 'Entre le code à 5 caractères.'; return; }
  initCompass(); goFullscreen(); loading('Connexion à la partie…');
  try {
    bindSession(await joinSession(code, name, me.color));
    sendMyOutfit(); enterLobby(session.lastState); onState(session.lastState);
  } catch (err) { show('home'); $('home-error').textContent = netError(err); }
};

$('btn-training').onclick = () => {
  unlockAudio(); goFullscreen();
  training = true; session = null;
  state = {
    phase: 'playing', settings: { hp: 100, duration: 0 }, zone: null, t0: Date.now(), stormAt: Infinity, now: Date.now(),
    players: { me: { name: me.name || 'Moi', color: me.color, bottom: me.bottom, hp: 100, shield: RULES.shieldMax, alive: true, kills: 0, heals: 0, dmg: 0 } },
  };
  local.clockOffset = 0;
  startGame();
};

// Zombies en solo : partie locale, sans réseau. On joue directement, sans rien analyser ;
// le second bouton permet d'analyser son lieu ou de reprendre une carte enregistrée.
// Menu « Jouer » : nombre de joueurs, puis lieu, puis difficulté. Les choix sont gardés dans le téléphone.
const PLACES = { medina: 'btn-medina', port: 'btn-port', kasbah: 'btn-kasbah', atlas: 'btn-atlas', here: 'btn-zombie-solo', maps: 'btn-solo-map' };
const pick = { n: 1, place: 'medina', diff: 'normal', ...store.get('play', {}) };
if (!SQUADS[pick.n]) pick.n = 1; if (!PLACES[pick.place]) pick.place = 'medina'; if (!DIFFICULTY[pick.diff]) pick.diff = 'normal';
function renderPlay() {
  for (const [box, key] of [['play-n', 'n'], ['play-diff', 'diff']]) for (const b of $(box).children) { const on = String(pick[key]) === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  for (const [k, id] of Object.entries(PLACES)) { $(id).classList.toggle('on', pick.place === k); $(id).setAttribute('aria-pressed', pick.place === k); }
  $('play-note').textContent = pick.n === 1 ? 'Seul, sans réseau. La partie démarre tout de suite.' : pick.n === 2 ? 'Tu crées la partie, tu envoies le lien à ton ami, et vous jouez ensemble.' : 'Tu crées la partie, tu envoies le lien à tes deux amis, et vous jouez ensemble.';
  const rn = rulesText(rulesFrom()).length + ['rTime', 'rHp', 'rWait'].filter((k) => opt[k] !== DEFAULTS[k]).length;
  $('btn-play-rules').textContent = rn ? `Règles zombies : ${rn} modifiées` : 'Changer les règles';
  $('btn-go').textContent = pick.n === 1 ? 'Commencer' : pick.n === 2 ? 'Créer le duo' : 'Créer le trio';
}
const choose = (k, v) => { pick[k] = v; store.set('play', pick); $('play-error').textContent = ''; renderPlay(); };
for (const b of $('play-n').children) b.onclick = () => choose('n', +b.dataset.v);
for (const b of $('play-diff').children) b.onclick = () => choose('diff', b.dataset.v);
for (const [k, id] of Object.entries(PLACES)) $(id).onclick = () => choose('place', k);
renderPlay();
$('btn-play').onclick = () => { if (readName()) { renderPlay(); $('play-error').textContent = ''; show('play'); } };
$('btn-play-back').onclick = () => show('home');
$('btn-go').onclick = () => {
  if (pick.n > 1) return squadGame();
  return MAPS[pick.place] ? builtinGame(pick.place) : soloGame(pick.place === 'maps');
};
const soloSettings = () => ({ mode: 'zombie', hide: opt.rWait, duration: opt.rTime * 60, hp: opt.rHp, diff: pick.diff, rules: rulesFrom() });
// Liste du salon : une valeur choisie dans les réglages s'ajoute si elle n'y est pas.
function setSelect(id, v, text) {
  const el = $(id); v = String(v);
  if (![...el.options].some((o) => o.value === v)) el.add(new Option(text, v));
  el.value = v;
}

// Décor d'une carte intégrée, chargé une seule fois.
const sceneries = new Map();
function loadScenery(map) {
  if (!sceneries.has(map.id)) sceneries.set(map.id, map.load().then((m) => m.build()).then((s) => (map.scenery = s)).catch((err) => { sceneries.delete(map.id); throw err; }));
  return sceneries.get(map.id);
}
const mapFailed = (err) => { console.error(err); show('home'); $('home-error').textContent = 'Carte impossible à charger. Vérifie ta connexion et réessaie.'; };

// Carte intégrée : décor 3D plein écran, sans caméra, ni GPS, ni scan.
async function builtinGame(id) {
  unlockAudio(); if (opt.look === 'gyro') initCompass(); const name = readName(); if (!name) return;
  ensureZombieView();
  await maybeIntro(); await maybeTutorial();
  goFullscreen(); loading(`${MAPS[id].name}…`);
  try { await loadScenery(MAPS[id]); } catch (err) { mapFailed(err); return; }
  const s = localSession(name, me.color);
  bindSession(s);
  s.send({ t: 'arena', arena: encodeArena(mapArena(id)) });
  s.send({ t: 'remote', on: true });
  s.game.setSettings(soloSettings());
  if (!s.game.start(null)) { show('home'); $('home-error').textContent = 'Impossible de lancer la partie.'; }
}

// Duo ou trio : un salon limité à 2 ou 3 places, déjà réglé.
async function squadGame() {
  unlockAudio(); if (opt.look === 'gyro' || !MAPS[pick.place]) initCompass(); const name = readName(); if (!name) return;
  ensureZombieView();
  await maybeIntro(); await maybeTutorial();
  goFullscreen(); loading('Création de la partie…');
  let s;
  try {
    if (MAPS[pick.place]) await loadScenery(MAPS[pick.place]).catch((err) => { err.map = true; throw err; });
    s = await hostSession(name, me.color);
  } catch (err) { if (err.map) mapFailed(err); else { show('home'); $('home-error').textContent = netError(err); } return; }
  s.game.setSettings({ ...soloSettings(), slots: pick.n });
  if (MAPS[pick.place]) { s.send({ t: 'arena', arena: encodeArena(mapArena(pick.place)) }); s.send({ t: 'remote', on: true }); }
  bindSession(s);
  $('set-mode').value = 'zombie'; setSelect('set-duration', opt.rTime * 60, `${opt.rTime} min`); setSelect('set-hp', opt.rHp, opt.rHp); setSelect('set-hide', opt.rWait, `${opt.rWait} s`); $('set-diff').value = pick.diff;
  sendMyOutfit(); enterLobby(s.game.s); onState(s.game.s);
  if (pick.place === 'maps') $('btn-arena').click();
}
async function soloGame(withMap) {
  unlockAudio(); initCompass(); const name = readName(); if (!name) return;
  ensureZombieView(); // précharge le modèle 3D pendant l'intro
  await maybeIntro(); await maybeTutorial();
  const scan = withMap ? await openArenaScan({ allowSkip: true, ...scanCamera }) : { arena: null };
  if (!scan) { stopCamera(); return; }
  goFullscreen(); loading('Position GPS…');
  const s = localSession(name, me.color);
  bindSession(s);
  if (scan.arena) s.send({ t: 'arena', arena: encodeArena(scan.arena) });
  s.game.setSettings(soloSettings());
  const center = scan.arena?.kind === 'indoor' ? null : await getPosition(4000);
  if (!s.game.start(center)) { show('home'); $('home-error').textContent = 'Impossible de lancer la partie.'; return; }
  if (!center && !scan.arena) toast('GPS indisponible : les zombies viendront vers toi, sans déplacement réel.', 4000);
}

// Statistiques de la partie en cours, ajoutées au profil à la fin (ou en quittant).
function flushRun() {
  const r = local.run; if (!r) return;
  local.run = null;
  profile.zk += r.zk; profile.hs += r.hs; profile.mis += r.mis; profile.shots += r.shots; profile.hits += r.hits;
  profile.secs += Math.min(3 * 3600, Math.round((Date.now() - r.t0) / 1000));
}

const RANKS = [[1, 'Recrue'], [3, 'Survivant'], [5, 'Éclaireur'], [8, 'Chasseur'], [12, 'Vétéran'], [18, 'Légende de Tanger']];
const rankOf = (L) => RANKS.filter(([n]) => L >= n).at(-1)[1];
const fmtPlay = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : `${Math.floor(s / 60)} min`);

function renderDashboard() {
  const L = levelOf(profile.xp), a = xpForLevel(L), b = xpForLevel(L + 1);
  $('dash-lvl').textContent = L;
  $('dash-name').textContent = $('in-name').value.trim() || store.get('name', '') || 'Survivant';
  $('dash-rank').textContent = `${rankOf(L)} · niveau ${L}`;
  $('dash-xpfill').style.width = `${Math.min(100, ((profile.xp - a) / (b - a)) * 100)}%`;
  $('dash-xp').textContent = `${profile.xp} XP · encore ${b - profile.xp} XP pour le niveau ${L + 1}`;
  const acc = profile.shots ? Math.round((profile.hits / profile.shots) * 100) : 0;
  const hsr = profile.zk ? Math.round((profile.hs / profile.zk) * 100) : 0;
  const stats = [
    [profile.zk, 'zombies tués'], [profile.hs, `tirs à la tête${profile.zk ? ` · ${hsr}\u00a0%` : ''}`],
    [profile.shots ? `${acc} %` : '–', 'précision'], [profile.best ? `vague ${profile.best}` : '–', 'record'],
    [profile.mis, 'missions réussies'], [profile.games, 'parties'], [fmtPlay(profile.secs), 'temps de jeu'],
    [`${CHAPTERS.filter((c) => story.isUnlocked(c.n)).length}/${CHAPTERS.length}`, 'chapitres'],
  ];
  $('dash-stats').innerHTML = stats.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
  $('dash-weapons').innerHTML = COOP_WEAPON_ORDER.map((k) => {
    const w = WEAPONS[k], need = WEAPON_UNLOCK[k] ?? 1, ok = L >= need;
    const pct = ok ? 100 : Math.min(100, Math.max(0, ((profile.xp - xpForLevel(Math.max(1, need - 1))) / (xpForLevel(need) - xpForLevel(Math.max(1, need - 1)))) * 100));
    const spec = `${w.pellets ? `${w.pellets}×${w.dmg}` : w.dmg} dégâts · ${w.mag} coups · ${w.auto ? 'auto' : 'coup par coup'}${w.scope ? ' · lunette' : ''}`;
    return `<li class="${ok ? 'ok' : 'locked'}"><div><b>${ok ? '' : '🔒 '}${w.name}</b><span>${ok ? spec : `Niveau ${need} requis`}</span></div><div class="dash-bar small"><i style="width:${pct}%"></i></div></li>`;
  }).join('');
  $('dash-story').innerHTML = [`<li class="ok"><b>Prologue · ${INTRO.title}</b><span>${story.introSeen ? 'Vu' : 'À voir'}</span></li>`]
    .concat(CHAPTERS.map((c) => story.isUnlocked(c.n) ? `<li class="ok"><b>Chapitre ${c.n} · ${c.title}</b><span>Débloqué</span></li>` : `<li class="locked"><b>🔒 Chapitre ${c.n}</b><span>${esc(c.lock || 'Mission secrète à trouver')}</span></li>`)).join('');
  $('dash-base').textContent = myBase ? `Base posée (${myBase.lat.toFixed(5)}, ${myBase.lon.toFixed(5)}). À moins de ${BASE.radius ?? 12} m, elle soigne et recharge tes munitions.` : 'Pas encore de base : pose-la dans le salon ou en jeu, à l\'endroit où tu joues.';
}
$('btn-profile').onclick = () => { renderDashboard(); show('profile'); };
$('home-profile').onclick = () => { renderDashboard(); show('profile'); };
document.querySelector('#screen-profile .back').onclick = () => show('home');

function renderProfile() {
  const L = levelOf(profile.xp), next = xpForLevel(L + 1);
  const a = xpForLevel(L), pct = Math.min(100, ((profile.xp - a) / (next - a)) * 100);
  $('home-profile').innerHTML = `<span class="pc-lvl">${L}</span><span class="pc-main"><b>${rankOf(L)} · niveau ${L}</b><i class="pc-bar"><i style="width:${pct}%"></i></i><small>${profile.zk} zombies tués${profile.best ? ` · record vague ${profile.best}` : ''} · ${myBase ? 'base posée' : 'pas de base'}</small></span><span class="pc-go">›</span>`;
}
renderProfile();

$('btn-howto').onclick = () => show('howto');

// ---------- Qualité, FPS ----------
const perf = createPerf({
  quality: opt.quality,
  onLow: () => { applyQuality(); toast('Image allégée pour garder un jeu fluide.', 3000); },
});
function applyQuality() { zombieView?.setLow(perf.low); weaponView?.setLow?.(perf.low); document.body.classList.toggle('lowq', perf.low); }
applyQuality();

// ---------- Langue ----------
function chooseLang(l) {
  applyLang(l); store.set('lang', getLang()); $('set-lang').value = getLang();
  document.querySelectorAll('.lang-row button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.l === getLang()));
}
document.querySelectorAll('.lang-row button').forEach((b) => { b.onclick = () => chooseLang(b.dataset.l); });
$('set-lang').onchange = (e) => chooseLang(e.target.value);

// ---------- Tutoriel du premier lancement ----------
async function maybeTutorial(force = false) {
  if (!force && (opt.skipIntro || store.get('tuto', false) || params.has('demo'))) return;
  store.set('tuto', true);
  await playTutorial();
}

// ---------- Réglages (js/settings.js, js/settingsui.js) ----------
// Tout le jeu lit `opt` en direct ; ici, seulement ce qui demande une action.
function optChanged(ids) {
  store.set('opt', changedOpt()); applyPage();
  const has = (...k) => k.some((x) => ids.includes(x));
  if (has('quality')) { perf.setMode(opt.quality); applyQuality(); }
  if (has('fps')) $('fps').classList.toggle('hidden', !opt.fps);
  if (has('vol', 'volAmb')) tuneAmbience();
  if (has('vol', 'volVoice')) applyVoiceVolume();
  if (has('vol', 'volGuns')) play('rifle'); else if (has('volZ', 'spatial', 'muffle')) play('groan'); else if (has('volUi')) play('pickup'); else if (has('volMe')) play('hurt'); else if (has('volStep')) play('step'); else if (has('volStory')) play('story');
  if (has('vib', 'vibPow') && opt.vib) buzz(60);
  if (has('look')) lookChanged();
  if (has('camRes', 'camFps')) camTrack()?.applyConstraints(camWish()).catch(() => {});
  if (has('camTorch')) phoneTorch();
  if (has('awake')) { if (opt.awake && local.inGame) keepAwake(); else wakeLock?.release?.().catch(() => {}); }
  if (has('zoom') && local.inGame) applyAim();
  if (state?.phase === 'lobby' && session?.isHost && ids.some((k) => k[0] === 'r')) shareRules();
}
const RULES_NOTE = 'Pour les parties contre les zombies que tu crées. Une partie aux règles modifiées ne compte pas dans le classement.';
const setScreen = mountSettings($('settings-box'), {
  change: (ids) => optChanged(ids), note: { rules: RULES_NOTE },
  tail: $('set-more'),
});
const setPanel = mountSettings($('panel-box'), { change: (ids) => optChanged(ids), cats: Object.keys(CATS).filter((c) => c !== 'rules') });
let settingsFrom = 'home';
function openSettings(cat, from = 'home') { settingsFrom = from; setScreen.open(cat); renderInstall(); show('settings'); }
$('btn-settings').onclick = () => openSettings('home');
$('btn-rules').onclick = () => openSettings('rules', 'lobby');
$('btn-play-rules').onclick = () => openSettings('rules', 'play');
$('set-back').onclick = () => { if (settingsFrom === 'lobby' && !session) settingsFrom = 'home'; show(settingsFrom); if (settingsFrom === 'play') renderPlay(); };
$('fps').classList.toggle('hidden', !opt.fps);

// Panneau pendant la partie. En solo, le jeu attend.
let panelOpen = false;
function openPanel(on) {
  if (panelOpen === on) return;
  panelOpen = on; $('ctl-panel').classList.toggle('hidden', !on);
  if (on) { touches.release(); setPanel.draw(); }
  if (opt.pauseMenu || !on) soloPause(on);
}

// Règles choisies par l'hôte.
function shareRules() { session?.game?.setSettings({ rules: rulesFrom() }); }
let rulesOf = null, rulesFull = RULE_DEFAULTS;
function rules() {
  const q = coopMode() ? state.settings.rules : null; if (!q) return RULE_DEFAULTS;
  if (rulesOf !== q) { rulesOf = q; rulesFull = fullRules(q); }
  return rulesFull;
}
// Règles modifiées, vie ou durée hors du choix normal : la partie ne va pas dans le classement.
const unranked = () => !!rulesText(state.settings.rules).length || state.settings.hp > 200 || state.settings.duration > 900;
$('btn-tuto').onclick = () => maybeTutorial(true);

// ---------- Installation sur l'écran d'accueil ----------
let installEvent = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; renderInstall(); });
addEventListener('appinstalled', () => { installEvent = null; renderInstall(); });
function renderInstall() {
  const done = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && !document.fullscreenElement || navigator.standalone;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  $('btn-install').classList.toggle('hidden', !installEvent);
  $('install-note').textContent = done ? 'Le jeu est installé sur cet appareil.' : installEvent ? '' : ios
    ? 'iPhone : dans Safari, touche Partager, puis « Sur l\'écran d\'accueil ».'
    : 'Android : ouvre le menu ⋮ de Chrome, puis « Ajouter à l\'écran d\'accueil ».';
}
$('btn-install').onclick = async () => { const e = installEvent; installEvent = null; await e?.prompt(); renderInstall(); };
if ('serviceWorker' in navigator && !params.has('demo')) navigator.serviceWorker.register('sw.js').catch((err) => console.warn('sw', err));

// ---------- Classement entre amis ----------
let scores = mergeScores(store.get('scores', []), []);
const myName = () => $('in-name').value.trim() || store.get('name', '');
function addScores(list) { scores = mergeScores(scores, list); store.set('scores', scores); }
function renderScores() {
  const mine = myName().toLowerCase();
  $('scores-list').innerHTML = scores.map((e, i) => `<li class="${e.n.toLowerCase() === mine ? 'me' : ''}"><span class="place">${i + 1}</span><b>${esc(e.n)}</b><span class="tag">${e.s} points · vague ${e.w}</span></li>`).join('')
    || '<li><span class="tag">Pas encore de score : joue une partie contre les zombies.</span></li>';
  $('btn-defi').disabled = !scores.some((e) => e.n.toLowerCase() === mine);
}
$('btn-scores').onclick = () => { renderScores(); show('scores'); };
async function sendDefi(e) {
  const code = e && encodeScore(e); if (!code) return;
  const url = `${location.origin}${location.pathname}?defi=${code}`, text = tr(`J'ai fait ${e.s} points (vague ${e.w}) dans Jour Zéro. Fais mieux !`);
  try { if (navigator.share) await navigator.share({ title: 'Jour Zéro', text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); toastHome('Lien copié : envoie-le à ton ami.'); } } catch { /* partage annulé */ }
}
function toastHome(text) { const b = $('btn-defi'), t = b.textContent; b.textContent = text; setTimeout(() => { b.textContent = t; }, 2500); }
$('btn-defi').onclick = () => sendDefi(scores.find((e) => e.n.toLowerCase() === myName().toLowerCase()));
{
  const d = decodeScore(params.get('defi'));
  if (d) { addScores([d]); $('home-error').textContent = `Défi reçu : ${d.n} a fait ${d.s} points (vague ${d.w}). À toi de jouer !`; $('home-error').classList.add('info'); }
}

// ---------- Histoire ----------
let storyDone = null;
function openStory(part, label, onClose = null) {
  $('story-body').innerHTML = storyHtml(part, label);
  $('story-overlay').classList.remove('hidden');
  $('story-overlay').querySelector('.card').scrollTop = 0;
  storyDone = onClose;
  play('story'); buzz([30, 120, 30]);
}
$('story-close').onclick = () => {
  $('story-overlay').classList.add('hidden');
  const done = storyDone; storyDone = null; done?.();
};
// Intro au premier lancement du mode zombies. Renvoie une promesse résolue à la fermeture.
function maybeIntro() {
  if (opt.skipIntro || story.introSeen || params.has('demo')) return Promise.resolve();
  story.markIntroSeen();
  return playIntro();
}
// Cinématique ; si la 3D ne démarre pas, le prologue en texte.
let introPlaying = null;
function playIntro() {
  introPlaying ||= playCinematic().then((ok) => (ok ? null : new Promise((resolve) => openStory(INTRO, 'Prologue', resolve))))
    .finally(() => { introPlaying = null; });
  return introPlaying;
}
function renderStory() {
  const items = [{ part: INTRO, label: 'Prologue', open: true, sub: 'Cinématique · le début de l\'épidémie', cine: true }]
    .concat(CHAPTERS.map((c) => ({ part: c, label: `Chapitre ${c.n}`, open: story.isUnlocked(c.n), sub: story.isUnlocked(c.n) ? 'Débloqué' : c.lock })));
  $('story-list').innerHTML = items.map((x, i) => `<li><button data-i="${i}" ${x.open ? '' : 'disabled'}><b>${x.open ? '' : '🔒 '}${x.label} · ${x.part.title}</b><small>${esc(x.sub)}</small></button></li>`).join('');
  $('story-list').querySelectorAll('button').forEach((b) => {
    b.onclick = () => { const x = items[+b.dataset.i]; unlockAudio(); if (x.cine) playIntro(); else openStory(x.part, x.label); };
  });
}
$('btn-story').onclick = () => { renderStory(); show('story'); };
document.querySelector('#screen-story .back').onclick = () => show('home');

// ---------- Guide du test dehors ----------
const TESTS = [
  { k: 'scanin', t: 'Analyser un lieu fermé (salon, garage)', d: 'Accueil → « Solo avec un scan ou une carte » → Lieu fermé. Android : « Scanner en 3D », balaie le sol puis le bas des murs 30 à 60 s. iPhone : « Viser », touche « Coin » sur chaque coin au ras du sol, puis « Obstacle » sur les meubles. La carte ressemble à la pièce ? Qualité affichée ?' },
  { k: 'scanout', t: 'Analyser un lieu ouvert (rue calme, parc)', d: 'Lieu ouvert → « Faire le tour à pied » (marche le long du bord, GPS) ou « Zone ronde ». La surface affichée est à peu près juste ?' },
  { k: 'guest', t: 'Invité sans scan', d: 'L\'hôte analyse le lieu dans le salon, l\'ami rejoint avec le code : il voit « Carte reçue de l\'hôte » et n\'a rien à scanner. Au départ, il se place à droite de l\'hôte et touche « Aligné ».' },
  { k: 'maps', t: 'Carte enregistrée (base de jeu)', d: 'Après une analyse, donne un nom à la carte et utilise-la. Plus tard, « Analyser le lieu ou choisir une carte » → « Mes cartes » : elle est là, sans rescanner ? Le bouton ⇪ l\'envoie à un ami (fichier), qui peut l\'importer.' },
  { k: 'remote', t: 'Joueur à distance', d: 'L\'ami est ailleurs (autre pièce, autre ville). Dans le salon, il coche « Je joue à distance ». En jeu : il voit la pièce de l\'hôte par-dessus sa caméra, regarde autour en tournant le téléphone, avance et recule au joystick, ne traverse pas les murs. L\'hôte le voit en avatar au bon endroit ?' },
  { k: 'walls', t: 'Zombies et murs', d: 'Les zombies contournent le canapé au lieu de le traverser ? Un zombie derrière un mur est caché ? Tirer sur un mur fait des étincelles et ne tue pas le zombie derrière ?' },
  { k: 'portrait', t: 'Jouer à la verticale', d: 'Rotation du téléphone verrouillée : tout est lisible, rien ne se chevauche, et les zombies restent bien placés dans l\'image ?' },
  { k: 'solo', t: 'Solo avec la caméra, 2 min chacun', d: 'La partie démarre sans rien scanner ? Les 2 premiers zombies arrivent devant toi ? Les flèches t\'aident à trouver les autres ? Les zombies restent à peu près à leur place quand tu tournes sur toi ? Ils marchent vers toi ? Le bouton FEU les touche ?' },
  { k: 'commandes', t: 'Commandes et visée, 3 min', d: 'Dans la médina : marche au joystick, tourne la vue et tire en même temps ; recharge et change d\'arme sans lâcher le joystick. Bouton réglages en haut à gauche : essaie « Au doigt » puis « En bougeant le téléphone », et les trois niveaux d\'aide à la visée. Lesquels préfères-tu ? La vitesse du regard est bonne ?' },
  { k: 'duo', t: 'Duo dans la médina, 5 min', d: 'Accueil → « Jouer » → Duo → « Créer le duo », puis envoie le lien. Ton ami entre du premier coup ? Vous vous voyez marcher ? Trop facile ou trop dur à deux ?' },
  { k: 'medina', t: 'La médina, 5 min', d: 'Accueil → « Jouer » → « La médina ». Va jusqu\'à la fontaine, au souk couvert, aux cuves des tanneurs et à la grande porte. Le décor est beau, fluide ? On se repère ? Les zombies ne passent pas à travers les murs ? Dis si on garde ce style pour les autres cartes.' },
  { k: 'port', t: 'Le port de Tanger, 5 min', d: 'Accueil → « Jouer » → « Le port ». Traverse les allées de conteneurs, entre dans le hangar, va sous le portique jusqu\'au quai. Le décor est beau, fluide ? On se repère ? Aucun zombie bloqué ?' },
  { k: 'kasbah', t: 'La kasbah du désert, 5 min', d: 'Accueil → « Jouer » → « La kasbah ». Place du puits, cour des caravanes, palmeraie, ruelles de la grande kasbah. Lisible en plein soleil ? Fluide ? Laquelle des trois cartes préfères-tu ?' },
  { k: 'atlas', t: 'L\'Atlas enneigé, 5 min', d: 'Accueil → « Jouer » → « L\'Atlas ». Chalets, cédraie, hôtel, lac gelé, télésiège. Les zombies et les textes se voient bien sur la neige ? Fluide ? Aucun zombie bloqué entre les cèdres ?' },
  { k: 'boss', t: 'Colosse à la vague 5', d: 'Trop facile, trop dur ? Sa barre de vie est lisible ?' },
  { k: 'install', t: 'Installation et fluidité', d: 'Réglages → installe le jeu, relance-le depuis l\'icône. Active les FPS : combien dans la rue, combien dans la médina ?' },
  { k: 'lang', t: 'Langues', d: 'En bas de l\'accueil : الدارجة puis العربية. Note les phrases qui sonnent mal.' },
  { k: 'coop', t: 'Zombies en coopération à 2–4', d: 'Créer une partie, mode « Zombies · coopération ». Tout le monde voit les zombies au même endroit (montrez-vous un zombie du doigt) ?' },
  { k: 'kill', t: 'Tuer des zombies, gagner de l\'XP', d: 'Tête ×2, barre d\'XP qui avance, mission « Tue 10 zombies » qui progresse, niveau gagné.' },
  { k: 'item', t: 'Ramasser un objet en marchant', d: 'Marche jusqu\'au faisceau lumineux : ramassé à moins de 5 m ? Sinon, le bouton « Ramasser » en le visant.' },
  { k: 'base', t: 'Poser sa base, revenir s\'y soigner', d: 'Pose ta base, éloigne-toi de 30 m, reviens : « Tu es à ta base » et les PV remontent ?' },
  { k: 'story', t: 'Histoire et mission secrète', d: 'Le prologue s\'affiche au premier lancement des zombies ? Survis jusqu\'à la vague 3 sans revenir à ta base : « Chapitre 1 débloqué », puis lisible depuis « Histoire ».' },
  { k: 'chat', t: 'Chat écrit et vocal', d: 'Messages rapides en jeu, puis « Activer ma voix » avec écouteurs : on s\'entend ? Couper le micro marche ?' },
  { k: 'sound', t: 'Sons et vibrations', d: 'Grognements à gauche / à droite selon la position du zombie, vibration quand un zombie frappe (Android).' },
  { k: 'diff', t: 'Difficulté', d: 'Trop dur ou trop facile ? Essayez Facile / Difficile dans le salon et notez votre avis.' },
  { k: 'br', t: 'Battle royale 5 min (non-régression)', d: 'Le mode d\'origine marche toujours (détection des corps, tirs entre joueurs).' },
  { k: 'battery', t: 'Batterie après 15 min', d: 'Notez le pourcentage perdu et si le téléphone chauffe.' },
];
const testState = Object.assign({ done: {}, notes: '' }, store.get('test', {}));
let diagResults = [];

function renderTests() {
  $('test-list').innerHTML = TESTS.map((x) => `<li><label><input type="checkbox" data-k="${x.k}" ${testState.done[x.k] ? 'checked' : ''}><span><b>${esc(x.t)}</b><small>${esc(x.d)}</small></span></label></li>`).join('');
  $('test-list').querySelectorAll('input').forEach((i) => { i.onchange = () => { testState.done[i.dataset.k] = i.checked; store.set('test', testState); }; });
  $('test-notes').value = testState.notes;
}
$('test-notes').oninput = () => { testState.notes = $('test-notes').value.slice(0, 2000); store.set('test', testState); };
$('btn-test').onclick = () => { renderTests(); show('test'); };
document.querySelector('#screen-test .back').onclick = () => show('home');
$('btn-test-reset').onclick = () => { testState.done = {}; store.set('test', testState); renderTests(); };

// Vérifie ce dont le jeu a besoin : HTTPS, caméra, GPS, boussole, 3D, micro, vibration.
$('btn-diag').onclick = async () => {
  unlockAudio(); initCompass();
  const btn = $('btn-diag'); btn.disabled = true; btn.textContent = 'Vérification…';
  const out = [];
  const add = (ok, name, info, tip) => { out.push({ ok, name, info, tip }); renderDiag(out); };
  add(window.isSecureContext, 'Page sécurisée (HTTPS)', location.protocol, 'Ouvre le lien en https://');
  try {
    await ensureCamera();
    const set = stream.getVideoTracks()[0].getSettings();
    add(true, 'Caméra arrière', `${set.width || '?'}×${set.height || '?'}`);
    stopCamera();
  } catch { add(false, 'Caméra arrière', 'refusée ou absente', 'Autorise la caméra pour ce site dans les réglages du navigateur.'); }
  const pos = await new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition((p) => res(p.coords), () => res(null), { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  });
  if (!pos) add(false, 'GPS', 'pas de position', 'Active la localisation (précise) et autorise-la pour ce site. Dehors, attends 30 s.');
  else add(pos.accuracy <= opt.gpsAcc, 'GPS', `précision ${Math.round(pos.accuracy)} m`, pos.accuracy > opt.gpsAcc ? 'Trop imprécis : va dehors, loin des bâtiments, et réessaie.' : '');
  await new Promise((r) => setTimeout(r, 2500));
  const h = getHeading();
  add(h !== null, 'Boussole', h !== null ? `cap ${Math.round(h)}°` : 'pas de cap', 'iPhone : touche « Autoriser » quand Safari demande l\'accès au mouvement. Sinon, réglages > Safari > Mouvement et orientation. Fais un 8 avec le téléphone pour la calibrer.');
  let gl = false; try { gl = !!document.createElement('canvas').getContext('webgl2') || !!document.createElement('canvas').getContext('webgl'); } catch { /* ignore */ }
  add(gl, '3D (WebGL)', gl ? 'ok' : 'absente', 'Mets à jour le navigateur.');
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true });
    st.getTracks().forEach((x) => x.stop());
    add(true, 'Micro (chat vocal)', 'ok');
  } catch { add(false, 'Micro (chat vocal)', 'refusé', 'Seulement utile pour le vocal : autorise le micro pour ce site.'); }
  add('vibrate' in navigator, 'Vibrations', 'vibrate' in navigator ? 'ok' : 'non gérées', 'Normal sur iPhone : Safari ne permet pas les vibrations.');
  play('pickup'); buzz(60);
  diagResults = out;
  btn.disabled = false; btn.textContent = 'Vérifier à nouveau';
};

function renderDiag(list) {
  $('diag-list').innerHTML = list.map((d) => `<li><span>${d.ok ? '✅' : '❌'}</span><span><b>${esc(d.name)}</b> · ${esc(d.info)}</span>${!d.ok && d.tip ? `<small>${esc(d.tip)}</small>` : ''}</li>`).join('');
}

$('btn-report').onclick = async () => {
  const L = levelOf(profile.xp);
  const lines = [
    `Rapport de test Lensfire v${VERSION} · ${new Date().toLocaleString('fr-FR')}`,
    `Appareil : ${navigator.userAgent}`,
    '', 'Téléphone :',
    ...(diagResults.length ? diagResults.map((d) => `- ${d.ok ? 'OK' : 'PROBLÈME'} ${d.name} : ${d.info}`) : ['- (vérification non lancée)']),
    '', 'Tests :',
    ...TESTS.map((x) => `- [${testState.done[x.k] ? 'x' : ' '}] ${x.t}`),
    '', `Profil : niveau ${L}, ${profile.xp} XP, ${profile.zk} zombies, record vague ${profile.best}, ${profile.games} parties`,
    '', 'Remarques :', testState.notes || '(aucune)',
  ];
  const text = lines.join('\n');
  try { await navigator.clipboard.writeText(text); $('report-msg').textContent = 'Rapport copié : colle-le dans un message.'; }
  catch { $('report-msg').textContent = 'Copie impossible : sélectionne le texte ci-dessous.'; $('test-notes').value = text; }
};
document.querySelector('#screen-howto .back').onclick = () => show('home');
document.querySelector('#screen-scores .back').onclick = () => show('home');
$('in-code').addEventListener('input', (e) => { e.target.value = normCode(e.target.value); });

// ---------- Salon ----------
function shareUrl() { return `${location.origin}${location.pathname}?room=${session.code}`; }

const onBuiltin = (st) => builtinMap(st?.arena ? decodeArena(st.arena) : null);
function enterLobby(st = state) {
  $('room-code').textContent = session.code;
  $('share-url').textContent = shareUrl();
  $('host-settings').classList.toggle('hidden', !session.isHost);
  $('lobby-wait').classList.toggle('hidden', session.isHost);
  $('lobby-error').textContent = '';
  renderColors();
  show('lobby');
  if (onBuiltin(st)) return; // carte intégrée : ni caméra, ni détection des corps
  // On prépare tout pendant que les joueurs arrivent.
  ensureCamera().catch((err) => { $('lobby-error').textContent = err.message; });
  initVision().catch(() => {});
}

function renderColors() {
  const grid = $('color-grid'); grid.innerHTML = '';
  for (const c of PALETTE) {
    const b = document.createElement('button');
    b.style.background = css(c.rgb); b.title = c.name; b.setAttribute('aria-label', c.name);
    if (c.rgb.join() === me.color.join()) b.classList.add('sel');
    b.onclick = () => setColor(c.rgb);
    grid.appendChild(b);
  }
  $('my-color-preview').innerHTML = outfitHtml(me).replace(/^<span[^>]*>|<\/span>$/g, '');
}

// Couleur choisie à la main : on ne connaît que le haut.
function setColor(rgb) {
  me.color = rgb; me.bottom = null; store.set('color', rgb); store.set('bottom', null);
  renderColors();
  session?.send({ t: 'color', color: rgb });
}

function sendMyOutfit() {
  if (me.bottom) session?.send({ t: 'outfit', target: session.id, top: me.color, bottom: me.bottom });
}

function renderLobby() {
  const ids = Object.keys(state.players);
  const map = coopMode() ? builtinMap(local.arena) : null, slots = state.settings.slots;
  $('screen-lobby').classList.toggle('easy', !!map);
  $('squad-line').classList.toggle('hidden', !slots);
  if (slots) $('squad-line').textContent = [SQUADS[slots]?.name, map?.name, DIFFICULTY[state.settings.diff]?.name].filter(Boolean).join(' · ');
  $('player-count').textContent = slots ? `(${ids.length}/${slots})` : `(${ids.length})`;
  const list = $('player-list'); list.innerHTML = '';
  let clash = false;
  for (const id of ids) {
    const p = state.players[id];
    const close = !map && ids.some((o) => o !== id && colorDist(p.color, state.players[o].color) < COLOR_MATCH_MAX
      && (!p.bottom || !state.players[o].bottom || colorDist(p.bottom, state.players[o].bottom) < COLOR_MATCH_MAX));
    clash ||= close;
    const li = document.createElement('li');
    if (close) li.classList.add('warn');
    if (id === myId()) li.classList.add('me');
    const tag = map ? p.host ? 'Hôte' : 'Prêt' : close ? 'Tenue trop proche d\'une autre' : !p.bottom ? 'Tenue à scanner' : p.host ? 'Hôte' : 'Prêt';
    const team = teamMode() ? `<span class="team-dot" style="background:${teamCss(p.team)}" title="${teamName(p.team)}"></span>` : '';
    li.innerHTML = `${team}${outfitHtml(p)}<b>${esc(p.name)}</b>${p.host && tag !== 'Hôte' ? '<span class="muted">hôte</span>' : ''}<span class="tag">${tag}</span>`;
    li.dataset.team = teamMode() ? p.team : '';
    list.appendChild(li);
  }
  if (teamMode()) {
    // Tri par équipe pour lire la composition d'un coup d'œil.
    [...list.children].sort((a, b) => a.dataset.team - b.dataset.team).forEach((li) => list.appendChild(li));
  }
  const rl = coopMode() ? rulesText(state.settings.rules) : [];
  $('rules-line').classList.toggle('hidden', !rl.length);
  $('rules-line').innerHTML = rl.length ? `<b>Règles modifiées</b>${rl.map(([n, v]) => `<li><span>${n}</span><i>${v}</i></li>`).join('')}` : '';
  $('btn-rules').classList.toggle('hidden', !coopMode());
  renderObjectiveLobby();
  renderBaseBox();
  renderArenaBox();
  const st = state.settings;
  const need = coopMode() ? 1 : 2;
  if (session.isHost) {
    $('btn-start').disabled = ids.length < need;
    $('btn-start').textContent = ids.length < need ? 'En attente d\'autres joueurs…' : slots > ids.length ? ids.length === 1 ? 'Commencer seul, sans attendre' : `Commencer à ${ids.length}, sans attendre` : `Lancer la partie · ${ids.length} joueur${ids.length > 1 ? 's' : ''}`;
  } else {
    $('lobby-wait').textContent = coopMode()
      ? `En attente de l'hôte… Zombies en coopération (${DIFFICULTY[st.diff]?.name ?? 'Normal'}), ${Math.round(st.duration / 60)} min, ${st.hp} PV.`
      : teamMode()
      ? `En attente de l'hôte… ${MODES[st.mode].name}, ${Math.round(st.duration / 60)} min, ${st.hp} PV.`
      : `En attente de l'hôte… Partie de ${Math.round(st.duration / 60)} min, ${st.hp} PV, zone ${st.zone ? st.zone + ' m' : 'désactivée'}.`;
  }
  if (session.isHost && $('set-mode').value !== st.mode) $('set-mode').value = st.mode;
  $('field-zone').classList.toggle('hidden', teamMode() || coopMode());
  $('field-diff').classList.toggle('hidden', !coopMode());
  // Premier passage dans un salon en mode zombies : l'intro de l'histoire.
  if (coopMode()) ensureZombieView();
  if (coopMode() && !story.introSeen) maybeIntro();
  if (session.isHost && st.diff && $('set-diff').value !== st.diff) $('set-diff').value = st.diff;
  // Si l'hôte a enregistré ma tenue (scannée par un autre joueur), je la garde.
  const mine = state.players[myId()];
  if (mine && (mine.color.join() !== me.color.join() || String(mine.bottom) !== String(me.bottom))) {
    me.color = mine.color; me.bottom = mine.bottom; store.set('color', me.color); store.set('bottom', me.bottom);
    renderColors();
  }
  void clash;
}

// Bloc « Objectif » du salon : règles du mode et pose des points GPS.
function renderObjectiveLobby() {
  const mode = state.settings.mode, box = $('obj-box');
  $('btn-team').classList.toggle('hidden', !teamMode());
  box.classList.toggle('hidden', !teamMode());
  if (!teamMode()) return;
  const mine = state.players[myId()]?.team ?? 0;
  const pts = state.points || { flags: [null, null], hill: null };
  const set = (pt) => (pt ? 'posé' : 'automatique');
  if (mode === 'ctf') {
    $('obj-desc').textContent = `Va toucher le drapeau adverse (à ${OBJ.flagRadius} m près), ramène-le à ta base pendant que ton drapeau y est. ${OBJ.flagCaptures} captures pour gagner. Éliminé, le porteur lâche le drapeau.`;
    $('btn-point-text').textContent = `Poser le drapeau ${TEAMS[mine].name} ici`;
    $('obj-status').innerHTML = [0, 1].map((t) => `<span style="color:${teamCss(t)}">Drapeau ${TEAMS[t].name}</span> : ${set(pts.flags[t])}`).join(' · ');
  } else {
    $('obj-desc').textContent = `Tiens la colline (${OBJ.hillRadius} m de rayon) sans adversaire dessus : 1 point par seconde. ${OBJ.hillTarget} points pour gagner. Si les deux équipes y sont, personne ne marque.`;
    $('btn-point-text').textContent = 'Poser la colline ici';
    $('obj-status').textContent = `Colline : ${pts.hill ? 'posée' : 'au point de départ de l\'hôte'}`;
  }
  if (mode === 'ctf' && (!pts.flags[0] || !pts.flags[1])) $('obj-status').innerHTML += `<br>Sans point posé, les bases sont à ${OBJ.flagSpacing} m au nord et au sud de l'hôte.`;
}

// ---------- Base ----------
function renderBaseBox() {
  const b = myBase;
  let txt = 'Pas encore de base. Va à l\'endroit choisi et pose-la : le téléphone s\'en souvient.';
  if (b) {
    const when = new Date(b.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    txt = `Base posée le ${when}${myPos ? ` · à ${Math.round(distanceM(myPos, b))} m d'ici` : ''}. En mode zombies, elle soigne et recharge les munitions.`;
  }
  $('base-status').textContent = txt;
  $('btn-set-base-text').textContent = b ? 'Déplacer ma base ici' : 'Poser ma base ici';
}

async function placeBase() {
  const pos = myPos || await getPosition();
  if (!pos) { toast('GPS indisponible : impossible de poser la base. Réessaie dehors.', 2500); return false; }
  myBase = { lat: pos.lat, lon: pos.lon, at: Date.now() };
  store.set('base', myBase);
  session?.send({ t: 'base', lat: myBase.lat, lon: myBase.lon });
  play('base'); buzz([30, 40, 30]);
  toast('Base posée ici · gardée dans ce téléphone', 2200);
  renderProfile();
  return true;
}

$('btn-set-base').onclick = async () => {
  const b = $('btn-set-base'); b.disabled = true; $('btn-set-base-text').textContent = 'Position GPS…';
  await placeBase();
  b.disabled = false; renderBaseBox();
};

$('btn-team').onclick = () => {
  const p = myPlayer(); if (!p) return;
  session?.send({ t: 'team', team: p.team ? 0 : 1 });
};

$('btn-point').onclick = async () => {
  const b = $('btn-point'); b.disabled = true;
  $('btn-point-text').textContent = 'Position GPS…';
  const pos = await getPosition();
  b.disabled = false;
  if (!pos) { $('lobby-error').textContent = 'GPS indisponible. Autorise la localisation et réessaie dehors.'; renderObjectiveLobby(); return; }
  $('lobby-error').textContent = '';
  session?.send({ t: 'point', kind: state.settings.mode === 'ctf' ? 'flag' : 'hill', ...pos });
  toast('Point GPS enregistré');
};

$('btn-share').onclick = async () => {
  const url = shareUrl();
  const text = `Rejoins ma partie Lensfire ! Code : ${session.code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Lensfire', text, url });
    else { await navigator.clipboard.writeText(url); const l = $('btn-share').querySelector('span'); l.textContent = 'Lien copié'; setTimeout(() => { l.textContent = 'Partager'; }, 2000); }
  } catch { /* partage annulé */ }
};

for (const [id, key] of [['set-duration', 'duration'], ['set-zone', 'zone'], ['set-hp', 'hp'], ['set-hide', 'hide']]) {
  $(id).onchange = () => session?.game?.setSettings({ [key]: +$(id).value });
}
$('set-mode').onchange = () => { session?.game?.setSettings({ mode: $('set-mode').value }); shareRules(); };
$('set-diff').onchange = () => session?.game?.setSettings({ diff: $('set-diff').value });

function getPosition(timeout = 8000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 5000 },
    );
  });
}

$('btn-start').onclick = async () => {
  if (!session?.isHost) return;
  unlockAudio();
  const g = session.game;
  g.setSettings({ rules: rulesFrom(), mode: $('set-mode').value, diff: $('set-diff').value, duration: +$('set-duration').value, zone: +$('set-zone').value, hp: +$('set-hp').value, hide: +$('set-hide').value });
  const team = isTeamMode(g.s) || isCoop(g.s);
  let center = null;
  if ((team || g.s.settings.zone > 0) && !onBuiltin(g.s)) {
    $('btn-start').disabled = true; $('btn-start').textContent = 'Position GPS…';
    center = await getPosition();
    if (!center && !team) $('lobby-error').textContent = 'GPS indisponible : la partie se joue sans zone.';
    if (!center && isCoop(g.s)) toast('GPS indisponible : tous les joueurs seront considérés au même endroit.', 3500);
  }
  const problem = g.startProblem(center);
  if (problem || !g.start(center)) { $('lobby-error').textContent = problem || 'Impossible de lancer la partie.'; renderLobby(); }
};

$('btn-leave').onclick = () => { closeSession(); state = null; show('home'); };

// ---------- Scan d'une tenue ----------
// On vise un joueur : la détection du corps relève la couleur du haut et du bas.
let scanTimer = 0, scanned = null;
$('btn-scan').onclick = async () => {
  try { await ensureCamera(); } catch (err) { $('lobby-error').textContent = err.message; return; }
  const sv = $('scan-video'); sv.srcObject = stream; sv.play().catch(() => {});
  const sel = $('scan-target');
  sel.innerHTML = Object.entries(state.players).map(([id, p]) => `<option value="${esc(id)}">${esc(p.name)}${id === myId() ? ' (moi)' : ''}</option>`).join('');
  sel.value = myId();
  scanned = null; $('btn-scan-ok').disabled = true;
  $('scan-preview').innerHTML = '<i class="none"></i><i class="none"></i>';
  show('scan');
  initVision().catch(() => {});
  scanTimer = setInterval(() => {
    const status = $('scan-status');
    if (!visionReady()) { status.textContent = 'Chargement de la détection…'; return; }
    const o = sv.readyState >= 2 ? scanOutfit(sv) : null;
    if (!o) { status.textContent = 'Personne en vue. Recule pour voir le joueur de la tête aux genoux.'; return; }
    scanned = o; $('btn-scan-ok').disabled = false;
    status.textContent = o.bottom ? 'Tenue détectée. Valide quand les couleurs sont bonnes.' : 'Haut détecté. Recule un peu pour voir aussi le bas.';
    $('scan-preview').innerHTML = `<i style="background:${css(o.top)}"></i><i ${o.bottom ? `style="background:${css(o.bottom)}"` : 'class="none"'}></i>`;
  }, 200);
};
function closeScan() { clearInterval(scanTimer); $('scan-video').srcObject = null; show('lobby'); }
$('btn-scan-ok').onclick = () => {
  if (scanned) {
    const target = $('scan-target').value;
    if (target === myId()) { me.color = scanned.top; me.bottom = scanned.bottom; store.set('color', me.color); store.set('bottom', me.bottom); renderColors(); }
    session?.send({ t: 'outfit', target, top: scanned.top, bottom: scanned.bottom });
  }
  closeScan();
};
$('btn-scan-cancel').onclick = closeScan;

function ensureZombieView() {
  if (!zombieView) { zombieView = createZombieView($('zombie-canvas')); zombieView.setArena(local.arena); zombieView.setLow(perf.low); }
  return zombieView;
}

// ---------- Carte du lieu (analysée par l'hôte, reçue par tous) ----------
// Foule Recast/Detour côté hôte (js/nav.js), sauf avec ?nav=astar. En cas d'échec, l'hôte garde son calcul A*.
async function syncCrowd() {
  const g = session?.isHost ? session.game : null, a = g?.arena;
  if (params.get('nav') === 'astar' || !g?.setCrowd) return; // (les pages ?demo= n'ont pas de vraie partie)
  g.setCrowd(null);
  if (!a) return;
  try {
    const crowd = await (await import('./nav.js')).createCrowdNav(a, { scaleOf: (k) => ZOMBIE.kinds[k]?.scale || 1 });
    if (session?.game === g && g.arena === a) g.setCrowd(crowd); else crowd.destroy();
  } catch (err) { console.warn('Recast indisponible, calcul A* conservé', err); }
}

function syncArena() {
  const v = state?.arenaV ?? 0;
  if (v === local.arenaV) return;
  local.arenaV = v;
  local.arena = state.arena ? decodeArena(state.arena) : null;
  local.spot = null;
  const map = builtinMap(local.arena);
  if (map) loadScenery(map).catch((err) => toast('Carte impossible à charger. Vérifie ta connexion et réessaie.', 5000) || console.error(err));
  zombieView?.setArena(local.arena);
  syncCrowd();
  if (state.phase === 'lobby') renderArenaBox();
}

function drawArenaMini(cv, a) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height;
  c.clearRect(0, 0, W, H);
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const [x, y] of a.poly) { minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y); }
  const k = Math.min(W / (maxx - minx || 1), H / (maxy - miny || 1)) * 0.88, cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
  const P = (x, y) => [W / 2 + (x - cx) * k, H / 2 - (y - cy) * k];
  c.beginPath(); a.poly.forEach(([x, y], i) => { const [u, v] = P(x, y); i ? c.lineTo(u, v) : c.moveTo(u, v); }); c.closePath();
  c.fillStyle = 'rgba(155, 225, 93, .12)'; c.fill();
  c.strokeStyle = a.kind === 'indoor' ? '#f1ece2' : '#9be15d'; c.lineWidth = 2; c.setLineDash(a.kind === 'indoor' ? [] : [6, 4]); c.stroke(); c.setLineDash([]);
  for (const o of a.obs) {
    const [u, v] = P(o.x, o.y);
    c.save(); c.translate(u, v); c.rotate(-o.r); c.fillStyle = o.h >= 1.2 ? 'rgba(224, 69, 58, .85)' : 'rgba(224, 164, 88, .85)';
    c.fillRect((-o.w / 2) * k, (-o.d / 2) * k, o.w * k, o.d * k); c.restore();
  }
  if (a.spot) { const [u, v] = P(a.spot.x, a.spot.y); c.fillStyle = '#4aa8ff'; c.beginPath(); c.arc(u, v, 5, 0, 7); c.fill(); }
}

// Bloc « Lieu de jeu » du salon : l'hôte analyse, les invités voient la carte reçue.
function renderArenaBox() {
  const show = coopMode();
  $('arena-box').classList.toggle('hidden', !show);
  if (!show) return;
  const a = local.arena, host = session?.isHost;
  $('arena-mini').classList.toggle('hidden', !a);
  if (a) drawArenaMini($('arena-mini'), a);
  $('arena-status').textContent = a
    ? `${arenaLabel(a)}.${host ? '' : ' Carte reçue de l\'hôte : tu n\'as rien à analyser.'}${a.kind === 'indoor' && !host ? ' Au début de la partie, place-toi à côté de l\'hôte.' : ''}`
    : host ? 'Facultatif : tu peux lancer la partie directement. Si tu analyses le lieu, les zombies contourneront les murs et les meubles, et les autres joueurs recevront ta carte.'
      : 'L\'hôte n\'a pas encore analysé le lieu. Tu n\'as rien à faire : sa carte te sera envoyée.';
  const map = builtinMap(a);
  if (map) $('arena-status').textContent = `${map.name}. Rien à scanner : tout le monde part de l'entrée et marche au joystick.`;
  $('btn-arena').classList.toggle('hidden', !host || !!map);
  $('btn-arena-text').textContent = a ? 'Changer de lieu' : 'Analyser le lieu ou choisir une carte';
  // Joueur à distance : possible seulement pour un invité, et quand l'hôte a une carte.
  const me = state?.players?.[myId()];
  $('remote-row').classList.toggle('hidden', !a || host || !!map);
  $('in-remote').checked = !!me?.remote;
  if (a && !map && !host && me?.remote) $('arena-status').textContent = `${arenaLabel(a)}. Tu joues à distance : tu apparaîtras dans la carte de l'hôte, rien à analyser ni à aligner.`;
}
$('in-remote').onchange = () => session?.send({ t: 'remote', on: $('in-remote').checked });

$('btn-arena').onclick = async () => {
  if (!session?.isHost) return;
  unlockAudio();
  const res = await openArenaScan({ allowSkip: true, current: local.arena, ...scanCamera });
  // Le scan 3D a pu fermer la caméra : on la rouvre pour la partie.
  if (session) ensureCamera().catch((err) => { $('lobby-error').textContent = err.message; });
  if (!res || !session) return;
  session.send({ t: 'arena', arena: res.arena ? encodeArena(res.arena) : null });
};

// Invité dans un lieu fermé : il se place à côté de l'hôte (pas de GPS à l'intérieur).
function alignSpot() {
  const a = local.arena, base = a?.spot || { x: 0, y: 0 }, h = (getHeading() ?? 0) * Math.PI / 180;
  return nearestWalkable(a, base.x + Math.cos(h) * 0.7, base.y - Math.sin(h) * 0.7);
}
$('btn-align').onclick = () => {
  if (!local.arena) return;
  local.spot = alignSpot();
  session?.send({ t: 'spot', x: local.spot.x, y: local.spot.y });
  $('align-box').classList.add('hidden');
  toast('Aligné sur l\'hôte', 1400);
};
$('btn-align-skip').onclick = () => $('align-box').classList.add('hidden');

// Ma position sur la carte quand le GPS ne sert pas (lieu fermé) : même règle que l'hôte.
function arenaSpot() {
  const a = local.arena;
  if (local.spot) return local.spot;
  if (session?.isHost || state.players[myId()]?.host) return a.spot || { x: 0, y: 0 };
  const i = Object.keys(state.players).indexOf(myId()), ang = (i * 2.1) % (Math.PI * 2), b = a.spot || { x: 0, y: 0 };
  return nearestWalkable(a, b.x + Math.cos(ang) * 0.8, b.y + Math.sin(ang) * 0.8);
}

// Munitions de départ, selon les règles de la partie.
const AMMO = { half: 0.5, normal: 1, double: 2, inf: Infinity };
const startReserve = (w) => (training ? Infinity : Math.round(w.reserve * AMMO[rules().ammo]));

// ---------- Réception de l'état ----------
function onState(s) {
  if (!s) return;
  const prev = local.phase;
  state = s;
  syncArena();
  local.clockOffset = s.now - Date.now();
  syncVoice(s.players);
  local.phase = s.phase;
  if (s.phase === 'lobby') {
    if (prev !== 'lobby') { leaveGame(); show('lobby'); }
    renderLobby();
  } else if (s.phase === 'countdown' || s.phase === 'playing') {
    if (!local.inGame && myPlayer()) startGame();
    if (prev === 'countdown' && s.phase === 'playing') { play('go'); buzz(200); }
    renderHud();
  } else if (s.phase === 'ended') {
    if (prev !== 'ended') showEnd();
  }
}

function onEvent(ev) {
  if (ev.e === 'chat') { onChat(ev); return; }
  const id = myId(), P = state?.players || {};
  const nm = (pid) => esc(P[pid]?.name ?? '?');
  if (ev.e === 'hurt') {
    if (ev.victim === id) {
      const f = $('damage-flash'); f.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on')));
      play(ev.cause === 'zombie' ? 'zattack' : 'hurt'); buzz(ev.cause === 'zone' || ev.cause === 'storm' ? 40 : ev.cause === 'zombie' ? [90, 40, 120] : 120, 'hurt'); shake(0.7);
      if (ev.cause === 'zone') toast('Tu es hors zone ! Reviens vers le centre.', 1500);
      local.healStart = 0;
    }
  } else if (ev.e === 'kill') {
    const cause = { zone: 'la zone', storm: 'la tempête', left: 'déconnexion', zombie: 'un zombie' }[ev.cause];
    const line = document.createElement('div');
    line.innerHTML = ev.killer
      ? `<span class="k">${nm(ev.killer)}</span><span class="x${ev.head ? ' head' : ''}">${ev.head ? 'TÊTE' : '›'}</span><span class="v">${nm(ev.victim)}</span>`
      : `<span class="v">${nm(ev.victim)}</span><span class="x">›</span><span class="v">${cause || '?'}</span>`;
    $('killfeed').prepend(line); setTimeout(() => line.remove(), 6000);
    if (ev.killer === id) {
      play('kill'); buzz([60, 40, 60]); flashHit('kill');
      toast(`${P[ev.victim]?.name ?? '?'} éliminé · bouclier, munitions et soin récupérés`);
      addAmmo(RULES.killAmmo);
    }
    if (ev.victim === id) {
      play('dead'); buzz(600, 'hurt');
      $('dead-by').textContent = ev.killer ? `par ${P[ev.killer]?.name ?? '?'}` : `par ${cause || '?'}`;
    }
  } else if (ev.e === 'flag') {
    const myTeam = myPlayer()?.team;
    const fl = `<span class="v" style="color:${teamCss(ev.team)}">drapeau ${TEAMS[ev.team].name}</span>`;
    const by = ev.by ? `<span class="k">${nm(ev.by)}</span>` : '';
    const verb = { take: 'prend le', drop: 'lâche le', capture: 'capture le', return: 'ramène le' }[ev.act];
    const line = document.createElement('div');
    line.innerHTML = ev.by ? `${by}<span class="v">${verb}</span>${fl}` : `${fl}<span class="v">retourne à sa base</span>`;
    $('killfeed').prepend(line); setTimeout(() => line.remove(), 6000);
    if (ev.act === 'take' && ev.by === id) { toast('Tu as le drapeau ! Ramène-le à ta base.', 3500); play('supply'); buzz([80, 50, 80]); }
    else if (ev.act === 'take' && ev.team === myTeam) { toast('Ton drapeau a été volé !', 2500); play('beep'); buzz(150); }
    else if (ev.act === 'capture') {
      const scorer = 1 - ev.team;
      toast(`${teamName(scorer)} marque !`, 2500);
      play(scorer === myTeam ? 'win' : 'dead'); buzz(scorer === myTeam ? [60, 40, 60, 40, 120] : 300);
    } else if (ev.act === 'return' && ev.team === myTeam) { play('supply'); }
  } else if (ev.e === 'hill') {
    const myTeam = myPlayer()?.team;
    if (ev.contested) { toast('Colline contestée', 1500); play('beep'); }
    else if (ev.team >= 0) { toast(ev.team === myTeam ? 'Ton équipe tient la colline' : `${teamName(ev.team)} prend la colline`, 1800); play(ev.team === myTeam ? 'supply' : 'beep'); }
  } else if (onZombieEvent(ev, id, nm)) {
    // géré par le mode zombies
  } else if (ev.e === 'respawn' && ev.id === id) {
    respawnLocal();
  } else if (ev.e === 'supply') {
    if (myPlayer()?.alive) { addAmmo(RULES.supplyAmmo); play('supply'); toast('Ravitaillement · munitions et 1 kit de soin'); }
  } else if (ev.e === 'heal' && ev.id === id) {
    play('heal');
  } else if (ev.e === 'radar') {
    if (ev.id === id) {
      play('radar'); buzz(40);
      toast(`Radar actif · ennemis visibles ${Math.round(RULES.radarTime / 1000)} s`, 1800);
    } else if (myPlayer()?.alive) {
      const mine = myPlayer(), ally = mine.team != null && P[ev.id]?.team === mine.team;
      if (!ally) { play('radar'); buzz([30, 60, 30]); toast(`${P[ev.id]?.name ?? '?'} a lancé un radar : tu es repéré !`, 2200); }
    }
  }
}

// ---------- Événements du mode zombies ----------
function feed(html) {
  const line = document.createElement('div'); line.innerHTML = html;
  $('killfeed').prepend(line); setTimeout(() => line.remove(), 6000);
}

// Sous-titres des sons (accessibilité) : le bruit et sa direction.
const SOUND_TEXT = { groan: 'Grognement', zattack: 'Un zombie frappe', zdie: 'Un zombie tombe', drone: 'Un drone approche', dcharge: 'Un drone te vise', boom: 'Explosion' };
let capT = 0;
function caption(name, rel) {
  if (!opt.captions || !SOUND_TEXT[name]) return;
  const side = Math.abs(rel) < 40 ? 'devant toi' : Math.abs(rel) > 140 ? 'derrière toi' : rel > 0 ? 'à droite' : 'à gauche';
  const el = $('captions'); el.textContent = `${SOUND_TEXT[name]} · ${side}`; el.classList.add('on');
  clearTimeout(capT); capT = setTimeout(() => el.classList.remove('on'), 1800);
}

// Annonces de série : plusieurs zombies en moins de 4 secondes.
const STREAKS = { 2: 'Doublé', 3: 'Triplé', 4: 'Quadruplé', 5: 'Carnage' };
function streak(now) {
  local.combo = now - (local.lastKill || -1e9) < 4000 ? local.combo + 1 : 1; local.lastKill = now;
  if (!opt.streaks || local.combo < 2) return;
  const el = $('streak'); el.querySelector('b').textContent = STREAKS[Math.min(5, local.combo)]; el.querySelector('span').textContent = `×${local.combo}`;
  el.dataset.n = Math.min(5, local.combo); restartAnim(el, 'on');
}

// Son « dans l'espace » : volume selon la distance, gauche/droite selon la direction.
function spatial(name, zid) {
  const z = state?.zombies?.find((q) => q.id === zid), m = local.meLocal;
  if (!z || !m) { play(name); return; }
  const dx = z.x - m.x, dy = z.y - m.y, d = Math.hypot(dx, dy);
  const h = getHeading();
  const rel = h === null ? 0 : ((Math.atan2(dx, dy) / (Math.PI / 180) - h + 540) % 360) - 180;
  const a = rel * Math.PI / 180; caption(name, rel);
  play(name, { vol: Math.max(0.15, 1 - d / 35), at: [Math.sin(a), 0.1, -Math.cos(a)] });
}

function gainXp(amount) {
  const before = levelOf(profile.xp);
  profile.xp += amount; saveProfile();
  const after = levelOf(profile.xp);
  if (after > before) {
    play('levelup'); buzz([80, 50, 80, 50, 200]);
    const gun = Object.keys(WEAPON_UNLOCK).find((k) => WEAPON_UNLOCK[k] > before && WEAPON_UNLOCK[k] <= after);
    toast(gun ? `Niveau ${after} atteint ! Nouvelle arme : ${WEAPONS[gun].name}` : `Niveau ${after} atteint !`, 3200);
    restartAnim($('xp-row'), 'up');
  }
  renderXp();
}

function renderXp() {
  const L = levelOf(profile.xp), a = xpForLevel(L), b = xpForLevel(L + 1);
  $('xp-level').textContent = `Niv. ${L}`;
  $('xp-fill').style.width = `${Math.min(100, ((profile.xp - a) / (b - a)) * 100)}%`;
  $('xp-text').textContent = `${profile.xp - a}/${b - a} XP`;
}

function onZombieEvent(ev, id, nm) {
  switch (ev.e) {
    case 'wave':
      play('wave'); buzz(ev.boss ? [300, 100, 300, 100, 500] : [200, 100, 200]);
      toast(ev.boss ? `Vague ${ev.n} · le ${ZOMBIE.kinds.boss.name} arrive !` : `Vague ${ev.n} · ${ev.count} zombies arrivent !`, ev.boss ? 4000 : 2600);
      return true;
    case 'waveclear':
      play('supply'); toast(`Vague ${ev.n} repoussée · prochaine dans ${rules().pause} s`, 2600);
      return true;
    case 'zhurt':
      if (ev.by !== id) zombieView?.flash(ev.zid, ev.head);
      return true;
    case 'zattack':
      spatial('zattack', ev.zid);
      if (ev.victim === id) { local.hitBy = ev.zid; local.hitUntil = performance.now() + 900; }
      return true;
    case 'dcharge':
      zombieView?.charge(ev.zid, ZOMBIE.kinds.drone.charge, ev.victim); spatial('dcharge', ev.zid);
      if (ev.victim === id) {
        local.hitBy = ev.zid; local.hitUntil = performance.now() + ZOMBIE.kinds.drone.charge; buzz([25, 60, 25], 'hurt');
        if (!local.droneTold) { local.droneTold = true; toast('Un drone te vise : tire dessus ou cache-toi !', 2600); }
      }
      return true;
    case 'dstop': zombieView?.charge(ev.zid, 0); return true;
    case 'dshot': zombieView?.laser(ev.zid, ev.victim); spatial('dshot', ev.zid); return true;
    case 'zkill': {
      const kind = ZOMBIE.kinds[ev.kind]?.name || 'Zombie';
      feed(`<span class="k">${nm(ev.by)}</span><span class="x${ev.head ? ' head' : ''}">${ev.head ? 'TÊTE' : '›'}</span><span class="v">${kind}</span>`);
      spatial(ZOMBIE.kinds[ev.kind]?.fly ? 'boom' : 'zdie', ev.zid);
      if (ev.by === id) { flashHit('kill'); buzz([40, 30, 60]); streak(performance.now()); if (local.run) { local.run.zk++; if (ev.head) local.run.hs++; } }
      return true;
    }
    case 'xp':
      if (ev.id === id) {
        gainXp(ev.amount);
        if (ev.why !== 'mission') { play('xp'); floaterXp(`+${ev.amount} XP`); }
      }
      return true;
    case 'pick':
      if (ev.id === id) {
        const def = ITEMS.kinds[ev.kind];
        if (def?.ammo) addAmmo(def.ammo);
        play('pickup'); buzz([20, 30, 20]);
        toast(`${def?.name ?? 'Objet'} ramassé${def?.hp ? ` · +${def.hp} PV` : def?.shield ? ` · +${def.shield} bouclier` : def?.ammo ? ' · munitions' : ''}`, 1600);
      }
      return true;
    case 'mission':
      if (ev.id === id) {
        play('mission'); buzz([60, 40, 60, 40, 160]); if (local.run) local.run.mis++;
        toast(`Mission accomplie : ${MISSIONS[ev.i]?.text ?? ''} · +${ev.xp} XP`, 3200);
      }
      return true;
    case 'secret':
      if (ev.id === id) {
        const ch = CHAPTERS.find((c) => c.n === ev.n);
        const fresh = story.unlock(ev.n);
        play('secret'); buzz([80, 60, 80, 60, 240]);
        toast(fresh ? `Mission secrète réussie ! Chapitre ${ev.n} débloqué : « ${ch?.title ?? ''} », à lire à la fin de la partie.` : `Mission secrète réussie à nouveau (chapitre ${ev.n} déjà débloqué).`, 4500);
        if (fresh) local.newChapter = ev.n;
      }
      return true;
    case 'atbase':
      if (ev.id === id) { play('base'); buzz(40); toast('Tu es à ta base : soin et munitions', 1800); }
      return true;
    case 'baseammo':
      if (ev.id === id) { addAmmo(BASE.ammo); play('reload'); }
      return true;
    default:
      return false;
  }
}

function floaterXp(text) {
  if (!opt.xpBar) return;
  const f = document.createElement('div');
  f.className = 'floater xp'; f.textContent = text;
  f.style.setProperty('--dx', `${Math.round(Math.random() * 40 - 20)}px`);
  $('floaters').appendChild(f); setTimeout(() => f.remove(), 800);
}

// Retour en jeu après une élimination (modes à objectif) : chargeurs pleins.
function respawnLocal() {
  for (const [k, w] of Object.entries(WEAPONS)) { local.ammo[k] = w.mag; local.reserve[k] = Math.max(local.reserve[k], startReserve(w)); }
  local.reloading = false; weaponView?.setReloading(false);
  renderAmmo(); play('go'); buzz(150); toast('De retour en jeu !', 1500);
}

function addAmmo(pack) {
  for (const [w, n] of Object.entries(pack)) if (local.reserve[w] !== Infinity) local.reserve[w] = Math.max(local.reserve[w], Math.min(WEAPONS[w].reserve * 2, local.reserve[w] + n));
  renderAmmo();
}

// ---------- Partie ----------
async function startGame() {
  local.inGame = true; guardBack();
  local.weapon = coopMode() ? weaponOrder().at(Math.min(1, weaponOrder().length - 1)) : 'rifle'; local.aiming = false; local.firing = false; local.reloading = false;
  local.combo = 0; local.lastKill = 0; local.walk = 0; local.walkF = 0; local.moving = 0; local.shake = 0; local.shotUntil = 0;
  local.lastShot = 0; local.healStart = 0; local.bodies = []; local.score = 0; local.lastCount = null;
  for (const [k, w] of Object.entries(WEAPONS)) { local.ammo[k] = w.mag; local.reserve[k] = startReserve(w); }
  document.body.classList.add('in-game');
  document.body.classList.remove('dead', 'low-hp', 'aiming', 'scoped');
  $('stage').classList.remove('hidden');
  $('killfeed').innerHTML = '';
  $('tap-hint').classList.remove('gone');
  clearTimeout(local.hintT); local.hintT = setTimeout(() => $('tap-hint').classList.add('gone'), 10000);
  $('dead-overlay').classList.add('hidden');
  $('dead-note').textContent = 'Tu peux regarder la suite de la partie.';
  $('countdown').querySelector('small').textContent = coopMode() ? 'Les zombies arrivent' : teamMode() ? 'Rejoins ta base' : 'Cachez-vous';
  for (const s of SCREENS) $('screen-' + s).classList.add('hidden');
  const coop = coopMode();
  document.body.classList.toggle('coop', coop);
  $('btn-chat').classList.toggle('hidden', !session || !!session.solo);
  $('xp-row').classList.toggle('hidden', !coop);
  local.meLocal = null; local.aimItem = null; local.zscreen = []; local.newChapter = 0;
  if (coop) {
    if (!story.introSeen && !local.fakeBodies) maybeIntro();
    ensureZombieView();
    renderXp();
    local.remote = !!(local.arena && state.players[myId()]?.remote);
    local.rpos = null; local.trail = []; local.joy = { x: 0, y: 0 }; local.lastMv = 0;
    local.map = local.remote ? builtinMap(local.arena) : null;
    zombieView.setVirtual(local.remote && !local.map);
    zombieView.setScenery(local.map?.scenery || null);
    if (local.map && !local.map.scenery) { const map = local.map; toast(`${map.name}…`, 3000); loadScenery(map).then((sc) => { if (local.map === map) zombieView.setScenery(sc); }).catch(() => {}); }
    setTouchLook(!!local.map && opt.look === 'touch'); setVirtualHeading(local.map ? 0 : null);
    document.body.classList.toggle('builtin', !!local.map);
    document.body.classList.toggle('remote', local.remote);
    $('joy').classList.toggle('hidden', !local.remote);
    $('tap-hint').textContent = local.remote ? local.map ? opt.look === 'gyro' ? 'Joystick pour marcher · bouge le téléphone pour viser' : 'Joystick à gauche · glisse le doigt à droite pour viser' : 'Joystick pour bouger · tourne le téléphone pour regarder' : 'Bouton FEU ou touche l\'écran pour tirer';
    $('align-box').classList.toggle('hidden', !(local.arena?.kind === 'indoor' && !session?.isHost && !local.spot && !local.remote));
    profile.games++; saveProfile();
    local.run = { zk: 0, hs: 0, mis: 0, shots: 0, hits: 0, t0: Date.now() };
    if (myBase && !local.map) session?.send({ t: 'base', lat: myBase.lat, lon: myBase.lon });
  }
  weaponView ||= createWeaponView($('weapon-canvas'));
  weaponView.setReloading(false);
  setAmbience(local.map?.id);
  applyWeapon(); renderHud(); keepAwake();
  requestAnimationFrame(loop);

  // Carte intégrée : ni GPS ni demande d'autorisation au milieu du jeu.
  if (session && navigator.geolocation && geoWatch === null && !local.fakeBodies && !local.map) {
    geoWatch = navigator.geolocation.watchPosition(
      (p) => {
        // Point trop imprécis (intérieur, immeubles) : ignoré si on a déjà mieux.
        myAccuracy = p.coords.accuracy;
        if (myPos && p.coords.accuracy > opt.gpsAcc) return;
        myPos = smoothGps(myPos, { lat: p.coords.latitude, lon: p.coords.longitude }, p.coords.accuracy);
      },
      () => {}, { enableHighAccuracy: true, maximumAge: 2000 },
    );
  }
  if (coop && !local.fakeBodies) {
    // Sans boussole, les zombies ne peuvent pas suivre les mouvements du téléphone.
    setTimeout(() => {
      if (local.inGame && coopMode() && !sensorLive()) {
        nudgeHeading(0, 0);
        if (local.map) return; // vue au doigt, en attendant le capteur
        toast('Boussole indisponible : fais glisser ton doigt sur l\'écran pour tourner la vue. Sur iPhone, autorise « Mouvement et orientation » puis recharge.', 6000);
      }
    }, 4000);
  }
  if (local.fakeBodies || local.map) return; // démo ou carte intégrée : pas de caméra
  try {
    await ensureCamera();
    // Mode zombies : pas besoin de détecter les corps (pas de tir entre joueurs).
    if (coop) return;
    if (!visionReady()) { toast('Chargement de la détection des corps…', 15000); await initVision(); toast('Détection prête !', 1200); }
  } catch (err) {
    toast(err.message || 'Erreur de chargement de la détection.', 8000);
  }
}

function leaveGame() {
  if (!local.inGame) return;
  touches.release(); openPanel(false); setAmbience(null); $('captions').classList.remove('on'); $('streak').classList.remove('on');
  local.inGame = false; local.firing = false;
  $('align-box').classList.add('hidden');
  $('joy').classList.add('hidden'); document.body.classList.remove('remote');
  local.remote = false; local.map = null; zombieView?.setVirtual(false); zombieView?.setScenery(null);
  setVirtualHeading(null); document.body.classList.remove('builtin');
  if (local.run) { flushRun(); saveProfile(); }
  document.body.classList.remove('in-game', 'dead', 'low-hp', 'aiming', 'scoped', 'coop');
  $('stage').classList.add('hidden');
  $('btn-fire').classList.remove('down');
  openChat(false);
  $('view').style.transform = '';
  if (geoWatch !== null) { navigator.geolocation.clearWatch(geoWatch); geoWatch = null; }
  myPos = null;
  wakeLock?.release?.().catch(() => {});
}

function askQuit() {
  if (opt.quitConfirm && Date.now() - quitArmed > 2500) { quitArmed = Date.now(); toast('Appuie encore une fois pour quitter la partie.'); return; }
  leaveGame();
  if (training) { training = false; state = null; } else { closeSession(); state = null; }
  local.phase = null;
  show('home');
}
press($('btn-quit'), askQuit);

const canPlay = () => local.inGame && !panelOpen && state?.phase === 'playing' && myPlayer()?.alive;

// ---------- Armes ----------
const zoomOf = (w) => 1 + (w.zoom - 1) * opt.zoom / 100;
const aimZoom = () => (local.aiming ? zoomOf(WEAPONS[local.weapon]) : 1);
const headMult = () => HIT_MULT.head * rules().head / 200;
function applyWeapon() {
  const w = WEAPONS[local.weapon];
  weaponView?.setWeapon(local.weapon);
  $('weapon-name').textContent = w.name;
  applyAim(); renderAmmo();
}

function applyAim() {
  const w = WEAPONS[local.weapon];
  document.body.classList.toggle('aiming', local.aiming);
  document.body.classList.toggle('scoped', local.aiming && w.scope);
  $('scope').classList.toggle('hidden', !(local.aiming && w.scope));
  $('btn-aim').classList.toggle('active', local.aiming);
  $('view').style.transform = local.aiming ? `scale(${zoomOf(w)})` : '';
  weaponView?.setAim(local.aiming, local.aiming && w.scope);
}

function renderAmmo() {
  const w = WEAPONS[local.weapon], res = local.reserve[local.weapon];
  $('ammo-cur').textContent = local.ammo[local.weapon];
  $('ammo-res').textContent = res === Infinity ? '∞' : res;
  $('ammo').classList.toggle('empty', local.ammo[local.weapon] === 0);
  weaponView?.setAmmo(local.ammo[local.weapon], res, w.mag);
}

function startReload() {
  const k = local.weapon, w = WEAPONS[k];
  if (local.reloading || local.ammo[k] >= w.mag || local.reserve[k] <= 0 || !canPlay()) return;
  const ms = w.reload * rules().reload / 100;
  local.reloading = true; local.reloadStart = performance.now(); local.reloadUntil = local.reloadStart + ms;
  local.healStart = 0;
  weaponView?.setReloading(true, ms); reloadSounds(k, ms, local.reloadStart);
  if (local.aiming && w.scope) { local.aiming = false; applyAim(); }
}

function finishReload() {
  const k = local.weapon, w = WEAPONS[k];
  const n = Math.min(w.mag - local.ammo[k], local.reserve[k]);
  local.ammo[k] += n; local.reserve[k] -= n;
  local.reloading = false;
  weaponView?.setReloading(false); renderAmmo();
}

// Sons du rechargement, calés sur l'animation (chargeur dehors, dedans, armement).
function reloadSounds(k, ms, startedAt) {
  const steps = k === 'shotgun' ? [[0.25, 'shell'], [0.45, 'shell'], [0.65, 'shell'], [0.84, 'pump']]
    : k === 'sniper' ? [[0.22, 'magout'], [0.6, 'magin'], [0.8, 'bolt']]
      : [[0.2, 'magout'], [0.58, 'magin'], [0.84, k === 'pistol' ? 'slide' : 'rack']];
  for (const [f, name] of steps) {
    setTimeout(() => { if (local.reloading && local.reloadStart === startedAt) play(name); }, f * ms);
  }
}

// Armes disponibles : en mode zombies, débloquées selon le niveau du profil.
function weaponOrder() {
  if (!coopMode()) return WEAPON_ORDER;
  const L = rules().guns ? Infinity : levelOf(profile.xp);
  return COOP_WEAPON_ORDER.filter((k) => (WEAPON_UNLOCK[k] ?? 1) <= L);
}

function switchWeapon(to) {
  if (!local.inGame) return;
  const order = weaponOrder();
  if (order.length < 2) { // une seule arme débloquée : on dit quand vient la suivante
    const [k, n] = Object.entries(WEAPON_UNLOCK).filter(([, q]) => q > levelOf(profile.xp)).sort((x, y) => x[1] - y[1])[0] || [];
    if (k) toast(`Prochaine arme au niveau ${n} : ${WEAPONS[k].name}`, 1800);
    return;
  }
  local.reloading = false; weaponView?.setReloading(false);
  local.aiming = false; local.healStart = 0;
  local.weapon = order.includes(to) ? to : order[(order.indexOf(local.weapon) + 1) % order.length];
  weaponView?.swap(); play('swap');
  applyWeapon();
  local.lastShot = performance.now() - WEAPONS[local.weapon].rate + 300; // court délai après changement
}

// Chargeur vide : on recharge, ou on prend une arme qui a encore des munitions.
function emptied(k) {
  if (local.reserve[k] > 0) { if (opt.autoReload) startReload(); else toast('Chargeur vide : appuie sur recharger.', 1200); return; }
  const next = opt.autoSwitch && weaponOrder().find((x) => x !== k && local.ammo[x] + local.reserve[x] > 0);
  if (next) switchWeapon(next); else toast('Plus de munitions : change d\'arme !', 1200);
}

function restartAnim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

function flashHit(kind) {
  const h = $('hitmarker');
  h.classList.toggle('head', kind === 'head'); h.classList.toggle('kill', kind === 'kill');
  restartAnim(h, 'on');
}

function floater(text, head) {
  if (!opt.dmgNum) return;
  const f = document.createElement('div');
  f.className = 'floater' + (head ? ' head' : ''); f.textContent = text;
  f.style.setProperty('--dx', `${Math.round(Math.random() * 60 - 10)}px`);
  $('floaters').appendChild(f); setTimeout(() => f.remove(), 800);
}

function tryFire() {
  if (!canPlay()) return;
  const now = performance.now(), k = local.weapon, w = WEAPONS[k];
  if (local.reloading || now - local.lastShot < w.rate) return;
  if (local.ammo[k] <= 0) {
    local.lastShot = now; play('empty');
    emptied(k);
    return;
  }
  local.lastShot = now; local.healStart = 0;
  local.ammo[k]--; renderAmmo();
  $('tap-hint').classList.add('gone');
  play(w.sound); buzz(w.pellets ? 90 : w.scope ? 80 : 25, 'fire');
  if (coopMode()) zombieView?.muzzle();
  if (w.pellets || w.scope) shake(0.45);
  if (k === 'shotgun') setTimeout(() => play('pump'), 260);
  if (k === 'sniper') setTimeout(() => play('bolt'), 280);
  weaponView?.fire(1);
  const ch = $('crosshair'); ch.classList.add('kick'); setTimeout(() => ch.classList.remove('kick'), 90);

  const { w: vw, h: vh } = local.frame;
  const spread = (local.aiming ? (w.scope ? 0 : w.spread * 0.5) : w.spread) * vh;
  const ang = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * spread;
  if (coopMode()) {
    if (local.run) local.run.shots++;
    if (w.pellets) fireShotgun(vw, vh, spread, k, w);
    else fireAtZombies(vw / 2 + Math.cos(ang) * rad, vh / 2 + Math.sin(ang) * rad, k, w);
    if (local.ammo[k] === 0 && opt.autoReload) startReload();
    return;
  }
  const hit = hitTest(local.bodies, vw / 2 + Math.cos(ang) * rad, vh / 2 + Math.sin(ang) * rad);
  if (hit) {
    const head = hit.zone === 'head';
    const dmg = Math.round(w.dmg * HIT_MULT[hit.zone]);
    if (!training && isAlly(hit.body.playerId)) {
      toast(`${state.players[hit.body.playerId].name} est ton allié`, 1000);
      if (local.ammo[k] === 0 && opt.autoReload) startReload();
      return;
    }
    if (training) {
      local.score += dmg; $('kill-count').textContent = local.score;
    } else if (hit.body.playerId) {
      session.send({ t: 'hit', target: hit.body.playerId, dmg, head, weapon: k });
    } else {
      toast('Joueur non reconnu : sa couleur ne correspond à personne.', 1200);
      if (local.ammo[k] === 0 && opt.autoReload) startReload();
      return;
    }
    flashHit(head ? 'head' : ''); play(head ? 'head' : 'hit'); floater(dmg, head);
  }
  if (local.ammo[k] === 0 && opt.autoReload) startReload();
}

// Point de l'image (coordonnées de la vidéo) -> coordonnées normalisées de l'écran.
function frameToNdc(fx, fy) {
  const W = stage.clientWidth, H = stage.clientHeight, { w: vw, h: vh } = local.frame;
  const sc = Math.max(W / vw, H / vh), ox = (W - vw * sc) / 2, oy = (H - vh * sc) / 2;
  return [((fx * sc + ox) / W) * 2 - 1, 1 - ((fy * sc + oy) / H) * 2];
}

function fireAtZombies(fx, fy, k, w) {
  if (!zombieView) return;
  let hit = zombieView.raycast(...frameToNdc(fx, fy), { items: false });
  // Aide à la visée : un tir qui frôle un zombie visible le touche au corps.
  const near = opt.assistShot && ASSIST[opt.assist].shot;
  if (near && hit?.type !== 'zombie' && aimTarget && aimTarget.gap <= near) hit = { type: 'zombie', id: aimTarget.z.id, head: false };
  if (!hit) return;
  if (hit.type === 'wall') { zombieView.impact(hit.point); play('ricochet'); return; }
  const head = hit.head;
  const R = rules();
  if (R.headOnly && !head && !hit.fly) { zombieView.flash(hit.id, false); floater(0, false); return; }
  const dmg = Math.round(w.dmg * (head ? headMult() : HIT_MULT.torso) * R.dmg / 100);
  session?.send({ t: 'zhit', zid: hit.id, dmg, head, weapon: k });
  if (local.run) local.run.hits++;
  zombieView.flash(hit.id, head);
  flashHit(head ? 'head' : ''); play('zhit'); if (head) play('head'); floater(dmg, head);
}

// Fusil à pompe : plusieurs plombs, dégâts additionnés par zombie, baisse avec la distance.
function fireShotgun(vw, vh, spread, k, w) {
  if (!zombieView) return;
  const per = new Map();
  for (let i = 0; i < w.pellets; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
    const hit = zombieView.raycast(...frameToNdc(vw / 2 + Math.cos(a) * r, vh / 2 + Math.sin(a) * r), { items: false });
    if (!hit) continue;
    if (hit.type === 'wall') { if (i === 0) { zombieView.impact(hit.point); play('ricochet'); } continue; }
    const [near, far] = w.falloff;
    const f = hit.t <= near ? 1 : hit.t >= far ? 0.25 : 1 - 0.75 * ((hit.t - near) / (far - near));
    const cur = per.get(hit.id) || { dmg: 0, head: false };
    if (!hit.head && !hit.fly && rules().headOnly) continue;
    cur.dmg += w.dmg * f * (hit.head ? headMult() : 1) * rules().dmg / 100; cur.head ||= hit.head;
    per.set(hit.id, cur);
  }
  for (const [zid, { dmg, head }] of per) {
    const d = Math.max(1, Math.round(dmg));
    session?.send({ t: 'zhit', zid, dmg: d, head, weapon: k });
    zombieView.flash(zid, head); floater(d, head);
  }
  if (per.size && local.run) local.run.hits++;
  if (per.size) { const head = [...per.values()].some((x) => x.head); flashHit(head ? 'head' : ''); play('zhit'); if (head) play('head'); }
}

// ---------- Commandes tactiles ----------
const stage = $('stage');
// Sans boussole (mode zombies) : glisser le doigt tourne la vue, un toucher bref tire.
const dragLook = () => coopMode() && local.inGame && (!sensorLive() || !!local.map);
const aimables = () => (state?.zombies || []).filter((z) => !z.dead).map((z) => {
  const s = local.zscreen.find((q) => q.id === z.id);
  return { id: z.id, x: s?.x ?? z.x, y: s?.y ?? z.y, scale: ZOMBIE.kinds[z.kind]?.scale || 1, h: ZOMBIE.kinds[z.kind]?.fly ? DRONE_H : undefined, hidden: !s || s.hidden };
});
let aimTarget = null, snap = null;
const touches = bindTouch({
  stage, joyEl: $('joy'), fireBtn: $('btn-fire'), aimBtn: $('btn-aim'), unlock: unlockAudio,
  canLook: dragLook, hasJoy: () => local.inGame && local.remote,
  joy: (x, y) => { local.joy = { x, y }; },
  fire: (on) => { const was = local.firing; local.firing = on && local.inGame; if (local.firing && !was) tryFire(); },
  tap: () => tryFire(),
  aim: (on) => { if (opt.aimHold === 'hold') setAim(on); else if (on) setAim(!local.aiming); },
  look: (dx, dy, v) => {
    snap = null;
    const zoom = aimZoom();
    // Caméra réelle : l'image suit exactement le doigt. Carte : vitesse progressive et réglable.
    const map = local.map || local.remote;
    let g = map ? lookGain(v, stage.clientWidth, opt.sens * (local.aiming ? opt.sensAim / 100 : 1), zoom, opt.lookAccel) : camHfov() / Math.max(1, stage.clientWidth);
    if (aimTarget && aimTarget.gap === 0 && opt.assistSlow) g *= ASSIST[opt.assist].slow ?? 1;
    nudgeHeading(-dx * g * (map ? opt.sensX / 100 * (opt.invX ? -1 : 1) : 1), dy * g * (map ? opt.sensY / 100 * (opt.invY ? -1 : 1) : 1));
  },
});

// Aide à la visée, à chaque image. Sur une carte elle tourne un peu la vue ;
// avec la vraie caméra la vue est celle du téléphone, seul le tir est aidé.
function assistFrame(dt, now) {
  aimTarget = null;
  if (!canPlay() || !local.meLocal) { snap = null; return; }
  const L = ASSIST[opt.assist], h = getHeading() ?? 0, p = getPitch();
  if (L.cone) aimTarget = pickTarget(aimables(), local.meLocal, h, p, L.cone, 60, eyeH());
  if (!local.map) return;
  if (snap) {
    const t = aimables().find((z) => z.id === snap.id), left = snap.until - now;
    const e = t && !t.hidden && pickTarget([t], local.meLocal, h, p, 180, 60, eyeH());
    if (!e || left <= 0) { snap = null; return; }
    const k = Math.min(1, dt * 1000 / Math.max(16, left)); nudgeHeading(e.yaw * k, e.pitch * k);
    return;
  }
  // Seulement quand le joueur agit : la vue ne bouge jamais toute seule.
  if (aimTarget && (local.firing || local.aiming || touches.looking() || local.joy.x || local.joy.y)) {
    const s = pullStep(aimTarget, opt.assist, dt, opt.pull / 100); if (s.yaw || s.pitch) nudgeHeading(s.yaw, s.pitch);
  }
}

// Hauteur de l'œil : fixe sur les cartes, celle du téléphone avec la caméra.
const eyeH = () => (local.map ? 1.45 : opt.eye / 100);

function setAim(on) {
  if (on === local.aiming || !local.inGame || on && local.reloading && WEAPONS[local.weapon].scope) return;
  local.aiming = on; applyAim();
  if (!on || !local.map || !canPlay() || !opt.snap || !ASSIST[opt.assist].cone) return;
  const t = snapTarget(aimables(), local.meLocal, getHeading() ?? 0);
  if (t) snap = { id: t.z.id, until: performance.now() + SNAP.ms };
}

// Regard au doigt ou en bougeant le téléphone, changé dans les réglages.
function lookChanged() {
  if (opt.look === 'gyro') initCompass(); // iPhone : demande l'autorisation
  if (!local.map) return;
  setTouchLook(opt.look === 'touch');
  if (opt.look !== 'gyro') return;
  setTimeout(() => {
    if (!local.map || opt.look !== 'gyro' || sensorLive()) return;
    toast('Capteur de mouvement indisponible : la visée reste au doigt.', 3500); setPanel.set({ look: 'touch' });
  }, 2500);
}
press($('btn-ctl'), () => openPanel(!panelOpen));
$('btn-ctl-close').onclick = () => openPanel(false);

press($('btn-pick'), () => {
  if (!canPlay() || !local.aimItem) return;
  session?.send({ t: 'pick', item: local.aimItem.id });
});

press($('btn-base'), async () => {
  if (!local.inGame) return;
  if (!myBase) { await placeBase(); return; }
  local.showBaseUntil = performance.now() + 8000;
  const d = myPos ? Math.round(distanceM(myPos, myBase)) : null;
  toast(d === null ? 'Base posée · GPS en attente' : `Ta base est à ${d} m · suis la flèche`, 2000);
});

press($('btn-reload'), startReload);
press($('btn-switch'), () => switchWeapon());
$('btn-aim').addEventListener('click', (e) => { if (e.detail === 0) setAim(!local.aiming); }); // clavier ; au doigt : bindTouch
press($('btn-radar'), () => {
  const p = myPlayer();
  if (!canPlay() || training) return;
  if (radarLeft() > 0) return;
  if (!(p.radar > 0)) return toast('Plus de radar. Élimine un joueur ou attends le ravitaillement.', 1600);
  if (!myPos) return toast('GPS indisponible : le radar a besoin de ta position.', 1600);
  session.send({ t: 'radar' });
});

// Fraction restante du scan radar en cours (0 = aucun).
function radarLeft() {
  const p = myPlayer();
  if (!p?.radarUntil || !p.alive) return 0;
  return Math.max(0, Math.min(1, (p.radarUntil - hostNow()) / RULES.radarTime));
}

press($('btn-heal'), () => {
  const p = myPlayer();
  if (!canPlay() || training || local.healStart) return;
  if (p.heals <= 0) return toast('Plus de kit de soin.', 1200);
  if (p.hp >= state.settings.hp) return toast('Tu as déjà tous tes PV.', 1200);
  local.healStart = performance.now();
});

// ---------- HUD ----------
function fmtTime(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Équipiers : pseudo, vie, ou temps avant leur retour.
function renderTeam(maxHp) {
  const mates = coopMode() && state.settings.slots ? Object.entries(state.players).filter(([pid, q]) => pid !== myId() && !q.gone) : [];
  const html = mates.map(([, q]) => `<li class="${q.alive ? q.hp < maxHp * 0.35 ? 'low' : '' : 'down'}"><i style="background:${css(q.color)}"></i><b>${esc(q.name)}</b><span>${q.alive ? Math.ceil(q.hp) : `${Math.max(0, Math.ceil((q.respawnAt - hostNow()) / 1000))} s`}</span></li>`).join('');
  if (local.teamHtml !== html) { local.teamHtml = html; $('team').innerHTML = html; }
}
function renderHud() {
  const p = myPlayer(); if (!p || !local.inGame) return;
  const maxHp = state.settings.hp;
  $('hp-fill').style.width = `${(p.hp / maxHp) * 100}%`;
  $('hp-text').textContent = Math.ceil(p.hp);
  $('shield-fill').style.width = `${(p.shield / RULES.shieldMax) * 100}%`;
  $('heal-count').textContent = p.heals;
  renderTeam(maxHp);
  $('btn-heal').classList.toggle('hidden', training);
  $('btn-radar').classList.toggle('hidden', training || coopMode());
  $('btn-base').classList.toggle('hidden', !coopMode() || !!local.map);
  $('btn-base').classList.toggle('on', !!p.atBase);
  $('base-label').textContent = !myBase ? 'Poser base' : p.atBase ? 'À la base' : 'Base';
  $('radar-count').textContent = p.radar ?? 0;
  $('btn-radar').classList.toggle('empty', !(p.radar > 0));
  $('shield-text').textContent = p.shield > 0 ? `+${Math.ceil(p.shield)}` : '';
  const located = !training && myPos && getHeading() !== null;
  $('player-tag').innerHTML = `${outfitHtml(p)}${esc(p.name)}${located ? '<svg viewBox="0 0 24 24"><use href="#i-compass"/></svg>' : ''}`;
  if (training) {
    $('alive-count').textContent = ''; $('alive-label').textContent = 'Entraînement';
    $('kill-count').textContent = local.score; $('kill-label').textContent = 'pts';
  } else if (coopMode()) {
    $('alive-count').textContent = state.wave || '-'; $('alive-label').textContent = 'vague';
    $('kill-count').textContent = p.zk || 0; $('kill-label').textContent = (p.zk || 0) > 1 ? 'zombies' : 'zombie';
  } else if (teamMode()) {
    const sc = state.score || [0, 0], mine = p.team ? 1 : 0;
    $('alive-count').innerHTML = `<span style="color:${teamCss(mine)}">${sc[mine]}</span><i>–</i><span style="color:${teamCss(1 - mine)}">${sc[1 - mine]}</span>`;
    $('alive-label').textContent = `/ ${state.flags ? OBJ.flagCaptures : OBJ.hillTarget}`;
    $('kill-count').textContent = p.kills; $('kill-label').textContent = p.kills > 1 ? 'kills' : 'kill';
  } else {
    $('alive-count').textContent = Object.values(state.players).filter((q) => q.alive).length; $('alive-label').textContent = 'en vie';
    $('kill-count').textContent = p.kills; $('kill-label').textContent = p.kills > 1 ? 'kills' : 'kill';
  }
  $('player-tag').style.setProperty('--team', teamMode() ? teamCss(p.team) : 'transparent');
  document.body.classList.toggle('carrier', !!state.flags?.some((f) => f.carrier === myId()));
  document.body.classList.toggle('dead', !p.alive);
  document.body.classList.toggle('low-hp', p.alive && p.hp <= maxHp * opt.lowAt / 100);
  $('dead-overlay').classList.toggle('hidden', p.alive);
  if (!p.alive && local.aiming) { local.aiming = false; applyAim(); }
}

function renderClock() {
  const zi = $('zone-info'), now = hostNow();
  const cd = $('countdown');
  if (state.phase === 'countdown') {
    const n = Math.max(1, Math.ceil((state.t0 - now) / 1000));
    cd.classList.remove('hidden');
    if (n !== local.lastCount) { local.lastCount = n; $('countdown-num').textContent = n; if (n <= 5) play('tick'); }
  } else cd.classList.add('hidden');

  if (training) { zi.textContent = 'Vise un corps'; return; }
  renderObjective(now);
  let danger = false, text;
  if (state.phase === 'countdown') text = `Début dans ${fmtTime(state.t0 - now)}`;
  else if (coopMode()) {
    const left = (state.zombies || []).filter((z) => !z.dead).length;
    text = `Survis · ${fmtTime(state.endAt - now)} · ${left} zombie${left > 1 ? 's' : ''}`;
    danger = left > 0 && (state.zombies || []).some((z) => !z.dead && z.target === myId() && z.state === 'attack');
  } else if (teamMode()) {
    text = `${MODES[state.settings.mode].short} · ${fmtTime(state.endAt - now)}`;
    danger = state.endAt - now < 30000;
  } else if (now >= state.stormAt) { text = 'Tempête · tout le monde perd des PV'; danger = true; }
  else {
    text = fmtTime(state.stormAt - now);
    if (state.zone) {
      const r = zoneRadius(state, now);
      if (myPos) {
        const edge = r - distanceM(myPos, state.zone);
        if (edge < 0) { text += ` · Hors zone, ${Math.round(-edge)} m`; danger = true; }
        else text += ` · bord à ${Math.round(edge)} m`;
      } else text += ` · zone ${Math.round(r)} m`;
    }
  }
  zi.textContent = text; zi.classList.toggle('danger', danger);
  const me_ = myPlayer();
  if ((teamMode() || coopMode()) && me_ && !me_.alive) {
    $('dead-note').textContent = me_.respawnAt ? `Retour en jeu dans ${Math.max(0, Math.ceil((me_.respawnAt - now) / 1000))} s` : '';
  }
}

// Bandeau d'objectif : flèche (GPS + boussole) et distance vers le point à rejoindre.
function objectiveTarget() {
  const p = myPlayer(), me_ = myId(), P = state.players;
  if (!p) return null;
  const mine = p.team ? 1 : 0;
  if (state.flags) {
    const own = state.flags[mine], foe = state.flags[1 - mine];
    let alert = null;
    if (own.state === 'carried') alert = `${P[own.carrier]?.name ?? '?'} a volé ton drapeau !`;
    else if (own.state === 'dropped') alert = 'Ton drapeau est au sol : touche-le pour le ramener';
    if (foe.carrier === me_) {
      return { pt: own.base, r: OBJ.flagRadius, icon: 'flag', color: teamCss(mine), text: 'Ramène le drapeau à ta base', alert: own.state !== 'base' ? 'Ton drapeau doit être à ta base pour marquer' : null };
    }
    if (foe.carrier) return { pt: foe.at, r: OBJ.flagRadius, icon: 'flag', color: teamCss(mine), text: `Escorte ${P[foe.carrier]?.name ?? '?'}`, alert };
    return { pt: foe.at, r: OBJ.flagRadius, icon: 'flag', color: teamCss(1 - mine), text: foe.state === 'dropped' ? 'Drapeau ennemi au sol' : 'Drapeau ennemi', alert };
  }
  if (state.hill) {
    const h = state.hill;
    const text = h.contested ? 'Colline contestée' : h.owner < 0 ? 'Colline libre' : h.owner === mine ? 'Colline tenue par ton équipe' : `Colline tenue par l'équipe ${TEAMS[h.owner].fem}`;
    return { pt: h, r: h.r, icon: 'hill', color: h.owner >= 0 ? teamCss(h.owner) : '#fff', text, alert: null };
  }
  return null;
}

// Mode zombies : mission en cours, ou flèche vers la base quand on en a besoin.
function coopObjective() {
  const p = myPlayer();
  if (!p) return null;
  const hurt = p.hp <= state.settings.hp * 0.4;
  if (myBase && !local.map && !p.atBase && (hurt || performance.now() < (local.showBaseUntil || 0))) {
    return { pt: myBase, r: BASE.radius, icon: 'home', color: '#ffc247', text: hurt ? 'Blessé : rejoins ta base' : 'Ta base', alert: null };
  }
  const m = MISSIONS[p.mission];
  const text = m ? `Mission : ${m.text} · ${p.mprog}/${m.n}` : 'Toutes les missions sont accomplies';
  return { pt: null, icon: 'skull', color: '#c88cff', text, alert: null };
}

function renderObjective() {
  const box = $('objective'), al = $('obj-alert');
  const o = myPlayer()?.alive ? (coopMode() ? coopObjective() : teamMode() ? objectiveTarget() : null) : null;
  box.classList.toggle('hidden', !o);
  al.classList.toggle('hidden', !o?.alert);
  if (!o) return;
  if (o.alert) al.textContent = o.alert;
  if (!o.pt) {
    $('obj-arrow').classList.add('hidden');
    $('obj-icon').innerHTML = `<use href="#i-${o.icon}"/>`;
    box.style.setProperty('--obj', o.color); box.classList.remove('on');
    $('obj-text').textContent = o.text;
    return;
  }
  const pos = myPos, heading = getHeading();
  const dist = pos ? distanceM(pos, o.pt) : null;
  const arrow = $('obj-arrow');
  const on = dist !== null && dist <= o.r;
  arrow.classList.toggle('hidden', !pos || heading === null || on);
  if (pos && heading !== null) arrow.style.transform = `rotate(${bearingDeg(pos, o.pt) - heading}deg)`;
  $('obj-icon').innerHTML = `<use href="#i-${o.icon}"/>`;
  box.style.setProperty('--obj', o.color);
  box.classList.toggle('on', on);
  $('obj-text').textContent = `${o.text} · ${dist === null ? 'GPS…' : on ? 'sur place' : `${Math.round(dist)} m`}`;
}

function renderProgress(now) {
  const box = $('progress');
  let frac = -1, text = '';
  if (local.reloading) { frac = (now - local.reloadStart) / (local.reloadUntil - local.reloadStart); text = 'Rechargement…'; }
  else if (local.healStart) { frac = (now - local.healStart) / RULES.healTime; text = 'Soin… ne tire pas'; }
  box.classList.toggle('hidden', frac < 0);
  if (frac >= 0) { $('progress-fill').style.width = `${Math.min(1, frac) * 100}%`; $('progress-text').textContent = text; }
}

// ---------- Boucle de jeu ----------
function identify(bodies) {
  if (training) { for (const b of bodies) b.playerId = 'dummy'; return; }
  const id = myId();
  // GPS + boussole : où se trouve chaque adversaire par rapport à moi ?
  const heading = getHeading();
  const located = myPos && heading !== null;
  const cands = Object.entries(state.players).filter(([pid, p]) => pid !== id && p.alive).map(([pid, p]) => {
    const pos = located ? state.pos?.[pid] : null;
    return { id: pid, color: p.color, bottom: p.bottom, bearing: pos ? bearingDeg(myPos, pos) : null, dist: pos ? distanceM(myPos, pos) : 0 };
  });
  for (const b of bodies) {
    if (b.fixedId !== undefined) { b.playerId = b.fixedId; continue; }
    // Direction dans laquelle on voit ce corps : cap de la caméra + décalage dans l'image.
    const aim = located ? (heading + (((b.sh.x + b.hip.x) / 2) / local.frame.w - 0.5) * camHfov() + 360) % 360 : null;
    // Corps perdu de vue depuis un instant : on garde l'identité déjà votée.
    const seen = b.stale ? null : matchPlayer(b, cands, COLOR_MATCH_MAX, aim)?.id ?? null;
    const voted = voteIdentity(b, seen);
    b.playerId = voted && state.players[voted]?.alive ? voted : seen;
  }
}

function drawOverlay() {
  const W = stage.clientWidth, H = stage.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (overlay.width !== Math.round(W * dpr) || overlay.height !== Math.round(H * dpr)) { overlay.width = Math.round(W * dpr); overlay.height = Math.round(H * dpr); }
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  octx.clearRect(0, 0, W, H);
  const { w: vw, h: vh } = local.frame;
  const sc = Math.max(W / vw, H / vh), ox = (W - vw * sc) / 2, oy = (H - vh * sc) / 2;
  const zoom = aimZoom();
  octx.lineWidth = 3 / zoom; octx.lineJoin = 'round';
  octx.font = `700 ${14 / zoom}px system-ui, sans-serif`; octx.textAlign = 'center';
  for (const b of opt.frames ? local.bodies : []) {
    const p = b.playerId && state.players[b.playerId];
    const col = training ? '#ffb020' : p ? (teamMode() ? teamCss(p.team) : css(p.color)) : 'rgba(255,255,255,.55)';
    const x0 = b.box.x0 * sc + ox, y0 = b.box.y0 * sc + oy, x1 = b.box.x1 * sc + ox, y1 = b.box.y1 * sc + oy;
    const c = Math.min(22, (x1 - x0) / 3, (y1 - y0) / 3);
    octx.strokeStyle = col; octx.shadowColor = '#000'; octx.shadowBlur = 4;
    octx.beginPath();
    octx.moveTo(x0, y0 + c); octx.lineTo(x0, y0); octx.lineTo(x0 + c, y0);
    octx.moveTo(x1 - c, y0); octx.lineTo(x1, y0); octx.lineTo(x1, y0 + c);
    octx.moveTo(x1, y1 - c); octx.lineTo(x1, y1); octx.lineTo(x1 - c, y1);
    octx.moveTo(x0 + c, y1); octx.lineTo(x0, y1); octx.lineTo(x0, y1 - c);
    octx.stroke();
    const label = training ? 'Cible' : p ? (isAlly(b.playerId) ? `Allié · ${p.name}` : p.name) : '?';
    if (p && state.flags?.some((f) => f.carrier === b.playerId)) {
      // Porteur de drapeau : petit fanion au-dessus du cadre.
      const fx = (x0 + x1) / 2 + 4, fy = y0 - 30 / zoom;
      octx.fillStyle = teamCss(1 - p.team); octx.fillRect(fx, fy - 12 / zoom, 14 / zoom, 9 / zoom);
      octx.fillStyle = '#fff'; octx.fillRect(fx - 2 / zoom, fy - 12 / zoom, 2 / zoom, 18 / zoom);
    }
    octx.fillStyle = col; octx.fillText(label, (x0 + x1) / 2, y0 - 8 / zoom);
    octx.shadowBlur = 0;
  }
  if (coopMode()) drawZombieHud(W, H, zoom);
  if (!training && radarLeft() > 0) {
    octx.translate(ox, oy);
    drawRadarMarkers(octx, { state, myId: myId(), myPos, heading: getHeading(), viewW: vw * sc, viewH: vh * sc, fov: camHfov(), zoom, skip: new Set(local.bodies.map((b) => b.playerId).filter(Boolean)) });
  }
}

function renderRadar(now) {
  if (!opt.mapOn && !radarLeft()) return;
  const scan = training ? 0 : radarLeft();
  const btn = $('btn-radar');
  btn.classList.toggle('active', scan > 0);
  $('radar-label').textContent = scan > 0 ? `${Math.ceil(scan * RULES.radarTime / 1000)} s` : 'Radar';
  drawMinimap($('minimap'), { state, myId: myId(), myPos: training ? null : myPos, heading: opt.mapRot ? getHeading() : null, facing: opt.mapRot ? 0 : getHeading() ?? 0, scan, now: hostNow(), marks: mapMarks(), rel: relMarks(), ...arenaMap() });
  void now;
}

// Repères fixes affichés sur la minimap (objectifs des modes de jeu) :
// liste de { lat, lon, color, label }.
function mapMarks() {
  const marks = [];
  if (coopMode() && myBase && !local.map) marks.push({ lat: myBase.lat, lon: myBase.lon, color: '#ffc247', label: 'M' });
  if (!teamMode()) return marks;
  state.flags?.forEach((f, t) => {
    marks.push({ lat: f.at.lat, lon: f.at.lon, color: teamCss(t), label: 'D' });
    // Drapeau absent de sa base : la base reste indiquée, c'est là qu'on marque.
    if (f.state !== 'base') marks.push({ lat: f.base.lat, lon: f.base.lon, color: teamCss(t), label: 'B' });
  });
  if (state.hill) marks.push({ lat: state.hill.lat, lon: state.hill.lon, color: state.hill.owner >= 0 ? teamCss(state.hill.owner) : '#ffffff', label: 'C' });
  return marks;
}

// Minimap : carte du lieu analysé autour de moi, à une échelle adaptée à sa taille.
function arenaMap() {
  const a = local.arena, m = local.meLocal;
  if (!coopMode() || !a || !m) return {};
  return {
    range: Math.max(6, Math.min(local.map ? 20 : 60, a.size * 0.7)) * 100 / opt.mapZoom,
    area: !opt.mapWalls ? null : { indoor: a.kind === 'indoor', poly: a.poly.map(([x, y]) => [x - m.x, y - m.y]), obs: a.obs.map((o) => ({ e: o.x - m.x, n: o.y - m.y, w: o.w, d: o.d, r: o.r, tall: o.h >= 1.2 })) },
  };
}

// Minimap du mode zombies : zombies (rouge) et objets, en mètres autour de moi.
function relMarks() {
  const m = local.meLocal;
  if (!coopMode() || !m) return [];
  const out = [];
  if (opt.mapZombies) for (const z of state.zombies || []) if (!z.dead) out.push({ e: z.x - m.x, n: z.y - m.y, color: tone('bad'), big: z.kind === 'brute' || z.kind === 'boss' });
  for (const [pid, p] of Object.entries(state.players)) if (local.map && pid !== myId() && !p.gone && p.alive && Number.isFinite(p.mx)) out.push({ e: p.mx - m.x, n: p.my - m.y, color: '#4aa8ff', big: true });
  if (opt.mapItems) for (const it of state.items || []) out.push({ e: it.x - m.x, n: it.y - m.y, color: css(ITEMS.kinds[it.kind]?.color || [255, 255, 255]), shape: 'square' });
  return out;
}

// Lissage du GPS : on ignore les petits sauts (bruit, souvent 2–5 m à l'arrêt)
// et on suit les vrais déplacements, plus vite quand la mesure est précise.
function smoothGps(prev, next, acc = 10) {
  if (!prev) return next;
  const d = distanceM(prev, next);
  if (d < Math.min(opt.gpsDead, acc * 0.4)) return prev;
  if (d > 60) return next; // vrai saut (réacquisition) : on suit tout de suite
  const k = Math.max(0.2, Math.min(0.7, 6 / Math.max(acc, 4)));
  return { lat: prev.lat + (next.lat - prev.lat) * k, lon: prev.lon + (next.lon - prev.lon) * k };
}

// Ma position en mètres autour de l'ancre de l'hôte, lissée (le GPS saute).
// Joueur à distance : il se déplace dans la carte de l'hôte au joystick (ou ZQSD / flèches),
// regarde autour en tournant le téléphone, et ne traverse ni les murs ni les meubles.
function remoteStep(dt) {
  const a = local.arena, me = state.players[myId()];
  if (!local.rpos) {
    if (!Number.isFinite(me?.mx)) return { x: 0, y: 0 };
    local.rpos = { x: me.mx, y: me.my };
  }
  const p = local.rpos, j = local.joy, k = keyJoy();
  const jx = Math.max(-1, Math.min(1, j.x + k.x)), jy = Math.max(-1, Math.min(1, j.y + k.y));
  local.moving = 0;
  if ((jx || jy) && me?.alive !== false && ['countdown', 'playing'].includes(state.phase)) {
    const h = (getHeading() ?? 0) * Math.PI / 180, sp = moveSpeed(a) * (rules().walk / 100) * dt, x0 = p.x, y0 = p.y;
    const dx = (Math.sin(h) * jy + Math.cos(h) * jx) * sp, dy = (Math.cos(h) * jy - Math.sin(h) * jx) * sp;
    // Glisse le long des murs : on essaie le mouvement entier, puis chaque axe.
    if (walkable(a, p.x + dx, p.y + dy)) { p.x += dx; p.y += dy; }
    else if (walkable(a, p.x + dx, p.y)) p.x += dx;
    else if (walkable(a, p.x, p.y + dy)) p.y += dy;
    local.moving = dt > 0 ? Math.min(1, Math.hypot(p.x - x0, p.y - y0) / (moveSpeed(a) * dt)) : 0;
  }
  // L'hôte a le dernier mot (anti-triche, réapparition) : on se recale s'il nous voit ailleurs.
  // Sa réponse a du retard (jusqu'à 1 s, plus le réseau) : on la compare à notre trajet récent, pas à notre position
  // actuelle, sinon le joueur est ramené en arrière en marchant.
  const now = performance.now(), T = local.trail;
  if (!T.length || now - T.at(-1).t > 80) T.push({ x: p.x, y: p.y, t: now });
  while (now - T[0].t > 2500) T.shift();
  if (Number.isFinite(me?.mx) && !T.some((q) => Math.hypot(me.mx - q.x, me.my - q.y) < 1.5)) { p.x = me.mx; p.y = me.my; T.length = 0; }
  if (now - local.lastMv > 120) { local.lastMv = now; session?.send({ t: 'mv', x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, h: Math.round(getHeading() ?? 0) }); }
  return p;
}
const keysDown = new Set();
addEventListener('keydown', (e) => { if (local.remote && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) keysDown.add(e.key.toLowerCase()); });
addEventListener('keyup', (e) => keysDown.delete(e.key.toLowerCase()));
addEventListener('blur', () => keysDown.clear());
function keyJoy() {
  const k = (...n) => n.some((x) => keysDown.has(x));
  return { x: (k('d', 'arrowright') ? 1 : 0) - (k('q', 'a', 'arrowleft') ? 1 : 0), y: (k('z', 'w', 'arrowup') ? 1 : 0) - (k('s', 'arrowdown') ? 1 : 0) };
}
function updateMeLocal(dt) {
  const a = local.arena;
  if (local.remote && a) { local.meLocal = { ...remoteStep(dt) }; return; }
  const target = a && (a.kind === 'indoor' || !state.anchor || !myPos) ? arenaSpot()
    : state.anchor && myPos ? toLocal(state.anchor, myPos) : { x: 0, y: 0 };
  if (!local.meLocal) local.meLocal = { ...target };
  const k = Math.min(1, dt * 1.5);
  local.meLocal.x += (target.x - local.meLocal.x) * k;
  local.meLocal.y += (target.y - local.meLocal.y) * k;
}

// Marche et secousses : la tête monte, descend et penche un peu. Le centre de l'écran, lui, ne bouge pas.
function shake(k) { local.shake = Math.max(local.shake || 0, k); }
function bodyMove(dt, now) {
  local.walkF += (local.moving - local.walkF) * Math.min(1, dt * 7);
  const before = Math.floor(local.walk / Math.PI);
  if (local.moving > 0.15) local.walk += dt * (5.5 + 3.5 * local.moving);
  if (Math.floor(local.walk / Math.PI) !== before && local.moving > 0.15) play('step', { vol: 0.5 + 0.5 * local.moving });
  local.shake *= Math.exp(-dt * 7);
  const b = opt.calm ? 0 : local.walkF * opt.bob / 100, q = opt.calm || !local.map ? 0 : local.shake * opt.shake / 100;
  weaponView?.setWalk(local.walk, b);
  return { y: local.map ? -Math.abs(Math.cos(local.walk)) * 0.035 * b + Math.sin(now * 0.071) * 0.03 * q : 0, roll: local.map ? Math.sin(local.walk) * 0.005 * b + Math.sin(now * 0.053) * 0.028 * q : 0 };
}

function coopFrame(now) {
  const dt = Math.min(0.1, (now - (local.lastCoop || now)) / 1000); local.lastCoop = now;
  updateMeLocal(dt); assistFrame(dt, now);
  const m = local.meLocal;
  const bases = [];
  for (const [pid, p] of Object.entries(state.players)) {
    if (!p.base || p.gone) continue;
    const b = state.anchor ? toLocal(state.anchor, p.base) : null;
    if (b) bases.push({ key: pid, ...b, color: pid === myId() ? [255, 194, 71] : p.color, mine: pid === myId() });
  }
  // Avatars : un joueur à distance voit tout le monde ; sur place, on voit les joueurs à distance.
  const mates = [];
  if (local.arena) {
    for (const [pid, p] of Object.entries(state.players)) {
      if (pid === myId() || p.gone || !p.alive || !Number.isFinite(p.mx)) continue;
      if (local.remote || p.remote) mates.push({ id: pid, x: p.mx, y: p.my, h: p.mh, color: p.color, name: p.name });
    }
  }
  local.zscreen = zombieView.update(now, {
    zombies: state.zombies || [], items: state.items || [], bases, me: m, myId: myId(), mates,
    heading: getHeading() ?? 0, pitch: getPitch(), hfov: camHfov(), frame: local.frame,
    extrap: panelOpen && session?.solo ? 0 : Math.max(0, (hostNow() - state.now) / 1000), move: bodyMove(dt, now), eye: eyeH(),
  });
  // Objet visé à portée : bouton « Ramasser ».
  const aim = canPlay() ? zombieView.raycast(0, 0) : null;
  const item = aim?.type === 'item' && aim.dist <= ITEMS.aimPickup ? aim : null;
  local.aimItem = item;
  if (item && opt.autoPick && now - (local.lastPick || 0) > 600) { local.lastPick = now; session?.send({ t: 'pick', item: item.id }); }
  $('btn-pick').classList.toggle('hidden', !item || opt.autoPick);
  if (item) $('pick-text').textContent = `Ramasser · ${ITEMS.kinds[item.kind]?.name ?? ''}`;
  const onZombie = aim?.type === 'zombie', my = myPlayer(), frac = my?.alive ? my.hp / state.settings.hp : 1;
  if (onZombie && opt.autoFire && !local.healStart) tryFire();
  if (opt.autoHeal && canPlay() && !local.healStart && frac < 0.35 && my.heals > 0 && !local.firing && now - local.lastShot > 700) local.healStart = now;
  if (opt.heart && canPlay() && frac <= opt.lowAt / 100 && now - (local.lastHeart || 0) > 950) { local.lastHeart = now; play('heart'); }
  $('crosshair').classList.toggle('on-target', onZombie); document.body.classList.toggle('red-dot', opt.redDot && opt.gunShow && local.aiming && !local.reloading && !WEAPONS[local.weapon].scope);
  $('target-label').textContent = onZombie ? (ZOMBIE.kinds[state.zombies.find((z) => z.id === aim.id)?.kind]?.name ?? '') : '';
  $('target-label').style.color = tone('bad');
  const boss = (state.zombies || []).find((z) => z.kind === 'boss' && !z.dead);
  $('boss').classList.toggle('hidden', !boss);
  if (boss) $('boss-fill').style.width = `${Math.max(0, boss.hp / boss.max) * 100}%`;
  // Hélices : le drone le plus proche s'entend en continu.
  if (opt.droneSnd && now - (local.lastDrone || 0) > 820 && !panelOpen) {
    const d = (state.zombies || []).filter((z) => z.kind === 'drone' && !z.dead).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0];
    if (d && Math.hypot(d.x - m.x, d.y - m.y) < 30) { local.lastDrone = now; spatial('drone', d.id); }
  }
  // Grognements : de temps en temps, un zombie proche se fait entendre.
  if (now - local.lastGroan > (2600 + Math.random() * 2000) * 100 / opt.groans && !panelOpen) {
    local.lastGroan = now;
    const near = (state.zombies || []).filter((z) => !z.dead && z.kind !== 'drone' && Math.hypot(z.x - m.x, z.y - m.y) < 35);
    if (near.length) spatial('groan', near[Math.floor(Math.random() * near.length)].id);
  }
}

// HUD des zombies dessiné sur l'overlay : barres de vie et flèches au bord
// de l'écran pour les zombies proches hors du champ.
function drawZombieHud(W, H, zoom) {
  for (const z of local.zscreen) {
    if (z.dead || !z.vis || opt.zBars === 'never' || (z.hp >= 1 && opt.zBars !== 'always')) continue;
    const w = Math.max(26, Math.min(70, 600 / Math.max(1, z.dist))) / zoom, h = 5 / zoom;
    octx.fillStyle = 'rgba(0,0,0,.6)'; octx.fillRect(z.sx - w / 2 - 1, z.sy - h - 1, w + 2, h + 2);
    octx.fillStyle = tone(z.hp > 0.5 ? 'good' : z.hp > 0.25 ? 'warn' : 'bad');
    octx.fillRect(z.sx - w / 2, z.sy - h, w * Math.max(0, z.hp), h);
  }
  const m = local.meLocal, heading = getHeading() ?? 0;
  if (!m || zoom > 1) return;
  // Flèches au bord de l'écran vers les zombies hors du champ : les 3 plus proches de
  // chaque côté, avec leur distance. Celle du zombie qui vient de frapper clignote en grand.
  const { w: vw, h: vh } = local.frame, shown = W / (vw * Math.max(W / vw, H / vh)); // part de l'image visible (recadrage)
  const half = Math.atan(Math.tan(camHfov() / 2 * Math.PI / 180) * shown) * 180 / Math.PI, t = performance.now(), sides = { left: [], right: [] };
  for (const z of state.zombies || []) {
    if (z.dead) continue;
    const dx = z.x - m.x, dy = z.y - m.y, d = Math.hypot(dx, dy);
    if (d > opt.arrowsDist) continue;
    const rel = ((Math.atan2(dx, dy) * 180 / Math.PI - heading + 540) % 360) - 180;
    if (Math.abs(rel) < half) continue;
    sides[rel > 0 ? 'right' : 'left'].push({ d, behind: Math.abs(rel) > 130, hit: z.id === local.hitBy && t < local.hitUntil });
  }
  for (const [side, list] of Object.entries(sides)) {
    const right = side === 'right';
    list.sort((a, b) => (b.hit - a.hit) || a.d - b.d).slice(0, opt.arrowsN).forEach((z, i) => {
      const near = z.d < 8, k = (z.hit ? 1.7 : near ? 1.35 : 1.1) * (near || z.hit ? 1 + 0.12 * Math.sin(t / 90) : 1);
      octx.save();
      octx.globalAlpha = near || z.hit ? 1 : Math.max(0.65, 1 - z.d / 60);
      octx.translate(right ? W - 28 : 28, H * 0.33 + i * 50);
      octx.save();
      octx.rotate(right ? Math.PI / 2 : -Math.PI / 2); octx.scale(k, k);
      octx.fillStyle = near || z.hit ? tone('bad') : '#ff8a2b'; octx.strokeStyle = '#fff'; octx.lineWidth = 2;
      octx.beginPath(); octx.moveTo(0, -15); octx.lineTo(13, 9); octx.lineTo(0, 3); octx.lineTo(-13, 9); octx.closePath(); octx.fill(); octx.stroke();
      octx.restore();
      octx.font = '800 13px system-ui, sans-serif'; octx.textAlign = right ? 'right' : 'left'; octx.textBaseline = 'middle';
      const label = `${Math.round(z.d)} m${z.behind ? ` · ${tr('derrière')}` : ''}`, x = right ? -24 : 24;
      octx.lineWidth = 3; octx.strokeStyle = 'rgba(0,0,0,.8)'; octx.strokeText(label, x, 0);
      octx.fillStyle = '#fff'; octx.fillText(label, x, 0);
      octx.restore();
    });
  }
}

function loop(now) {
  if (!local.inGame) return;
  requestAnimationFrame(loop);
  if (opt.fpsCap !== '0' && now - (local.lastFrame || 0) < 1000 / opt.fpsCap - 4) return;
  local.lastFrame = now;
  if (perf.frame(now)) $('fps').textContent = `${perf.fps} FPS`;
  if (!state) return;

  if (coopMode()) {
    if (local.map) local.frame = { w: stage.clientWidth || 1, h: stage.clientHeight || 1 };
    else if (video.readyState >= 2 && video.videoWidth) local.frame = { w: video.videoWidth, h: video.videoHeight };
    local.bodies = [];
  } else if (local.fakeBodies) {
    local.bodies = local.fakeBodies; identify(local.bodies);
  } else if (visionReady() && video.readyState >= 2 && now - local.lastDetect >= 40) {
    local.lastDetect = now;
    local.frame = { w: video.videoWidth, h: video.videoHeight };
    local.bodies = detect(video, aimZoom()); identify(local.bodies);
  }

  if (coopMode() && zombieView) coopFrame(now);
  // Cible sous le viseur
  const aim = coopMode() ? null : hitTest(local.bodies, local.frame.w / 2, local.frame.h / 2);
  const tp = aim?.body.playerId && state.players[aim.body.playerId];
  const ally = !training && tp && isAlly(aim.body.playerId);
  if (!coopMode()) $('crosshair').classList.toggle('on-target', !!aim && (training || !!tp) && !ally);
  $('crosshair').classList.toggle('on-ally', !!ally);
  const label = $('target-label');
  if (coopMode()) { /* étiquette gérée par coopFrame */ } else if (aim && (training || tp)) {
    label.textContent = training ? 'Cible' : ally ? `Allié · ${tp.name}` : tp.name;
    label.style.color = training ? '#ffb020' : teamMode() ? teamCss(tp.team) : css(tp.color);
  } else label.textContent = '';

  if (local.firing && WEAPONS[local.weapon].auto) tryFire();
  if (local.reloading && now >= local.reloadUntil) finishReload();
  if (local.healStart && now - local.healStart >= RULES.healTime) { local.healStart = 0; session?.send({ t: 'heal' }); }
  if (local.healStart && !canPlay()) local.healStart = 0;

  if (session?.isHost && coopMode() && !local.remote && getHeading() !== null && now - (local.lastLook || 0) > 250) { local.lastLook = now; session.send({ t: 'look', h: Math.round(getHeading()) }); }
  if (session && myPos && now - local.lastPos > 2000) { local.lastPos = now; session.send({ t: 'pos', ...myPos }); }

  renderProgress(now); renderClock(); drawOverlay(); renderRadar(now);
  weaponView?.setVisible(!!myPlayer()?.alive);
  weaponView?.update(now);
}

// ---------- Fin de partie ----------
function showEnd() {
  $('btn-end-defi').classList.add('hidden');
  $('btn-end-story').classList.add('hidden');
  if (coopMode()) { showCoopEnd(); return; }
  if (teamMode()) { showTeamEnd(); return; }
  leaveGame();
  const id = myId(), win = state.winner === id;
  const t = $('end-title'); t.textContent = win ? 'Victoire' : 'Défaite'; t.classList.toggle('win', win);
  $('end-sub').textContent = win ? 'Tu es le dernier en vie.' : `${state.players[state.winner]?.name ?? '?'} remporte la partie.`;
  play(win ? 'win' : 'dead');
  const rows = Object.entries(state.players).sort((a, b) => (a[1].place || 99) - (b[1].place || 99));
  $('end-ranking').innerHTML = rows.map(([pid, p]) => `<li class="${pid === id ? 'me' : ''}"><span class="place">${p.place || '-'}</span>${outfitHtml(p)}<b>${esc(p.name)}</b><span class="tag">${p.kills} kill${p.kills > 1 ? 's' : ''} · ${p.dmg} dégâts</span></li>`).join('');
  $('btn-again').disabled = !session?.isHost;
  $('btn-again').textContent = session?.isHost ? 'Retour au salon' : 'En attente de l\'hôte…';
  show('end');
}

function showTeamEnd() {
  leaveGame();
  const id = myId(), mine = myPlayer()?.team ? 1 : 0, wt = state.winTeam, sc = state.score || [0, 0];
  const draw = wt === -1 || wt === null || wt === undefined, win = !draw && wt === mine;
  const t = $('end-title'); t.textContent = draw ? 'Égalité' : win ? 'Victoire' : 'Défaite'; t.classList.toggle('win', win);
  const hi = Math.max(sc[0], sc[1]), lo = Math.min(sc[0], sc[1]);
  $('end-sub').textContent = draw ? `${MODES[state.settings.mode].name} · ${sc[0]} partout.` : `${MODES[state.settings.mode].name} · l'${teamName(wt).toLowerCase()} gagne ${hi} à ${lo}.`;
  play(win ? 'win' : 'dead');
  const ctf = !!state.flags;
  const obj = (p) => (ctf ? p.caps : p.hillTime);
  const rows = Object.entries(state.players).sort((a, b) => (a[1].team === wt ? -1 : 0) - (b[1].team === wt ? -1 : 0) || a[1].team - b[1].team || obj(b[1]) - obj(a[1]) || b[1].kills - a[1].kills);
  $('end-ranking').innerHTML = rows.map(([pid, p]) => {
    const o = ctf ? `${p.caps} capture${p.caps > 1 ? 's' : ''}` : `${p.hillTime} s sur la colline`;
    return `<li class="${pid === id ? 'me' : ''}"><span class="team-dot" style="background:${teamCss(p.team)}"></span>${outfitHtml(p)}<b>${esc(p.name)}</b><span class="tag">${o} · ${p.kills} kill${p.kills > 1 ? 's' : ''} · ${p.dmg} dégâts</span></li>`;
  }).join('');
  $('btn-again').disabled = !session?.isHost;
  $('btn-again').textContent = session?.isHost ? 'Retour au salon' : 'En attente de l\'hôte…';
  show('end');
}

function showCoopEnd() {
  leaveGame();
  const id = myId(), win = state.result === 'win';
  const t = $('end-title'); t.textContent = win ? 'Survivants' : 'Submergés'; t.classList.toggle('win', win);
  $('end-sub').textContent = `${win ? 'Vous avez tenu jusqu\'au bout' : 'Tout le monde est tombé'} · vague ${state.wave} · ${state.zkills} zombies tués`;
  play(win ? 'win' : 'dead');
  const mine = myPlayer();
  const free = unranked();
  if (free) $('end-sub').textContent += ' · règles modifiées, hors classement';
  if (mine && !free) profile.best = Math.max(profile.best, state.wave || 0);
  flushRun();
  saveProfile(); renderProfile();
  const rows = Object.entries(state.players).sort((a, b) => gameScore(b[1], state.wave) - gameScore(a[1], state.wave));
  if (!free) addScores(rows.map(([, p]) => ({ n: p.name, s: gameScore(p, state.wave), w: state.wave, d: Date.now() })));
  const mySc = mine && { n: mine.name, s: gameScore(mine, state.wave), w: state.wave };
  $('btn-end-defi').classList.toggle('hidden', !mySc?.s || free);
  $('btn-end-defi').onclick = () => sendDefi(mySc);
  $('end-ranking').innerHTML = rows.map(([pid, p], i) => `<li class="${pid === id ? 'me' : ''}"><span class="place">${i + 1}</span>${outfitHtml(p)}<b>${esc(p.name)}</b><span class="tag">${gameScore(p, state.wave)} points · ${p.zk || 0} zombie${(p.zk || 0) > 1 ? 's' : ''} · ${p.xp || 0} XP · mission ${Math.min(p.mission || 0, MISSIONS.length)}/${MISSIONS.length}</span></li>`).join('');
  const solo = session?.solo;
  const ch = CHAPTERS.find((c) => c.n === local.newChapter);
  $('btn-end-story').classList.toggle('hidden', !ch);
  $('btn-end-story').onclick = ch ? () => openStory(ch, `Chapitre ${ch.n}`) : null;
  $('btn-again').disabled = !session?.isHost;
  $('btn-again').textContent = solo ? 'Rejouer' : session?.isHost ? 'Retour au salon' : 'En attente de l\'hôte…';
  show('end');
}

$('btn-again').onclick = () => {
  if (session?.solo) {
    // Solo : on relance directement une partie.
    const g = session.game, anchor = state.anchor;
    g.toLobby(); g.start(anchor);
    return;
  }
  session?.game?.toLobby();
};
$('btn-end-quit').onclick = () => { closeSession(); state = null; local.phase = null; renderProfile(); show('home'); };

// ---------- Démarrage ----------
if (params.get('demo') === 'splat') {
  // Démo « lieu scanné » (Spark) : dernier lieu analysé, sinon une pièce d'exemple.
  import('./splatdemo.js').then((m) => { const s = savedArena(); m.openSplatDemo(s?.arena || null); });
} else if (params.has('demo')) {
  // Mode démo (captures d'écran, test de l'interface sans caméra) : voir js/demo.js
  import('./demo.js').then((m) => m.runDemo(params.get('demo'), {
    local, me, show, startGame, onState, onEvent, enterLobby, tryFire, applyAim, switchWeapon,
    setSession: (s) => { session = s; training = false; },
    setTraining: () => { training = true; },
    setPos: (p) => { myPos = p; },
  }));
}

chooseLang(store.get('lang', null) || detectLang(navigator.languages || []));

console.info(`Lensfire v${VERSION}`);
