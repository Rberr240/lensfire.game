// Commandes : doigts (regard, tir, joystick), réglages de visée et aide à la visée.
// Le calcul de l'aide est pur (testé par tests/controls.test.mjs) ; bindTouch branche l'écran.

import { opt } from './settings.js';

// Aide à la visée : cone (°) où elle agit, pull (1/s) et max (°/s) du recentrage,
// slow : vitesse du doigt sur la cible, shot (°) : tolérance du tir autour du corps.
export const ASSIST = {
  off: { name: 'Aucune' },
  light: { name: 'Légère', cone: 6, pull: 2.5, max: 14, slow: 0.62, shot: 0.8 },
  strong: { name: 'Forte', cone: 11, pull: 5.5, max: 34, slow: 0.45, shot: 2.2 },
};
export const SNAP = { range: 25, ms: 170 };   // bouton Viser : se tourne vers le zombie le plus proche de l'axe
const DEG = 180 / Math.PI, BODY_H = 1.8 * 0.62, BODY_R = 0.36;

const wrap = (d) => ((d % 360) + 540) % 360 - 180;

// Écart entre le viseur et le torse d'un zombie, en degrés ; r : rayon apparent du corps.
export function aimError(z, me, heading, pitch, eye = 1.45) {
  const dx = z.x - me.x, dy = z.y - me.y, d = Math.max(0.3, Math.hypot(dx, dy)), s = z.scale || 1;
  const yaw = wrap(Math.atan2(dx, dy) * DEG - heading);
  const p = Math.atan2((z.h ?? BODY_H * s) - eye, d) * DEG - pitch;
  return { yaw, pitch: p, off: Math.hypot(yaw, p), r: Math.atan2(BODY_R * s, d) * DEG, d };
}

// Cible la plus proche du viseur, à `cone` degrés au plus du bord du corps. zs : { x, y, scale, dead, hidden }.
export function pickTarget(zs, me, heading, pitch, cone, range = 60, eye = 1.45) {
  let best = null;
  for (const z of zs) {
    if (z.dead || z.hidden) continue;
    const e = aimError(z, me, heading, pitch, eye), gap = Math.max(0, e.off - e.r);
    if (gap > cone || e.d > range) continue;
    if (!best || gap < best.gap || (gap === best.gap && e.d < best.d)) best = { ...e, gap, z };
  }
  return best;
}

// Bouton Viser : cible devant le joueur, sans tenir compte de la hauteur du regard.
export function snapTarget(zs, me, heading) {
  let best = null;
  for (const z of zs) {
    if (z.dead || z.hidden) continue;
    const e = aimError(z, me, heading, 0); if (Math.abs(e.yaw) > opt.snapArc || e.d > SNAP.range) continue;
    const score = Math.abs(e.yaw) + e.d * 1.5;
    if (!best || score < best.score) best = { ...e, score, z };
  }
  return best;
}

// Rotation à ajouter pendant dt secondes : ramène doucement vers le corps, jamais plus loin que lui.
export function pullStep(t, level, dt, force = 1) {
  const L = ASSIST[level]; if (!t || !L?.cone || !(force > 0)) return { yaw: 0, pitch: 0 };
  const inner = t.r * 0.45; if (t.off <= inner) return { yaw: 0, pitch: 0 };
  const need = t.off - inner, step = Math.min(need, need * Math.min(1, L.pull * force * dt), L.max * force * dt), k = step / t.off;
  return { yaw: t.yaw * k, pitch: t.pitch * k };
}

// Degrés par pixel : fin quand le doigt va lentement (viser), rapide quand il balaie (se retourner).
// Sans accélération : une vitesse moyenne, toujours la même.
export function lookGain(pxPerMs, width, sens = 1, zoom = 1, accel = true) {
  const k = !accel ? 0.4 : Math.max(0, Math.min(1, (pxPerMs - 0.12) / 1.1)), s = k * k * (3 - 2 * k);
  return (0.15 + 0.31 * s) * Math.min(1.35, 480 / Math.max(280, Math.min(480, width))) * sens / zoom;
}

const TAP_PX = 9;

// Appui immédiat : un « clic » n'est pas envoyé par le téléphone quand un autre doigt est déjà posé.
export function press(el, fn) {
  el.addEventListener('pointerdown', (e) => { if (e.button > 0 || el.disabled) return; e.preventDefault(); fn(e); });
  el.addEventListener('click', (e) => { if (e.detail === 0) fn(e); }); // clavier, lecteur d'écran
}

/**
 * Chaque doigt garde son rôle du début à la fin : regard, tir ou marche.
 * o : { stage, joy, fireBtn, aimBtn, canLook(), hasJoy(), look(dx, dy, pxPerMs), fire(on), aim(on), tap(), joy(x, y), unlock() }
 */
export function bindTouch(o) {
  const { stage, joyEl, fireBtn, aimBtn } = o, knob = joyEl.querySelector('i');
  const fingers = new Map();
  let base = null; // centre du joystick
  const firing = () => o.fire([...fingers.values()].some((f) => f.fire));

  const setJoy = (e) => {
    const R = joyEl.getBoundingClientRect().width / 2 || 56, k = opt.joySize / 100; // taille réglable (zoom CSS)
    let x = (e.clientX - base.x) / R, y = (e.clientY - base.y) / R;
    const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; }
    knob.style.transform = `translate(${x * R * 0.6 / k}px, ${y * R * 0.6 / k}px)`;
    // Zone morte au centre, pleine vitesse avant le bord.
    const dead = opt.joyDead / 100, m = Math.min(1, Math.max(0, (Math.min(1, d) - dead) / (0.8 - dead))), n = Math.min(1, d) || 1;
    o.joy(x / n * m, -y / n * m);
  };
  const stopJoy = () => { base = null; joyEl.style.translate = ''; joyEl.classList.remove('on'); knob.style.transform = ''; o.joy(0, 0); };
  // Le joystick se pose sous le pouce : tout le coin bas gauche le déclenche au doigt.
  const inJoy = (e) => {
    if (!o.hasJoy() || base) return false;
    if (e.target.closest('#joy')) return true;
    const x = opt.lefty ? stage.clientWidth - e.clientX : e.clientX;
    return opt.joyMode === 'float' && e.pointerType === 'touch' && x < stage.clientWidth * 0.42 && e.clientY > stage.clientHeight * 0.4;
  };
  const startJoy = (e) => {
    const k = opt.joySize / 100, r = joyEl.getBoundingClientRect(), R = r.width / 2, c = { x: r.left + R, y: r.top + R };
    const near = e.pointerType !== 'touch' || opt.joyMode === 'fixed'; // à la souris, le joystick reste en place
    base = near ? c : { x: Math.max(R * 0.6, Math.min(stage.clientWidth - R * 0.6, e.clientX)), y: Math.min(stage.clientHeight - R * 0.6, e.clientY) };
    joyEl.style.translate = near ? '' : `${(base.x - c.x) / k}px ${(base.y - c.y) / k}px`;
    joyEl.classList.add('on'); setJoy(e);
  };

  stage.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const onFire = fireBtn.contains(e.target), onAim = aimBtn.contains(e.target);
    if (!onFire && !onAim && e.target.closest('button, input, form, select, label, #chat-box, .no-look')) return;
    if (!onAim) e.preventDefault();
    o.unlock();
    const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, t: e.timeStamp, v: 0, moved: false, look: false, fire: false, joy: false, tap: false };
    if (!onFire && !onAim && inJoy(e)) { f.joy = true; startJoy(e); }
    else if (o.canLook()) { f.look = !onFire || opt.fireLook; f.fire = onFire; f.tap = !onFire && !onAim; }
    else f.fire = onFire || (!onAim && opt.tapFire);
    fingers.set(e.pointerId, f);
    try { (onFire ? fireBtn : onAim ? aimBtn : stage).setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (onFire) fireBtn.classList.add('down');
    if (onAim) { f.aim = true; o.aim(true); }
    if (f.fire) firing();
  });
  addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    if (f.joy) { setJoy(e); return; }
    if (!f.look) return;
    let dx = e.clientX - f.x, dy = e.clientY - f.y;
    // Petit seuil avant de tourner : plus grand sur les boutons, pour ne pas dévier en appuyant.
    if (!f.moved) {
      const gone = Math.hypot(dx, dy), dead = f.tap ? 4 : 8; if (gone < dead) return;
      f.moved = true; dx *= 1 - dead / gone; dy *= 1 - dead / gone;
    }
    const dt = Math.max(4, Math.min(60, e.timeStamp - f.t));
    f.v += (Math.hypot(dx, dy) / dt - f.v) * 0.5;
    f.x = e.clientX; f.y = e.clientY; f.t = e.timeStamp;
    o.look(dx, dy, f.v);
  });
  const end = (e, cancelled) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    fingers.delete(e.pointerId);
    if (f.joy) stopJoy();
    if (f.aim) o.aim(false);
    if (![...fingers.values()].some((x) => x.fire)) fireBtn.classList.remove('down');
    if (f.fire) firing();
    if (f.tap && !cancelled && opt.tapFire && e.timeStamp - f.t0 < opt.tapMs && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) < TAP_PX) o.tap();
  };
  addEventListener('pointerup', (e) => end(e, false));
  addEventListener('pointercancel', (e) => end(e, true));
  // Appel, notification, changement d'application : aucun doigt ne reste « collé ».
  const release = () => {
    if (!fingers.size) return;
    if ([...fingers.values()].some((f) => f.aim)) o.aim(false);
    fingers.clear(); stopJoy(); fireBtn.classList.remove('down'); o.fire(false); };
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  for (const el of [stage, fireBtn]) el.addEventListener('contextmenu', (e) => e.preventDefault());
  return { release, looking: () => [...fingers.values()].some((f) => f.look && f.moved) };
}
