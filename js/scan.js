// Analyse du lieu avant de jouer (hôte seulement).
// 1) Type de lieu : fermé (pièce, garage) ou ouvert (rue, parc), deviné puis confirmé.
// 2) Analyse :
//    - Android compatible (WebXR + ARCore) : vrai scan 3D, points du sol, murs et obstacles.
//    - Sinon, lieu fermé : on vise le pied des murs et des meubles (distance calculée avec
//      l'inclinaison du téléphone et la boussole), ou on entre les dimensions de la pièce.
//    - Sinon, lieu ouvert : on fait le tour de la zone au GPS, ou zone ronde autour de soi.
// 3) Carte : plan, note de qualité, conseils, « Recommencer » ou « Utiliser cette carte ».
// Résultat : une arène (js/arena.js), ou null si on joue sans carte.

import { buildArena, encodeArena, decodeArena, convexHull, rectPoly, circlePoly, polyArea, findPath } from './arena.js';
import { initCompass, getHeading, getPitch, sensorLive } from './compass.js';

const KEY = 'lensfire.arena';
const PHONE_H = 1.35;        // m : hauteur du téléphone tenu à hauteur de poitrine
const RAD = Math.PI / 180;

// ---------- Mémoire du dernier lieu ----------
export function savedArena() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null');
    const a = o && decodeArena(o.enc);
    return a ? { arena: a, at: o.at } : null;
  } catch { return null; }
}
function saveArena(a) {
  try { localStorage.setItem(KEY, JSON.stringify({ enc: encodeArena(a), at: Date.now() })); } catch { /* ignore */ }
}

// ---------- Bibliothèque de cartes (bases de jeu réutilisables) ----------
// Chaque carte analysée est gardée dans le téléphone avec un nom : on peut rejouer dans le même
// lieu sans le rescanner, ou la donner à un ami (fichier .json) qui hébergera la partie.
// localStorage suffit : une carte encodée pèse quelques Ko (12 cartes au plus).
const MAPS_KEY = 'lensfire.maps', MAX_MAPS = 12;
export function listMaps() {
  try {
    const list = JSON.parse(localStorage.getItem(MAPS_KEY) || '[]');
    return Array.isArray(list) ? list.filter((m) => m && m.id && m.enc && decodeArena(m.enc)) : [];
  } catch { return []; }
}
function writeMaps(list) { try { localStorage.setItem(MAPS_KEY, JSON.stringify(list.slice(0, MAX_MAPS))); return true; } catch { return false; } }
export function defaultMapName(a, at = Date.now()) {
  const d = new Date(at);
  return `${a.kind === 'indoor' ? 'Pièce' : 'Terrain'} ${Math.round(a.area)} m² · ${d.getDate()}/${d.getMonth() + 1}`;
}
const cleanName = (n) => String(n ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40);
/** Ajoute (ou met à jour, si id) une carte. Renvoie son id. */
export function saveMap(a, name, id = null) {
  const list = listMaps(), at = Date.now();
  const rec = { id: id || `m${at.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, name: cleanName(name) || defaultMapName(a, at), enc: encodeArena(a), at };
  const rest = list.filter((m) => m.id !== rec.id);
  writeMaps([rec, ...rest]);
  return rec.id;
}
export function deleteMap(id) { writeMaps(listMaps().filter((m) => m.id !== id)); }
export function mapFileText(rec) { return JSON.stringify({ lensfireMap: 1, name: rec.name, at: rec.at, map: rec.enc }); }
/** Lit un fichier de carte (.json exporté par le jeu). Renvoie { name, arena } ou lance une erreur claire. */
export function parseMapFile(text) {
  let o; try { o = JSON.parse(text); } catch { throw new Error('Ce fichier n\'est pas une carte Lensfire.'); }
  const a = o && o.lensfireMap === 1 ? decodeArena(o.map) : null;
  if (!a) throw new Error('Carte illisible ou d\'une version inconnue.');
  return { name: cleanName(o.name) || defaultMapName(a), arena: a };
}

export function arenaLabel(a) {
  if (!a) return 'Aucun lieu analysé';
  return `${a.kind === 'indoor' ? 'Lieu fermé' : 'Lieu ouvert'} · ${Math.round(a.area)} m² · ${a.obs.length} obstacle${a.obs.length > 1 ? 's' : ''} · qualité ${a.quality} %`;
}

// ---------- Détection du type de lieu ----------
export async function xrSupported() {
  try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch { return false; }
}

// Précision GPS sur quelques secondes : bonne → dehors, absente ou mauvaise → dedans.
function sampleGps(ms = 4000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    let best = null, id = null;
    const done = () => { if (id !== null) navigator.geolocation.clearWatch(id); resolve(best); };
    id = navigator.geolocation.watchPosition((p) => {
      if (!best || p.coords.accuracy < best.acc) best = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy };
    }, () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: ms });
    setTimeout(done, ms);
  });
}

export function guessKind(gps) {
  if (!gps) return { kind: 'indoor', why: 'Pas de signal GPS : sûrement un lieu fermé.' };
  if (gps.acc <= 12) return { kind: 'outdoor', why: `GPS précis (${Math.round(gps.acc)} m) : sûrement dehors.` };
  if (gps.acc >= 30) return { kind: 'indoor', why: `GPS imprécis (${Math.round(gps.acc)} m) : sûrement à l'intérieur.` };
  return { kind: null, why: `GPS moyen (${Math.round(gps.acc)} m) : choisis toi-même.` };
}

const toLocal = (o, p) => ({ x: (p.lon - o.lon) * RAD * 6371000 * Math.cos(o.lat * RAD), y: (p.lat - o.lat) * RAD * 6371000 });

// Point du sol visé (téléphone incliné vers le bas), en m autour de l'endroit où l'on se tient.
export function aimPoint(heading, pitch, h = PHONE_H, max = 25) {
  if (heading === null || pitch > -6) return null;
  const d = Math.min(max, h / Math.tan(-pitch * RAD));
  return { x: Math.sin(heading * RAD) * d, y: Math.cos(heading * RAD) * d, d };
}

// Obstacle posé en visant son pied : boîte placée juste derrière le point visé, en travers du regard.
const OBSTACLE_KINDS = {
  low: { name: 'Meuble bas', w: 0.9, d: 0.7, h: 0.7 },
  tall: { name: 'Grand meuble, mur', w: 1.4, d: 0.5, h: 1.9 },
  post: { name: 'Poteau, arbre', w: 0.5, d: 0.5, h: 2.6 },
  car: { name: 'Voiture', w: 1.9, d: 4.3, h: 1.5 },
};
export function obstacleAt(p, heading, kind) {
  const k = OBSTACLE_KINDS[kind] || OBSTACLE_KINDS.low;
  const ux = Math.sin(heading * RAD), uy = Math.cos(heading * RAD);
  const half = k.d / 2;
  const theta = Math.atan2(uy, ux);
  return { x: p.x + ux * half, y: p.y + uy * half, w: k.w, d: k.d, h: k.h, r: theta - Math.PI / 2 };
}

// ---------- Scan WebXR (Android + ARCore) ----------
// Convertit le repère WebXR (x à droite, y en haut, -z devant au départ) en mètres est/nord,
// grâce au cap de la boussole au lancement.
function edgeDist(poly, x, y) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

function xrToMap(h0) {
  const f = { x: Math.sin(h0 * RAD), y: Math.cos(h0 * RAD) }, r = { x: Math.cos(h0 * RAD), y: -Math.sin(h0 * RAD) };
  return (x, z) => ({ x: x * r.x - z * f.x, y: x * r.y - z * f.y });
}

/**
 * Transforme les points du scan en carte. pts : [{ x, y, z, ny }] dans le repère WebXR
 * (y = hauteur, ny = composante verticale de la normale). Exporté pour les tests.
 */
export function arenaFromPoints({ pts, taps = [], planes = [], spot = null, heading = 0, kind = 'indoor', seconds = 0, anchor = null }) {
  const map = xrToMap(heading || 0);
  const horiz = pts.filter((p) => p.ny > 0.8).map((p) => p.y).sort((a, b) => a - b);
  const all = pts.map((p) => p.y).sort((a, b) => a - b);
  const floorY = horiz.length ? horiz[Math.floor(horiz.length * 0.1)] : all.length ? all[Math.floor(all.length * 0.05)] : 0;
  const cell = 0.25, cells = new Map();
  const key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  const floorPts = [];
  for (const p of pts) {
    const m = map(p.x, p.z), dy = p.y - floorY;
    const c = cells.get(key(m.x, m.y)) || { floor: 0, top: 0, wall: 0 };
    if (p.ny > 0.8 && Math.abs(dy) < 0.12) { c.floor++; floorPts.push([m.x, m.y]); }
    else if (p.ny > 0.8 && dy > 0.2) c.top = Math.max(c.top, dy);
    else if (p.ny < 0.5 && dy > 0.15) c.wall = Math.max(c.wall, Math.max(dy + 0.6, 1.9));
    cells.set(key(m.x, m.y), c);
  }
  // Plans verticaux détectés (murs) : on échantillonne leur bord bas.
  const wallPts = [];
  for (const pl of planes) {
    if (pl.vertical) for (const q of pl.points) { const m = map(q.x, q.z); wallPts.push([m.x, m.y]); const c = cells.get(key(m.x, m.y)) || { floor: 0, top: 0, wall: 0 }; c.wall = Math.max(c.wall, 2.2); cells.set(key(m.x, m.y), c); }
    else if (Math.abs(pl.y - floorY) < 0.15) for (const q of pl.points) { const m = map(q.x, q.z); floorPts.push([m.x, m.y]); }
  }
  const boundPts = floorPts.concat(wallPts, [...cells.entries()].filter(([, c]) => c.wall).map(([k]) => k.split(',').map((v) => (+v + 0.5) * cell)));
  let poly = convexHull(boundPts);
  if (kind === 'outdoor' && poly.length >= 3) {
    // Dehors, la caméra ne voit pas loin : on agrandit un peu la zone.
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    poly = poly.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / d) * 2, y + ((y - cy) / d) * 2]; });
  }
  if (poly.length < 3 || polyArea(poly) < 2) throw new Error('Scan trop court : balaie le sol et les murs plus longtemps.');
  // Cases occupées → boîtes fusionnées par ligne.
  const occ = new Map();
  for (const [k, c] of cells) {
    const h = Math.max(c.wall, c.top); // un dessus de table au-dessus du sol visible reste un obstacle
    if (h <= 0.2) continue;
    // Dedans, les cases collées au contour sont les murs eux-mêmes : le contour les représente déjà.
    if (kind === 'indoor') { const [i, j] = k.split(',').map(Number); if (edgeDist(poly, (i + 0.5) * cell, (j + 0.5) * cell) < 0.4) continue; }
    occ.set(k, h);
  }
  const rows = new Map();
  for (const [k, h] of occ) { const [i, j] = k.split(',').map(Number); if (!rows.has(j)) rows.set(j, []); rows.get(j).push([i, h]); }
  const obstacles = [];
  for (const [j, list] of rows) {
    list.sort((a, b) => a[0] - b[0]);
    let start = null, prev = null, hmax = 0;
    const flush = () => { if (start !== null) obstacles.push({ x: ((start + prev + 1) / 2) * cell, y: (j + 0.5) * cell, w: (prev - start + 1) * cell, d: cell, h: hmax, r: 0 }); };
    for (const [i, h] of list) {
      if (prev !== null && i === prev + 1) { prev = i; hmax = Math.max(hmax, h); continue; }
      flush(); start = i; prev = i; hmax = h;
    }
    flush();
  }
  // Fusionne les boîtes identiques de lignes voisines (moins d'obstacles à envoyer).
  obstacles.sort((a, b) => a.x - b.x || a.w - b.w || a.y - b.y);
  for (let n = obstacles.length - 1; n > 0; n--) {
    const a = obstacles[n - 1], b = obstacles[n];
    if (a.x === b.x && a.w === b.w && Math.abs(a.y + a.d / 2 - (b.y - b.d / 2)) < 1e-6) {
      const y0 = a.y - a.d / 2, y1 = b.y + b.d / 2;
      a.y = (y0 + y1) / 2; a.d = y1 - y0; a.h = Math.max(a.h, b.h); obstacles.splice(n, 1);
    }
  }
  for (const t of taps) { const m = map(t.x, t.z); obstacles.push(obstacleAt(m, heading + (t.yaw || 0), t.kind || 'low')); }
  const sp = spot ? map(spot.x, spot.z) : null;
  const area = polyArea(poly), floorArea = new Set(floorPts.map(([x, y]) => key(x, y))).size * cell * cell;
  const coverage = Math.min(1, floorArea / Math.max(1, area));
  const quality = Math.round(40 * coverage + 30 * Math.min(1, pts.length / 1500) + 20 * Math.min(1, seconds / 40) + (planes.length ? 10 : 0));
  return buildArena({ kind, poly, obstacles: obstacles.slice(0, 300), spot: sp, quality, source: 'webxr', anchor });
}

async function runXrScan(ui, kind, anchor) {
  const h0 = getHeading() ?? 0;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { xrCompatible: true, alpha: true }) || canvas.getContext('webgl', { xrCompatible: true, alpha: true });
  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'],
    optionalFeatures: ['dom-overlay', 'plane-detection', 'local-floor'],
    domOverlay: { root: ui.root },
  });
  ui.root.classList.add('xr');
  await gl.makeXRCompatible?.();
  session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl) });
  const ref = await session.requestReferenceSpace('local');
  const viewer = await session.requestReferenceSpace('viewer');
  // Plusieurs rayons autour du centre pour récolter plus de points à chaque image.
  const rays = [[0, 0], [-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.3], [-0.25, -0.25], [0.25, -0.25]];
  const sources = [];
  for (const [dx, dy] of rays) {
    try { sources.push(await session.requestHitTestSource({ space: viewer, offsetRay: new XRRay({ x: 0, y: 0, z: 0 }, { x: dx, y: dy, z: -1 }) })); } catch { /* ignore */ }
  }
  const pts = [], taps = [], planes = new Map();
  let spot = null, last = null, center = null;
  const t0 = performance.now();
  return new Promise((resolve, reject) => {
    let finished = false;
    const end = (cancel) => {
      if (finished) return; finished = true;
      session.end().catch(() => {});
      ui.root.classList.remove('xr');
      if (cancel) return resolve(null);
      try {
        resolve(arenaFromPoints({ pts, taps, planes: [...planes.values()], spot, heading: h0, kind, seconds: (performance.now() - t0) / 1000, anchor }));
      } catch (e) { reject(e); }
    };
    ui.xrStop = end;
    session.addEventListener('select', () => {
      if (center) { taps.push({ x: center.x, z: center.z, kind: ui.obsKind, yaw: 0 }); ui.flash(`${OBSTACLE_KINDS[ui.obsKind].name} ajouté`); }
    });
    session.addEventListener('end', () => end(false));
    const frame = (time, f) => {
      if (finished) return;
      session.requestAnimationFrame(frame);
      const vp = f.getViewerPose(ref);
      if (vp) { const p = vp.transform.position; spot = { x: p.x, z: p.z }; }
      center = null;
      sources.forEach((src, i) => {
        const r = f.getHitTestResults(src)[0];
        const pose = r?.getPose(ref);
        if (!pose) return;
        const { x, y, z } = pose.transform.position, o = pose.transform.orientation;
        // Normale = axe y local de la pose.
        const ny = 1 - 2 * (o.x * o.x + o.z * o.z);
        if (i === 0) center = { x, z };
        if (pts.length < 20000 && (!last || Math.hypot(x - last.x, y - last.y, z - last.z) > 0.04)) { pts.push({ x, y, z, ny }); last = { x, y, z }; }
      });
      if (f.detectedPlanes) {
        for (const pl of f.detectedPlanes) {
          const pose = f.getPose(pl.planeSpace, ref);
          if (!pose) continue;
          const m = pose.transform.matrix;
          const points = pl.polygon.map((q) => ({ x: m[0] * q.x + m[8] * q.z + m[12], z: m[2] * q.x + m[10] * q.z + m[14] }));
          planes.set(pl, { vertical: pl.orientation === 'vertical', y: m[13], points });
        }
      }
      const gl2 = gl; gl2.bindFramebuffer(gl2.FRAMEBUFFER, session.renderState.baseLayer.framebuffer); gl2.clearColor(0, 0, 0, 0); gl2.clear(gl2.COLOR_BUFFER_BIT);
      const secs = (performance.now() - t0) / 1000;
      ui.progress(Math.min(1, Math.max(pts.length / 1500, secs / 45)), `${pts.length} points · ${planes.size} surfaces · ${Math.round(secs)} s`, secs >= 15 && pts.length >= 200);
      if (secs >= 75) end(false);
    };
    session.requestAnimationFrame(frame);
  });
}

// ---------- Plan (aperçu) ----------
function drawPlan(cv, a, extra = {}) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const pts = a ? a.poly : extra.poly || [];
  const all = pts.concat((extra.marks || []).map((p) => [p.x, p.y]), [[0, 0]]);
  if (extra.aim) all.push([extra.aim.x, extra.aim.y]);
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const [x, y] of all) { minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y); }
  const span = Math.max(4, maxx - minx, maxy - miny) * 1.15, k = Math.min(W, H) / span;
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
  const P = (x, y) => [W / 2 + (x - cx) * k, H / 2 - (y - cy) * k];
  if (a) {
    ctx.fillStyle = 'rgba(155, 225, 93, .16)';
    for (let j = 0; j < a.h; j++) for (let i = 0; i < a.w; i++) if (a.grid[j * a.w + i]) { const [x, y] = P(a.ox + i * a.cell, a.oy + (j + 1) * a.cell); ctx.fillRect(x, y, a.cell * k + 0.5, a.cell * k + 0.5); }
  }
  if (pts.length) {
    ctx.beginPath(); pts.forEach(([x, y], i) => { const [u, v] = P(x, y); i ? ctx.lineTo(u, v) : ctx.moveTo(u, v); });
    if (a || pts.length > 2) ctx.closePath();
    ctx.strokeStyle = a?.kind === 'indoor' || extra.indoor ? '#f1ece2' : '#9be15d'; ctx.lineWidth = 2; ctx.setLineDash(a?.kind === 'outdoor' ? [6, 5] : []); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const o of (a ? a.obs : extra.obs || [])) {
    const [u, v] = P(o.x, o.y);
    ctx.save(); ctx.translate(u, v); ctx.rotate(-o.r);
    ctx.fillStyle = o.h >= 1.2 ? 'rgba(224, 69, 58, .85)' : 'rgba(224, 164, 88, .85)';
    ctx.fillRect((-o.w / 2) * k, (-o.d / 2) * k, o.w * k, o.d * k); ctx.restore();
  }
  for (const m of extra.marks || []) { const [u, v] = P(m.x, m.y); ctx.fillStyle = '#f1ece2'; ctx.beginPath(); ctx.arc(u, v, 4, 0, 7); ctx.fill(); }
  if (extra.aim) { const [u, v] = P(extra.aim.x, extra.aim.y); ctx.strokeStyle = '#9be15d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(u, v, 7, 0, 7); ctx.stroke(); }
  if (extra.path?.length) {
    ctx.strokeStyle = 'rgba(224, 69, 58, .9)'; ctx.setLineDash([4, 4]); ctx.beginPath();
    const [u0, v0] = P(extra.path[0].x, extra.path[0].y); ctx.moveTo(u0, v0);
    for (const p of extra.path) { const [u, v] = P(p.x, p.y); ctx.lineTo(u, v); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  const me = a?.spot || { x: 0, y: 0 };
  const [mu, mv] = P(me.x, me.y);
  ctx.fillStyle = '#4aa8ff'; ctx.beginPath(); ctx.arc(mu, mv, 6, 0, 7); ctx.fill();
  // Échelle 1 m / 5 m
  const m = span > 30 ? 10 : span > 12 ? 5 : 1;
  ctx.fillStyle = 'rgba(241, 236, 226, .7)'; ctx.fillRect(12, H - 16, m * k, 3);
  ctx.font = '11px system-ui'; ctx.fillText(`${m} m`, 12, H - 22);
}

// ---------- Interface ----------
const TIPS = {
  indoor: ['Allume la lumière : la caméra voit mieux.', 'Range ce qui traîne au sol au milieu de la pièce.', 'Tiens le téléphone à hauteur de poitrine.'],
  outdoor: ['Joue loin des routes et des parkings.', 'Évite les bâtiments hauts : ils faussent le GPS.', 'Marche lentement pendant le tour de la zone.'],
};

function qualityTips(a) {
  const t = [];
  if (a.quality < 50) t.push(a.source === 'webxr' ? 'Balaie plus longtemps le sol et le bas des murs.' : 'Ajoute plus de coins ou de points de contour.');
  if (a.kind === 'indoor' && a.area < 6) t.push('Pièce petite : peu de zombies à la fois, ça reste jouable.');
  if (a.kind === 'indoor' && !a.obs.length) t.push('Aucun obstacle : marque les meubles pour que les zombies les contournent.');
  if (a.kind === 'outdoor' && a.area > 3000) t.push('Grande zone : les zombies mettront du temps à arriver.');
  if (!t.length) t.push('Carte prête : les zombies contourneront les obstacles et les balles s\'arrêteront sur les murs.');
  return t;
}

/**
 * Ouvre l'écran d'analyse. options.allowSkip : bouton « Jouer sans carte ».
 * Résout { arena } (carte choisie), { arena: null } (sans carte) ou null (annulé).
 */
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Partage d'une carte : feuille de partage du téléphone (WhatsApp, mail…) si possible, sinon téléchargement.
async function shareMap(rec) {
  const name = `${rec.name.replace(/[^\w\- ]+/g, '').trim() || 'carte'}.lensfire.json`;
  const file = new File([mapFileText(rec)], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: `Carte Lensfire · ${rec.name}` }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  const url = URL.createObjectURL(file), link = document.createElement('a');
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// getCamera : renvoie le flux caméra du jeu, réutilisé ici (un seul flux à la fois :
// sur iPhone un second flux coupe le premier, sur Android il est refusé).
// releaseCamera : libère ce flux avant le scan 3D (WebXR ouvre lui-même la caméra).
export function openArenaScan({ allowSkip = true, current = null, getCamera, releaseCamera } = {}) {
  initCompass();
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.id = 'arena-scan';
    root.className = 'ascan';
    root.innerHTML = `
      <video class="ascan-cam" playsinline muted autoplay></video>
      <div class="ascan-shade"></div>
      <header class="ascan-top">
        <button class="ascan-x" aria-label="Fermer">✕</button>
        <ol class="ascan-steps"><li data-s="1">Lieu</li><li data-s="2">Analyse</li><li data-s="3">Carte</li></ol>
      </header>
      <div class="ascan-reticle hidden"><i></i><b></b></div>
      <section class="ascan-panel"></section>
      <p class="ascan-flash"></p>`;
    document.body.appendChild(root);
    const $ = (s) => root.querySelector(s);
    const panel = $('.ascan-panel'), cam = $('.ascan-cam');
    let gpsWatch = null, raf = 0, kind = null, gps = null, closed = false;
    const ui = { root, obsKind: 'low', xrStop: null };
    ui.flash = (t) => { const f = $('.ascan-flash'); f.textContent = t; f.classList.add('on'); clearTimeout(ui._ft); ui._ft = setTimeout(() => f.classList.remove('on'), 1400); };
    ui.progress = (k, text, canFinish) => {
      const bar = panel.querySelector('.ascan-bar i'); if (bar) bar.style.width = `${Math.round(k * 100)}%`;
      const t = panel.querySelector('.ascan-live'); if (t) t.textContent = text;
      const b = panel.querySelector('[data-a="xr-done"]'); if (b) b.disabled = !canFinish;
    };
    const step = (n) => (panel.classList.remove('compact'), root.querySelectorAll('.ascan-steps li').forEach((li) => li.classList.toggle('on', +li.dataset.s <= n)));
    const cleanup = () => {
      closed = true; cancelAnimationFrame(raf);
      if (gpsWatch !== null) navigator.geolocation?.clearWatch(gpsWatch);
      cam.srcObject = null; // le flux appartient au jeu : on ne l'arrête pas
      ui.xrStop?.(true);
      root.remove();
    };
    const finish = (v) => { cleanup(); resolve(v); };
    $('.ascan-x').onclick = () => finish(null);

    async function camera(on) {
      root.classList.toggle('live', on);
      if (!on) return;
      try {
        const stream = await getCamera();
        if (closed) return;
        if (cam.srcObject !== stream) cam.srcObject = stream; await cam.play().catch(() => {});
      } catch { ui.flash('Caméra indisponible : tu peux quand même entrer la carte à la main.'); }
    }

    // ----- Étape 1 : type de lieu -----
    async function chooseKind() {
      step(1); camera(false); $('.ascan-reticle').classList.add('hidden');
      const maps = listMaps();
      panel.innerHTML = `
        <h2>Analyser le lieu</h2>
        <p class="ascan-sub">Toi seul analyses le lieu : les joueurs qui rejoignent avec le code recevront ta carte.</p>
        ${maps.length ? `<div class="ascan-maps"><h3>Mes cartes</h3>${maps.map((m) => { const ma = decodeArena(m.enc); return `<div class="ascan-map"><button class="ascan-map-go" data-map="${m.id}"><b>${esc(m.name)}</b><small>${arenaLabel(ma)}</small></button><button class="ascan-map-ic" data-exp="${m.id}" aria-label="Partager">⇪</button><button class="ascan-map-ic" data-del="${m.id}" aria-label="Supprimer">✕</button></div>`; }).join('')}</div>` : ''}
        <label class="link ascan-import">Importer une carte (fichier reçu d'un ami)<input type="file" accept=".json,application/json" hidden></label>
        <p class="ascan-guess">Détection en cours…</p>
        <div class="ascan-kinds">
          <button data-k="indoor"><svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7v9H3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 20v-6h6v6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><b>Lieu fermé</b><small>Chambre, salon, garage, hangar</small></button>
          <button data-k="outdoor"><svg viewBox="0 0 24 24"><circle cx="17" cy="7" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M2 20l6-8 4 5 3-3 7 6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg><b>Lieu ouvert</b><small>Rue calme, parc, terrain, plage</small></button>
        </div>
        ${current ? '<button class="btn" data-a="keep">Garder la carte actuelle</button>' : ''}
        ${allowSkip ? '<button class="btn" data-a="skip">Jouer sans analyser le lieu</button>' : ''}`;
      const detect = Promise.all([sampleGps(3500), xrSupported()]);
      panel.querySelectorAll('[data-k]').forEach((b) => { b.onclick = async () => { kind = b.dataset.k; b.classList.add('wait'); await detect; if (!closed) chooseMethod(); }; });
      panel.querySelectorAll('[data-map]').forEach((b) => { b.onclick = () => { const m = listMaps().find((x) => x.id === b.dataset.map); if (m) showResult(decodeArena(m.enc), m); }; });
      panel.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { const m = maps.find((x) => x.id === b.dataset.del); if (m && confirm(`Supprimer la carte « ${m.name} » de ce téléphone ?`)) { deleteMap(m.id); chooseKind(); } }; });
      panel.querySelectorAll('[data-exp]').forEach((b) => { b.onclick = () => { const m = maps.find((x) => x.id === b.dataset.exp); if (m) shareMap(m); }; });
      panel.querySelector('.ascan-import input').onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { const r = parseMapFile(await f.slice(0, 200000).text()); showResult(r.arena, { id: null, name: r.name, imported: true }); } catch (err) { ui.flash(err.message); }
      };
      panel.querySelector('[data-a="keep"]')?.addEventListener('click', () => finish({ arena: current }));
      panel.querySelector('[data-a="skip"]')?.addEventListener('click', () => finish({ arena: null }));
      const [g, xr] = await detect;
      if (closed) return;
      gps = g; ui.xr = xr;
      const guess = guessKind(g);
      const el = panel.querySelector('.ascan-guess');
      if (el) el.textContent = `${guess.why} ${xr ? 'Scan 3D disponible sur ce téléphone.' : 'Scan 3D indisponible ici : analyse guidée.'}`;
      if (guess.kind) panel.querySelector(`[data-k="${guess.kind}"]`)?.classList.add('suggest');
    }

    // ----- Étape 2 : méthode -----
    function chooseMethod() {
      step(2);
      const xr = ui.xr;
      panel.innerHTML = `
        <h2>${kind === 'indoor' ? 'Lieu fermé' : 'Lieu ouvert'}</h2>
        <ul class="ascan-tips">${TIPS[kind].map((t) => `<li>${t}</li>`).join('')}</ul>
        ${xr ? '<button class="btn primary" data-m="xr">Scanner en 3D (30 à 60 s)</button>' : ''}
        ${kind === 'indoor'
          ? `<button class="btn ${xr ? '' : 'primary'}" data-m="aim">Viser les murs et les meubles</button><button class="btn" data-m="rect">Entrer les dimensions de la pièce</button>`
          : `<button class="btn ${xr ? '' : 'primary'}" data-m="walk">Faire le tour de la zone (GPS)</button><button class="btn" data-m="circle">Zone ronde autour de moi</button>`}
        <button class="link" data-m="back">‹ Changer de type de lieu</button>`;
      panel.querySelector('[data-m="xr"]')?.addEventListener('click', xrMethod);
      panel.querySelector('[data-m="aim"]')?.addEventListener('click', () => aimMethod());
      panel.querySelector('[data-m="rect"]')?.addEventListener('click', rectMethod);
      panel.querySelector('[data-m="walk"]')?.addEventListener('click', walkMethod);
      panel.querySelector('[data-m="circle"]')?.addEventListener('click', circleMethod);
      panel.querySelector('[data-m="back"]').onclick = chooseKind;
    }

    const obsPicker = () => `<div class="ascan-obs">${Object.entries(OBSTACLE_KINDS).filter(([k]) => kind === 'outdoor' || k !== 'car').map(([k, o]) => `<button data-o="${k}" class="${k === ui.obsKind ? 'on' : ''}">${o.name}</button>`).join('')}</div>`;
    const bindObs = () => panel.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { ui.obsKind = b.dataset.o; panel.querySelectorAll('[data-o]').forEach((x) => x.classList.toggle('on', x === b)); }; });

    // ----- Scan WebXR -----
    async function xrMethod() {
      panel.innerHTML = `
        <h2>Scan 3D</h2>
        <p class="ascan-sub">Balaie lentement le sol, puis le bas des murs et des meubles. Touche l'écran en visant un meuble pour le marquer.</p>
        <div class="ascan-bar"><i></i></div><p class="ascan-live">Démarrage…</p>
        ${obsPicker()}
        <div class="row"><button class="btn primary" data-a="xr-done" disabled>Terminer</button><button class="btn" data-a="xr-cancel">Annuler</button></div>`;
      bindObs();
      panel.querySelector('[data-a="xr-done"]').onclick = () => ui.xrStop?.(false);
      panel.querySelector('[data-a="xr-cancel"]').onclick = () => { ui.xrStop?.(true); chooseMethod(); };
      cam.srcObject = null; releaseCamera?.();
      try {
        const a = await runXrScan(ui, kind, kind === 'outdoor' && gps ? { lat: gps.lat, lon: gps.lon } : null);
        ui.xrStop = null;
        if (a) showResult(a);
      } catch (e) {
        ui.xrStop = null; ui.flash(e.message || 'Scan 3D impossible'); chooseMethod();
      }
    }

    // ----- Viser (sans WebXR) -----
    function aimMethod() {
      camera(true); $('.ascan-reticle').classList.remove('hidden');
      panel.classList.add('compact');
      const marks = [], obs = [];
      const anchor = kind === 'outdoor' && gps ? { lat: gps.lat, lon: gps.lon } : null;
      panel.innerHTML = `
        <h2>${kind === 'indoor' ? 'Vise le pied de chaque mur' : 'Vise les obstacles'}</h2>
        <p class="ascan-sub ascan-help">${kind === 'indoor' ? 'Reste au même endroit, au milieu de la pièce. Vise un coin au ras du sol, touche « Coin », puis le coin suivant, dans l\'ordre. Pour un meuble, vise son pied et touche « Obstacle ».' : 'Vise le pied d\'un obstacle et touche « Obstacle ».'}</p>
        ${obsPicker()}
        <canvas class="ascan-plan" width="320" height="200"></canvas>
        <p class="ascan-live"></p>
        <div class="row ascan-actions">
          ${kind === 'indoor' ? '<button class="btn primary" data-a="corner">Coin</button>' : ''}
          <button class="btn" data-a="obstacle">Obstacle</button>
          <button class="btn" data-a="undo">Annuler</button>
        </div>
        <button class="btn primary" data-a="done" disabled>Terminer</button>
        <button class="link" data-a="back">‹ Retour</button>`;
      bindObs();
      panel.querySelector('.ascan-help').onclick = (e) => e.currentTarget.classList.toggle('open');
      const cv = panel.querySelector('.ascan-plan'), live = panel.querySelector('.ascan-live');
      const history = [];
      const current = () => aimPoint(getHeading(), getPitch(), PHONE_H, kind === 'indoor' ? 12 : 25);
      panel.querySelector('[data-a="corner"]')?.addEventListener('click', () => { const p = current(); if (!p) return ui.flash('Incline le téléphone vers le sol.'); marks.push(p); history.push('m'); ui.flash(`Coin ${marks.length} à ${p.d.toFixed(1)} m`); });
      panel.querySelector('[data-a="obstacle"]').onclick = () => { const p = current(); if (!p) return ui.flash('Vise le pied de l\'obstacle, téléphone incliné vers le sol.'); obs.push(obstacleAt(p, getHeading(), ui.obsKind)); history.push('o'); ui.flash(`${OBSTACLE_KINDS[ui.obsKind].name} à ${p.d.toFixed(1)} m`); };
      panel.querySelector('[data-a="undo"]').onclick = () => { const h = history.pop(); if (h === 'm') marks.pop(); else if (h === 'o') obs.pop(); };
      panel.querySelector('[data-a="back"]').onclick = () => { cancelAnimationFrame(raf); chooseMethod(); };
      panel.querySelector('[data-a="done"]').onclick = () => {
        cancelAnimationFrame(raf);
        try {
          const poly = kind === 'indoor' ? marks.map((p) => [p.x, p.y]) : circlePoly(25);
          const q = (kind === 'indoor' ? Math.min(75, 40 + marks.length * 8) : 50) + Math.min(15, obs.length * 5) + (sensorLive() ? 10 : 0);
          showResult(buildArena({ kind, poly, obstacles: obs, spot: { x: 0, y: 0 }, quality: q, source: 'guide', anchor }));
        } catch (e) { ui.flash(e.message); loop(); }
      };
      const loop = () => {
        if (closed) return;
        const p = current();
        const ret = $('.ascan-reticle');
        ret.classList.toggle('ok', !!p);
        ret.querySelector('b').textContent = p ? `${p.d.toFixed(1)} m` : (getHeading() === null ? 'Boussole indisponible' : 'Incline vers le sol');
        live.textContent = kind === 'indoor' ? `${marks.length} coin${marks.length > 1 ? 's' : ''} · ${obs.length} obstacle${obs.length > 1 ? 's' : ''}` : `${obs.length} obstacle${obs.length > 1 ? 's' : ''}`;
        panel.querySelector('[data-a="done"]').disabled = kind === 'indoor' ? marks.length < 3 : false;
        drawPlan(cv, null, { poly: marks.map((m) => [m.x, m.y]), marks, obs, aim: p, indoor: kind === 'indoor' });
        raf = requestAnimationFrame(loop);
      };
      loop();
    }

    // ----- Dimensions de la pièce -----
    function rectMethod() {
      camera(false); $('.ascan-reticle').classList.add('hidden');
      panel.innerHTML = `
        <h2>Dimensions de la pièce</h2>
        <p class="ascan-sub">Mets-toi au milieu de la pièce, face au mur le plus long.</p>
        <div class="ascan-dims">
          <label>Largeur <input type="number" data-d="w" min="2" max="40" step="0.5" value="4"> m</label>
          <label>Profondeur <input type="number" data-d="d" min="2" max="40" step="0.5" value="5"> m</label>
        </div>
        <button class="btn primary" data-a="ok">Créer la carte</button>
        <button class="link" data-a="back">‹ Retour</button>`;
      panel.querySelector('[data-a="back"]').onclick = chooseMethod;
      panel.querySelector('[data-a="ok"]').onclick = () => {
        const w = Math.max(2, Math.min(40, +panel.querySelector('[data-d="w"]').value || 4));
        const d = Math.max(2, Math.min(40, +panel.querySelector('[data-d="d"]').value || 5));
        const h = getHeading() ?? 0;
        try { showResult(buildArena({ kind: 'indoor', poly: rectPoly(w, d, 0, 0, -h * RAD), spot: { x: 0, y: 0 }, quality: 45, source: 'dims' })); } catch (e) { ui.flash(e.message); }
      };
    }

    // ----- Tour de la zone au GPS -----
    function walkMethod() {
      camera(false); $('.ascan-reticle').classList.add('hidden');
      const pts = []; let origin = null, acc = null;
      panel.innerHTML = `
        <h2>Fais le tour de la zone</h2>
        <p class="ascan-sub">Marche lentement le long du bord de la zone de jeu, puis reviens au départ. Un point est ajouté tous les 3 m.</p>
        <canvas class="ascan-plan" width="320" height="200"></canvas>
        <p class="ascan-live">Recherche du GPS…</p>
        <button class="btn primary" data-a="done" disabled>Terminer le tour</button>
        <button class="link" data-a="back">‹ Retour</button>`;
      const cv = panel.querySelector('.ascan-plan'), live = panel.querySelector('.ascan-live'), done = panel.querySelector('[data-a="done"]');
      const redraw = () => {
        const poly = pts.map((p) => [p.x, p.y]);
        drawPlan(cv, null, { poly, marks: pts.slice(-1) });
        const area = pts.length >= 3 ? polyArea(poly) : 0;
        live.textContent = `${pts.length} points · ${Math.round(area)} m²${acc ? ` · précision ${Math.round(acc)} m` : ''}`;
        done.disabled = pts.length < 4 || area < 30;
      };
      if (navigator.geolocation) {
        gpsWatch = navigator.geolocation.watchPosition((p) => {
          acc = p.coords.accuracy;
          if (acc > 25) { live.textContent = `GPS trop imprécis (${Math.round(acc)} m), patiente…`; return; }
          const g = { lat: p.coords.latitude, lon: p.coords.longitude };
          origin ||= g;
          const q = toLocal(origin, g);
          if (!pts.length || Math.hypot(q.x - pts.at(-1).x, q.y - pts.at(-1).y) >= 3) pts.push(q);
          redraw();
        }, () => { live.textContent = 'GPS indisponible : choisis « Zone ronde ».'; }, { enableHighAccuracy: true, maximumAge: 0 });
      }
      panel.querySelector('[data-a="back"]').onclick = () => { if (gpsWatch !== null) navigator.geolocation.clearWatch(gpsWatch); gpsWatch = null; chooseMethod(); };
      done.onclick = () => {
        if (gpsWatch !== null) navigator.geolocation.clearWatch(gpsWatch); gpsWatch = null;
        try {
          const last = pts.at(-1) || { x: 0, y: 0 };
          showResult(buildArena({ kind: 'outdoor', poly: pts.map((p) => [p.x, p.y]), spot: last, anchor: origin, quality: Math.min(85, 40 + pts.length * 4), source: 'gps' }));
        } catch (e) { ui.flash(e.message); }
      };
    }

    // ----- Zone ronde -----
    function circleMethod() {
      camera(false); $('.ascan-reticle').classList.add('hidden');
      panel.innerHTML = `
        <h2>Zone ronde autour de toi</h2>
        <p class="ascan-sub">Le centre est l'endroit où tu te tiens maintenant.</p>
        <label class="ascan-range">Rayon <input type="range" min="10" max="60" step="5" value="25"> <b>25 m</b></label>
        <canvas class="ascan-plan" width="320" height="200"></canvas>
        <button class="btn primary" data-a="ok">Créer la carte</button>
        <button class="link" data-a="back">‹ Retour</button>`;
      const rg = panel.querySelector('input[type=range]'), cv = panel.querySelector('.ascan-plan');
      const redraw = () => { panel.querySelector('.ascan-range b').textContent = `${rg.value} m`; drawPlan(cv, null, { poly: circlePoly(+rg.value) }); };
      rg.oninput = redraw; redraw();
      panel.querySelector('[data-a="back"]').onclick = chooseMethod;
      panel.querySelector('[data-a="ok"]').onclick = () => {
        try { showResult(buildArena({ kind: 'outdoor', poly: circlePoly(+rg.value), spot: { x: 0, y: 0 }, anchor: gps ? { lat: gps.lat, lon: gps.lon } : null, quality: gps ? 55 : 35, source: 'cercle' })); } catch (e) { ui.flash(e.message); }
      };
    }

    // ----- Étape 3 : carte -----
    // reused : null (carte neuve) ou { id, name } (carte de la bibliothèque ou importée).
    function showResult(a, reused = null) {
      step(3); camera(false); $('.ascan-reticle').classList.add('hidden');
      const tips = qualityTips(a);
      const q = a.quality, ql = q >= 70 ? 'good' : q >= 45 ? 'mid' : 'low';
      // Démonstration : chemin d'un zombie depuis le point le plus éloigné jusqu'à toi.
      let far = null, fd = -1;
      for (const [x, y] of a.poly) { const d = Math.hypot(x - (a.spot?.x || 0), y - (a.spot?.y || 0)); if (d > fd) { fd = d; far = { x, y }; } }
      const demo = far ? findPath(a, far, a.spot || { x: 0, y: 0 }) : [];
      panel.innerHTML = `
        <h2>${reused ? 'Carte enregistrée' : 'Ta carte'}</h2>
        <label class="ascan-name">Nom <input type="text" maxlength="40" value="${esc(reused?.name || defaultMapName(a))}"></label>
        <canvas class="ascan-plan big" width="340" height="230"></canvas>
        <div class="ascan-quality ${ql}"><span>Qualité</span><div class="ascan-bar"><i style="width:${q}%"></i></div><b>${q} %</b></div>
        <p class="ascan-sub">${arenaLabel(a)}</p>
        <ul class="ascan-tips">${tips.map((t) => `<li>${t}</li>`).join('')}</ul>
        <p class="ascan-legend"><i class="g"></i>zone libre <i class="r"></i>mur, grand obstacle <i class="o"></i>obstacle bas <i class="b"></i>toi</p>
        <div class="row"><button class="btn primary" data-a="use">Utiliser cette carte</button><button class="btn" data-a="again">Recommencer</button></div>
        <button class="link" data-a="splat">Voir le lieu en 3D (démo)</button>`;
      drawPlan(panel.querySelector('canvas'), a, { path: far ? [far, ...demo] : [] });
      panel.querySelector('[data-a="use"]').onclick = () => {
        saveArena(a);
        saveMap(a, panel.querySelector('.ascan-name input').value, reused?.id || null); // gardée comme base de jeu
        finish({ arena: a });
      };
      panel.querySelector('[data-a="splat"]').onclick = () => import('./splatdemo.js').then((m) => m.openSplatDemo(a));
      panel.querySelector('[data-a="again"]').onclick = () => (reused ? chooseKind() : chooseMethod());
    }

    chooseKind();
  });
}
