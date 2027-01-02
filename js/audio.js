// Petits effets sonores synthétisés (aucun fichier audio à charger).
// Tous les sons sont générés à la volée par la Web Audio API : aucun
// enregistrement tiers, donc aucun droit d'auteur à gérer.

import { opt } from './settings.js';

let ctx = null;
let noiseBuf = null;
let dest = null; // nœud de sortie du son en cours (volume / panoramique)
let level = 1;   // volume du son en cours, pour l'écho
let wet = null;  // envoi vers l'écho (réverbération extérieure générée)

// Réponse impulsionnelle synthétique : bruit qui décroît (écho de plein air).
function makeReverb() {
  const len = Math.floor(ctx.sampleRate * 1.6);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // Quelques réflexions marquées (bâtiments) puis une queue diffuse.
      const slap = (i > ctx.sampleRate * 0.09 && i < ctx.sampleRate * 0.1) || (i > ctx.sampleRate * 0.21 && i < ctx.sampleRate * 0.215) ? 0.6 : 0;
      d[i] = (Math.random() * 2 - 1) * (Math.pow(1 - t, 3.2) * 0.5 + slap * (1 - t));
    }
  }
  const conv = ctx.createConvolver(); conv.buffer = buf;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
  wet = ctx.createGain(); wet.gain.value = 0.55;
  wet.connect(lp).connect(conv).connect(ctx.destination);
}

export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      try { makeReverb(); } catch { wet = null; }
    }
    wakeAudio();
  } catch { /* pas de son, tant pis */ }
}

// Relance le son coupé par un appel ou un changement d'application.
// L'iPhone utilise l'état « interrupted » et attend un geste : à appeler à chaque appui.
export function wakeAudio() {
  if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume()?.catch?.(() => {});
}

function noise(dur, freq, gain, type = 'lowpass') {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = ctx.createGain(); const t = ctx.currentTime;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(dest || ctx.destination); src.start(t, Math.random() * 0.5, dur);
}

// Grognement : dent de scie grave modulée, filtrée comme une voix (formant).
function growl(f0, dur, gain, delay = 0) {
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.linearRampToValueAtTime(f0 * 1.25, t + dur * 0.35);
  o.frequency.linearRampToValueAtTime(f0 * 0.7, t + dur);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 18 + Math.random() * 10;
  const lg = ctx.createGain(); lg.gain.value = f0 * 0.18;
  lfo.connect(lg).connect(o.frequency);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
  f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(780, t + dur * 0.4); f.frequency.linearRampToValueAtTime(350, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(f).connect(g).connect(dest || ctx.destination);
  o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}

// Bruit filtré avec retard et envoi vers l'écho (send : 0 à 1).
function burst(dur, freq, gain, type = 'lowpass', delay = 0, send = 0, q = 0.7) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); const t = ctx.currentTime + delay;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest || ctx.destination);
  if (send && wet) { const s2 = ctx.createGain(); s2.gain.value = send * level * (opt.echo / 100); g.connect(s2).connect(wet); }
  src.start(t, Math.random() * 0.5, dur + 0.05);
}
// Coup de feu : claquement supersonique, corps, souffle grave, écho.
function gunshot({ crack = 0.5, body = 0.6, low = 0.6, lowF = 110, len = 0.18, send = 0.7, tail = 1 }) {
  burst(0.035, 3800, crack, 'highpass', 0, send * 0.6);
  burst(len, 1400, body, 'lowpass', 0.002, send);
  burst(len * 1.6 * tail, 380, body * 0.8, 'lowpass', 0.004, send);
  tone(lowF, 38, len * 1.4, low, 'sine');
}
function click(freq, gain, delay = 0) { burst(0.025, freq, gain, 'bandpass', delay, 0, 4); }

function tone(f0, f1, dur, gain, type = 'sine', delay = 0) {
  const o = ctx.createOscillator(); o.type = type;
  const g = ctx.createGain(); const t = ctx.currentTime + delay;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(dest || ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}

const SOUNDS = {
  pistol() { gunshot({ crack: 0.45, body: 0.55, low: 0.45, lowF: 140, len: 0.14, send: 0.55 }); click(3200, 0.15, 0.03); },
  rifle() { gunshot({ crack: 0.55, body: 0.6, low: 0.5, lowF: 120, len: 0.12, send: 0.5, tail: 0.8 }); },
  sniper() { gunshot({ crack: 0.8, body: 0.85, low: 0.8, lowF: 85, len: 0.3, send: 0.9, tail: 1.4 }); },
  shotgun() { gunshot({ crack: 0.5, body: 0.9, low: 0.9, lowF: 75, len: 0.32, send: 0.85, tail: 1.3 }); },
  empty() { click(2400, 0.25); },
  // Balle qui frappe un mur : impact sec et petit sifflement métallique.
  ricochet() { burst(0.05, 2600, 0.35, 'bandpass', 0, 0.3, 3); burst(0.18, 4200, 0.12, 'bandpass', 0.02, 0.4, 12); },
  reload() { click(1500, 0.3); click(2200, 0.3, 0.2); },
  magout() { click(1300, 0.35); burst(0.08, 900, 0.15, 'bandpass', 0.03, 0, 2); },
  magin() { burst(0.05, 700, 0.3, 'bandpass', 0, 0, 2); click(2600, 0.4, 0.04); },
  rack() { burst(0.07, 2000, 0.3, 'bandpass', 0, 0, 3); click(3000, 0.45, 0.11); },
  slide() { burst(0.06, 2400, 0.25, 'bandpass', 0, 0, 3); click(3400, 0.45, 0.09); },
  bolt() { click(1800, 0.35); burst(0.09, 1600, 0.25, 'bandpass', 0.06, 0, 3); click(2600, 0.4, 0.22); },
  pump() { burst(0.09, 1100, 0.4, 'bandpass', 0, 0, 2); burst(0.08, 1500, 0.4, 'bandpass', 0.16, 0, 2); click(2500, 0.35, 0.24); },
  shell() { click(2100, 0.3); burst(0.04, 900, 0.15, 'bandpass', 0.02, 0, 2); },
  swap() { burst(0.08, 1800, 0.15, 'bandpass', 0, 0, 2); click(2600, 0.25, 0.08); },
  hit() { tone(1400, 1100, 0.05, 0.25, 'triangle'); },
  head() { tone(1900, 1500, 0.07, 0.3, 'triangle'); tone(2500, 2000, 0.07, 0.2, 'triangle', 0.05); },
  hurt() { noise(0.18, 700, 0.6); tone(140, 60, 0.18, 0.5); },
  kill() { tone(660, 660, 0.09, 0.25, 'triangle'); tone(990, 990, 0.14, 0.25, 'triangle', 0.09); },
  heal() { tone(440, 880, 0.3, 0.2); },
  supply() { tone(520, 520, 0.08, 0.2, 'triangle'); tone(780, 780, 0.08, 0.2, 'triangle', 0.1); },
  radar() { tone(1200, 1200, 0.06, 0.18, 'sine'); tone(1200, 1200, 0.06, 0.12, 'sine', 0.18); tone(1200, 1200, 0.06, 0.07, 'sine', 0.36); },
  beep() { tone(880, 880, 0.08, 0.2, 'square'); },
  go() { tone(1320, 1320, 0.35, 0.25, 'square'); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.2, 0.25, 'triangle', i * 0.13)); },
  dead() { tone(300, 50, 0.9, 0.5, 'sawtooth'); },
  // Mode zombies
  groan() { growl(70 + Math.random() * 40, 0.9 + Math.random() * 0.6, 0.55); },
  zattack() { growl(120, 0.35, 0.6); noise(0.15, 500, 0.5); },
  zhit() { noise(0.08, 900, 0.45); tone(260, 120, 0.07, 0.25, 'triangle'); },
  zdie() { growl(90, 0.7, 0.5); noise(0.3, 400, 0.4); tone(180, 40, 0.5, 0.3, 'sawtooth', 0.1); },
  pickup() { tone(660, 990, 0.09, 0.22, 'triangle'); tone(990, 1320, 0.1, 0.2, 'triangle', 0.08); },
  xp() { tone(1500, 2100, 0.06, 0.12, 'sine'); },
  levelup() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f * 1.01, 0.18, 0.22, 'square', i * 0.09)); },
  mission() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, 0.22, 0.22, 'triangle', i * 0.12)); tone(1568, 1568, 0.5, 0.18, 'sine', 0.5); },
  wave() { growl(60, 1.4, 0.6); tone(220, 110, 1.2, 0.25, 'sawtooth', 0.2); },
  base() { tone(392, 392, 0.12, 0.2, 'sine'); tone(587, 587, 0.2, 0.2, 'sine', 0.12); },
  // Histoire : bourdon grave, battements de cœur et grésillement radio.
  story() {
    tone(55, 52, 3.2, 0.3, 'sawtooth'); tone(82, 80, 3.2, 0.18, 'triangle');
    [0.3, 0.55, 1.3, 1.55, 2.3, 2.55].forEach((d, i) => tone(i % 2 ? 50 : 60, 35, 0.16, 0.45, 'sine', d));
    noise(1.2, 2400, 0.12, 'bandpass'); growl(65, 1.6, 0.25, 1.4);
  },
  // Drone : hélices, visée qui monte, laser, explosion
  drone() { for (const [f, g] of [[182, 0.09], [187, 0.08], [366, 0.045]]) { tone(f, f * 1.06, 0.9, g, 'sawtooth'); } burst(0.8, 1500, 0.03, 'bandpass', 0, 0.1, 2); },
  dcharge() { tone(420, 1500, 1.05, 0.12, 'square'); for (let i = 0; i < 5; i++) tone(1500, 1500, 0.05, 0.12, 'square', 0.35 + i * 0.15); },
  dshot() { tone(1900, 240, 0.22, 0.35, 'sawtooth'); burst(0.12, 3200, 0.3, 'highpass', 0, 0.5); },
  boom() { burst(0.5, 900, 0.9, 'lowpass', 0, 0.8); burst(0.9, 260, 0.8, 'lowpass', 0.02, 0.6); tone(95, 30, 0.6, 0.7); burst(0.3, 3200, 0.12, 'bandpass', 0.12, 0.4, 2); },
  // Pas, cœur, bruits lointains
  tick() { SOUNDS.beep(); },
  step() { burst(0.07, 420 + Math.random() * 160, 0.22, 'lowpass', 0, 0.1); burst(0.05, 2200, 0.04, 'bandpass', 0.03, 0, 1.5); },
  heart() { tone(62, 40, 0.14, 0.7); tone(52, 34, 0.16, 0.55, 'sine', 0.19); },
  dog() { for (const d of [0, 0.32, 0.9]) { burst(0.12, 700, 0.05, 'bandpass', d, 0.9, 3); tone(420, 260, 0.11, 0.02, 'sawtooth', d); } },
  horn() { tone(98, 96, 2.4, 0.09, 'sawtooth'); tone(147, 145, 2.4, 0.04, 'triangle'); },
  wolf() { for (const [d, k] of [[0, 1], [1.5, 0.84]]) { tone(310 * k, 560 * k, 0.5, 0.022, 'triangle', d); tone(560 * k, 540 * k, 0.9, 0.026, 'triangle', d + 0.45); tone(540 * k, 360 * k, 0.7, 0.018, 'triangle', d + 1.3); } },
  gust() { burst(1.6, 520, 0.1, 'bandpass', 0, 0.4, 0.8); burst(2.2, 380, 0.08, 'bandpass', 0.7, 0.4, 0.8); },
  secret() { noise(0.4, 2400, 0.15, 'bandpass'); [440, 554, 659, 880].forEach((f, i) => tone(f, f, 0.3, 0.2, 'sine', 0.3 + i * 0.16)); },
};

// opts.vol : volume (0 à 1), opts.pan : panoramique (-1 gauche, +1 droite),
// opts.at : direction [droite, haut, arrière] pour un son 3D.
// Contexte audio partagé (pour la musique de la cinématique). null tant que le son n'est pas débloqué.
export function audioCtx() { return ctx; }

// Volume réglé par le joueur pour chaque famille de sons.
const FAMILY = {
  volGuns: ['pistol', 'rifle', 'sniper', 'shotgun', 'empty', 'ricochet', 'reload', 'magout', 'magin', 'rack', 'slide', 'bolt', 'pump', 'shell', 'swap'],
  volZ: ['groan', 'zattack', 'zhit', 'zdie', 'wave', 'drone', 'dcharge', 'dshot', 'boom'],
  volMe: ['hurt', 'heal', 'dead', 'heart', 'hit', 'head', 'kill'],
  volStep: ['step'], volStory: ['story', 'secret'], volAmb: ['dog', 'horn', 'gust', 'wolf'],
};
const familyOf = Object.fromEntries(Object.entries(FAMILY).flatMap(([k, list]) => list.map((n) => [n, k])));
const MUTED = { hit: 'hitSnd', zhit: 'hitSnd', head: 'headSnd', tick: 'beeps' };

export function play(name, opts = null) {
  if (!ctx || ctx.state !== 'running' || (MUTED[name] && !opt[MUTED[name]])) return;
  level = (opt.vol / 100) * (opt[familyOf[name] || 'volUi'] / 100) * Math.max(0, Math.min(1, opts?.vol ?? 1));
  if (!(level > 0)) return;
  try {
    const g = ctx.createGain(); g.gain.value = level;
    if (opts?.at && opt.spatial) {
      // Son 3D (HRTF) : au casque, on entend si le zombie est devant, derrière, à gauche ou à droite.
      const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.rolloffFactor = 0; // volume déjà réglé par la distance
      const [x, y, z] = opts.at;
      if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
      // Derrière : un peu étouffé, pour s'entendre aussi sur un haut-parleur.
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = z > 0 && opt.muffle ? 1500 : 16000;
      g.connect(f).connect(p).connect(ctx.destination);
    } else g.connect(ctx.destination);
    dest = g;
    SOUNDS[name]?.();
  } catch { /* ignore */ }
  dest = null; level = 1;
}

// ---------- Ambiance du lieu : vent ou mer en boucle, et de temps en temps un bruit lointain ----------
const AMBIENT = {
  medina: { f: 420, gain: 0.05, wave: 0.11, far: ['dog', 'gust'] },
  port: { f: 300, gain: 0.09, wave: 0.16, far: ['horn', 'gust'] },
  kasbah: { f: 620, gain: 0.07, wave: 0.07, far: ['gust'] },
  atlas: { f: 480, gain: 0.085, wave: 0.09, far: ['gust', 'wolf'] },
};
let amb = null, ambKind = null;
export function setAmbience(kind) {
  ambKind = AMBIENT[kind] ? kind : null;
  if (amb && amb.kind !== ambKind) { const a = amb; amb = null; clearTimeout(a.timer); try { a.out.gain.setTargetAtTime(0, ctx.currentTime, 0.3); setTimeout(() => { a.src.stop(); a.lfo.stop(); }, 1500); } catch { /* ignore */ } }
  if (!ambKind || amb || !ctx) return;
  try {
    const A = AMBIENT[ambKind], src = ctx.createBufferSource(), len = ctx.sampleRate * 5, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    for (let i = 0, n = ctx.sampleRate / 2; i < n; i++) { const k = i / n; d[i] = d[i] * Math.sqrt(k) + d[len - n + i] * Math.sqrt(1 - k); } // raccord sans clic
    src.buffer = buf; src.loop = true; src.loopEnd = 4.5;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = A.f;
    const swell = ctx.createGain(); swell.gain.value = 0.65;
    const lfo = ctx.createOscillator(); lfo.frequency.value = A.wave; const depth = ctx.createGain(); depth.gain.value = 0.35; lfo.connect(depth).connect(swell.gain);
    const out = ctx.createGain(); out.gain.value = 0;
    src.connect(f).connect(swell).connect(out).connect(ctx.destination); src.start(); lfo.start();
    amb = { kind: ambKind, src, lfo, out, base: A.gain, timer: 0 };
    const far = () => { if (!amb) return; amb.timer = setTimeout(() => { if (amb && !document.hidden) play(A.far[Math.floor(Math.random() * A.far.length)]); far(); }, 14000 + Math.random() * 22000); };
    far(); tuneAmbience();
  } catch { amb = null; }
}
// Volume de l'ambiance (réglages). on = false : silence pendant une pause.
export function tuneAmbience(on = true) {
  if (amb) amb.out.gain.setTargetAtTime(on ? amb.base * (opt.vol / 100) * (opt.volAmb / 60) : 0, ctx.currentTime, 0.4);
}

// Vibration. kind : 'fire' (tir), 'hurt' (coup reçu) ou 'ui' (messages, objets) ; chacune se coupe dans les réglages.
const BUZZ = { fire: 'vibFire', hurt: 'vibHurt', ui: 'vibUi' };
export function buzz(pattern, kind = 'ui') {
  if (!opt.vib || !opt[BUZZ[kind]]) return;
  const k = opt.vibPow / 100, p = Array.isArray(pattern) ? pattern.map((v, i) => (i % 2 ? v : Math.round(v * k))) : Math.round(pattern * k);
  try { navigator.vibrate?.(p); } catch { /* ignore */ }
}
