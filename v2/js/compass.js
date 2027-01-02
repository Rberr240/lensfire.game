// Boussole : direction (cap) vers laquelle pointe la caméra arrière, en degrés
// depuis le nord. Sert à savoir quel joueur se trouve dans la direction visée.

import { opt } from './settings.js';

let heading = null;
let pitch = 0;      // inclinaison de la caméra (degrés, + vers le ciel)
let stamp = 0;
let started = false;
let manual = false;  // vue tournée au doigt (pas de capteur)
let relative = false; // cap relatif (pas aligné sur le nord)
let offset = 0;       // cartes intégrées : la rue est « devant » quel que soit le nord, et le doigt tourne la vue
let free = false;     // vue tournée au doigt même avec un capteur
let touch = false;    // carte intégrée, visée au doigt : le capteur est ignoré
let pitchOff = 0;     // carte intégrée : l'horizon est là où le joueur tient son téléphone
let rebase = false;   // premier relevé du capteur : garder la direction affichée
let lastAbs = 0;      // dernier événement d'orientation absolue reçu

const RAD = Math.PI / 180;

// Part du mouvement suivie à chaque relevé : 0,25 par défaut, moins si le joueur veut une image plus stable.
const follow = () => (opt.gyroSmooth <= 50 ? 0.6 - 0.007 * opt.gyroSmooth : 0.25 - 0.0038 * (opt.gyroSmooth - 50));

function onOrientation(e) {
  if (touch) return;
  let alpha;
  if (typeof e.webkitCompassHeading === 'number') alpha = 360 - e.webkitCompassHeading; // iPhone
  else if (e.absolute && e.alpha != null) { alpha = e.alpha; relative = false; }        // Android
  else if (e.alpha != null) { alpha = e.alpha; relative = true; }                       // cap relatif (sans nord)
  else return;
  if (e.beta == null || e.gamma == null) return;
  const a = alpha * RAD, b = e.beta * RAD, g = e.gamma * RAD;
  // Composante verticale de l'axe Z de l'appareil : la caméra arrière regarde
  // vers -Z, donc son élévation vaut asin(-cos(b)·cos(g)).
  const el = Math.asin(Math.max(-1, Math.min(1, -Math.cos(b) * Math.cos(g)))) / RAD;
  if (rebase || manual) pitch = el; else pitch += (el - pitch) * Math.min(1, follow() * 1.2);
  // Axe Z de l'appareil (sortant de l'écran) exprimé dans le repère est/nord/haut.
  const zx = Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g);
  const zy = Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g);
  // La caméra arrière regarde dans la direction opposée.
  const east = -zx, north = -zy;
  if (Math.hypot(east, north) < 0.25) return; // téléphone à plat : cap indéfini
  const h = (Math.atan2(east, north) / RAD + 360) % 360;
  if (free && (rebase || manual || heading === null)) {
    // Carte intégrée : la vue ne saute pas quand le capteur prend le relais.
    const view = ((heading ?? 0) + offset + 720) % 360;
    offset = (view - h + 720) % 360; pitchOff = -el; heading = h;
  }
  rebase = false;
  if (manual) { manual = false; if (!free) heading = null; }
  if (heading === null) heading = h;
  else {
    const d = ((h - heading + 540) % 360) - 180; // lissage sur le plus court chemin
    heading = (heading + d * follow() + 360) % 360;
  }
  stamp = Date.now();
}

// À appeler depuis un clic : l'iPhone exige une autorisation explicite.
export function initCompass() {
  if (started) return;
  started = true;
  const listen = () => {
    if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', (e) => { if (e.alpha != null) lastAbs = Date.now(); onOrientation(e); });
    // Toujours écouter aussi l'événement simple : repli si l'absolu ne répond pas.
    window.addEventListener('deviceorientation', (e) => { if (Date.now() - lastAbs > 1500) onOrientation(e); });
  };
  try {
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function') {
      D.requestPermission().then((r) => { if (r === 'granted') listen(); else started = false; }).catch(() => { started = false; }); // refus : on pourra redemander
    } else if (D) listen();
  } catch { /* pas de boussole */ }
}

// Cap actuel, ou null si la boussole ne répond pas.
export function getHeading() {
  return heading !== null && (stamp === Infinity || Date.now() - stamp < 3000) ? (heading + offset + 720) % 360 : null;
}

// Carte intégrée : le cap actuel devient `h` (null : retour à la vraie boussole).
export function setVirtualHeading(h) {
  free = h !== null; offset = 0; pitchOff = 0;
  if (h === null) { if (touch) { touch = false; heading = null; pitch = 0; manual = false; stamp = 0; } return; }
  if (touch) { heading = h; pitch = 0; } else pitchOff = getHeading() === null ? 0 : -pitch;
  if (h !== null) offset = ((h - (getHeading() ?? 0)) % 360 + 360) % 360;
}

// Carte intégrée : visée au doigt (true, capteur ignoré) ou en bougeant le téléphone (false).
export function setTouchLook(on) {
  if (touch === !!on) return;
  if (on) { heading = getHeading() ?? 0; pitch = getPitch(); offset = 0; pitchOff = 0; manual = true; stamp = Infinity; touch = true; }
  else { touch = false; rebase = true; }
}

// Inclinaison actuelle de la caméra en degrés (0 = horizon, + = vers le ciel).
export function getPitch() {
  return getHeading() === null ? 0 : Math.max(-80, Math.min(80, pitch + pitchOff));
}

// Mode démo : cap fixe, sans capteur.
export function fakeHeading(h, p = 0) {
  heading = h; pitch = p; pitchOff = 0; stamp = Infinity; manual = false;
}

// true si le capteur d'orientation répond (vraie boussole ou cap relatif).
export function sensorLive() {
  return !manual && heading !== null && stamp !== Infinity && Date.now() - stamp < 3000;
}
export function isManual() { return manual; }
export function isRelative() { return relative; }

// Sans capteur : on tourne la vue en faisant glisser le doigt (degrés).
export function nudgeHeading(dh, dp) {
  if (sensorLive()) { if (free) { offset = ((offset + dh) % 360 + 360) % 360; pitchOff = Math.max(-90, Math.min(90, pitchOff + dp)); } return; }
  if (!manual) { manual = true; heading = heading ?? 0; pitch = 0; }
  heading = ((heading + dh) % 360 + 360) % 360;
  pitch = Math.max(-35, Math.min(35, pitch + dp));
  stamp = Infinity;
}
