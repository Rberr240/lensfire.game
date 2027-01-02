// Décor de l'Atlas enneigé, au petit matin : chalets de pierre, cèdres, hôtel, lac gelé, télésiège.
// Même principe que les autres cartes (js/decor.js) ; soleil bas et ombres bleues sur la neige.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';
import { ATLAS as M, mapArena } from './maps.js';
import { propMaker } from './props.js';
import { createDecor, seeded, noise, canvasTex } from './decor.js';

const LAMP_H = 2.6, D = [0.78, -0.5, 0.4], DL = Math.hypot(...D), DIR = D.map((v) => v / DL); // vers le soleil : est, un peu sud, 23° de haut
const decor = createDecor(M, { LAMP_H, LAMP: [1.5, 0.82, 0.34], AMBIENT: [0.36, 0.43, 0.58], REACH: 7, SUN: { dir: DIR, color: [1.5, 1.08, 0.78] } });
const { torch, litMaterial, lampScenes, wallGeo, floorGeo, bake, planar, boxAt, tinted, lightAt, binner, culler } = decor;
const url = (f) => new URL(`../assets/maps/medina/${f}.jpg`, import.meta.url).href;
const SNOW = [0.97, 0.98, 1], STEEL = [0.34, 0.37, 0.4], DARK = [0.07, 0.07, 0.08], LOG = [0.85, 0.66, 0.5];

// ---------- Textures dessinées ----------
// Neige : douces vagues, grains et cristaux.
const snowTex = () => canvasTex(512, 512, (x, W, H) => {
  const r = seeded(41), w = Math.PI * 2 / W; x.fillStyle = '#e4e9f0'; x.fillRect(0, 0, W, H);
  const im = x.getImageData(0, 0, W, H), d = im.data;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, v = (Math.sin((i * 2 + j * 3) * w + Math.sin(j * w * 2) * 2) + Math.sin((i * 5 - j * 4) * w + Math.sin(i * w * 3)) * 0.6) * 4 + (r() - 0.5) * 13; d[k] += v; d[k + 1] += v; d[k + 2] += v * 0.8; }
  x.putImageData(im, 0, 0);
  for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; x.fillRect(r() * W, r() * H, 1.5, 1.5); }
  for (let i = 0; i < 70; i++) { const a = r() * W, b = r() * H; x.fillStyle = 'rgba(120,140,170,.22)'; x.beginPath(); x.ellipse(a, b, 3 + r() * 6, 2 + r() * 3, r() * 3, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.ellipse(a - 1, b - 2, 3 + r() * 5, 1.5, 0, 0, 7); x.fill(); }
});
// Mur de pierres sèches, neige dans les joints.
const stoneTex = () => canvasTex(512, 512, (x, W) => {
  const r = seeded(8); x.fillStyle = '#4b4a4b'; x.fillRect(0, 0, W, W);
  for (let j = 0; j < 9; j++) {
    const h = W / 9; let a = -(r() * 50);
    while (a < W) {
      const w = 42 + r() * 62, l = 0.72 + r() * 0.5, warm = r() * 18, e = Math.min(a + w, a < 0 ? W : a + w);
      for (const o of [0, W]) { x.fillStyle = `rgb(${(128 + warm) * l},${122 * l},${(116 - warm * 0.5) * l})`; x.beginPath(); x.roundRect(a + o + 2, j * h + 2, e - a - 4, h - 5, 9); x.fill(); x.fillStyle = 'rgba(255,255,255,.13)'; x.fillRect(a + o + 8, j * h + 4, e - a - 18, 4); x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(a + o + 7, j * h + h - 10, e - a - 15, 5); }
      a += w;
    }
  }
  for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '20,20,24' : '230,232,238'},${r() * 0.2})`; x.fillRect(r() * W, r() * W, 1 + r() * 3, 1 + r() * 2); }
});
// Planche 4 × 2 : porte, fenêtre éclairée, fenêtre sombre, enseigne (2 cases) · panneau, vitre de bus, carrelage de gare.
const S = { door: 0, lit: 1, win: 2, board: 3, sign: 4, glass: 6, gate: 7 };
const sheetTex = () => canvasTex(1024, 512, (x) => {
  const r = seeded(5), cell = (i, f) => { x.save(); x.translate((i % 4) * 256, Math.floor(i / 4) * 256); x.beginPath(); x.rect(0, 0, 256, 256); x.clip(); f(); x.restore(); };
  const planks = (c, n = 8, w = 256) => { for (let i = 0; i < n; i++) { const l = 0.8 + r() * 0.35; x.fillStyle = `rgb(${c.map((v) => Math.round(v * l))})`; x.fillRect(i * w / n, 0, w / n - 2, 256); for (let q = 0; q < 6; q++) { x.fillStyle = 'rgba(20,12,8,.28)'; x.fillRect(i * w / n + 3 + r() * (w / n - 8), r() * 200, 1.5, 30 + r() * 50); } } };
  const window_ = (glass) => { x.fillStyle = '#4a3222'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#7a563a'; x.fillRect(8, 8, 240, 240); glass(); x.fillStyle = '#5b3d28'; x.fillRect(122, 24, 12, 208); x.fillRect(24, 120, 208, 12); x.fillStyle = '#eef3fa'; x.beginPath(); x.moveTo(16, 240); x.quadraticCurveTo(70, 212, 128, 224); x.quadraticCurveTo(190, 208, 242, 238); x.lineTo(242, 248); x.lineTo(16, 248); x.fill(); for (const [a, b] of [[24, 112], [134, 112], [24, 222], [134, 222]]) { x.beginPath(); x.moveTo(a, b + 8); x.quadraticCurveTo(a + 30, b - 8, a + 98, b + 4); x.lineTo(a + 98, b + 9); x.lineTo(a, b + 9); x.fill(); } };
  cell(0, () => { planks([104, 62, 38]); for (const b of [34, 196]) { x.fillStyle = '#2b2523'; x.fillRect(0, b, 200, 18); } x.strokeStyle = '#17120f'; x.lineWidth = 7; x.beginPath(); x.arc(206, 132, 12, 0, 7); x.stroke(); });
  cell(1, () => window_(() => { const g = x.createRadialGradient(128, 150, 10, 128, 128, 150); g.addColorStop(0, '#ffe6a0'); g.addColorStop(0.6, '#f5a748'); g.addColorStop(1, '#a8561f'); x.fillStyle = g; x.fillRect(24, 24, 208, 208); x.fillStyle = 'rgba(90,36,14,.55)'; x.beginPath(); x.moveTo(24, 24); x.quadraticCurveTo(90, 90, 24, 210); x.fill(); x.beginPath(); x.moveTo(232, 24); x.quadraticCurveTo(166, 90, 232, 210); x.fill(); }));
  cell(2, () => window_(() => { const g = x.createLinearGradient(0, 24, 200, 232); g.addColorStop(0, '#5f7690'); g.addColorStop(0.5, '#1c2833'); g.addColorStop(1, '#0f161d'); x.fillStyle = g; x.fillRect(24, 24, 208, 208); x.strokeStyle = 'rgba(200,215,235,.5)'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(170, 70); x.lineTo(170 + Math.cos(i * 0.7) * (26 + r() * 26), 70 + Math.sin(i * 0.7) * (26 + r() * 26)); x.stroke(); } }));
  cell(3, () => { planks([92, 62, 42], 6); x.fillStyle = '#eef2f7'; x.font = '700 42px Georgia, serif'; x.textAlign = 'center'; x.fillText('Lac', 104, 84); x.fillText('Hôtel', 104, 148); x.fillText('Cédraie', 110, 212); x.font = '700 48px sans-serif'; x.fillText('←', 218, 86); x.fillText('↑', 218, 150); x.fillText('→', 218, 214); });
  x.save(); x.translate(0, 256); planks([66, 40, 26], 12, 512); x.strokeStyle = '#d9b26a'; x.lineWidth = 7; x.strokeRect(14, 62, 484, 132); x.fillStyle = '#f2d79a'; x.textAlign = 'center'; x.font = '700 58px Georgia, serif'; x.fillText('HÔTEL DES CÈDRES', 256, 136, 460); x.font = '400 30px Georgia, serif'; x.fillText('Moyen Atlas · 1 680 m', 256, 176); x.restore();
  cell(6, () => { const g = x.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#8fa6bd'); g.addColorStop(0.45, '#27333d'); g.addColorStop(1, '#141b21'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.fillStyle = 'rgba(235,242,250,.75)'; for (let i = 0; i < 60; i++) { x.beginPath(); x.arc(r() * 256, 256 - r() * r() * 80, 4 + r() * 12, 0, 7); x.fill(); } });
  cell(7, () => { x.fillStyle = '#9c3a2a'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(0,0,0,${i % 2 ? 0.16 : 0.03})`; x.fillRect(0, i * 16, 256, 16); } x.fillStyle = '#eef2f7'; x.font = '700 40px sans-serif'; x.textAlign = 'center'; x.fillText('TÉLÉSIÈGE', 128, 140, 236); });
});
// Traces : sang, pas, pneus.
const markTex = () => canvasTex(768, 256, (x) => {
  const r = seeded(6);
  for (let i = 0; i < 60; i++) { const a = r() * 7, d = r() * r() * 108; x.fillStyle = `rgba(${110 + r() * 50},8,10,.6)`; x.beginPath(); x.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 4 + r() * 22, 4 + r() * 14, r() * 7, 0, 7); x.fill(); }
  for (let i = 0; i < 9; i++) for (const s of [0, 1]) { const a = 352 + s * 44 + r() * 6, b = 18 + i * 28 + s * 13; x.fillStyle = 'rgba(86,108,146,.6)'; x.beginPath(); x.ellipse(a, b, 9, 14, 0.1, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(a + 8, b - 5, 3, 9, 0.1, 0, 7); x.fill(); }
  for (const a of [566, 682]) { x.fillStyle = 'rgba(92,110,142,.5)'; x.fillRect(a, 0, 24, 256); for (let b = 0; b < 256; b += 11) { x.fillStyle = 'rgba(60,74,102,.45)'; x.fillRect(a + 3, b, 18, 5); } x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(a - 4, 0, 4, 256); }
});
// Branche de cèdre : aiguilles sombres, neige posée dessus.
const branchTex = () => canvasTex(256, 512, (x) => {
  const r = seeded(15);
  for (let i = 0; i < 900; i++) { const t = r(), b = t * 500, l = 112 * Math.sin(Math.min(1, t * 3 + 0.15) * 1.571) * (1 - t * 0.72), a = 128 + (r() * 2 - 1) * l, c = 0.6 + r() * 0.6; x.strokeStyle = `rgb(${46 * c},${78 * c},${62 * c})`; x.lineWidth = 5; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (a > 128 ? 1 : -1) * (6 + r() * 12), b + 10 + r() * 16); x.stroke(); }
  for (let i = 0; i < 210; i++) { const t = r(), l = 96 * (1 - t * 0.72) * Math.min(1, t * 4 + 0.2); x.fillStyle = `rgba(${228 + r() * 20},${236 + r() * 14},250,${0.75 + r() * 0.25})`; x.beginPath(); x.ellipse(128 + (r() * 2 - 1) * l, t * 480 + 8, 6 + r() * 12, 4 + r() * 7, r(), 0, 7); x.fill(); }
  x.strokeStyle = '#4d3a2c'; x.lineWidth = 7; x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 470); x.stroke();
});
// Forêt au loin : sapins enneigés en silhouettes.
const forestTex = (seed, c, haze) => canvasTex(2048, 256, (x, W, H) => {
  const r = seeded(seed), list = Array.from({ length: 150 }, () => [r() * W, 90 + r() * 140, r()]).sort((a, b) => b[1] - a[1]);
  x.fillStyle = `rgb(${haze})`; x.fillRect(0, H - 50, W, 50);
  for (const [a, h, k] of list) for (const o of [-W, 0, W]) for (let q = 0; q < 6; q++) {
    const y = H - h + q * h / 6.4, w = (7 + q * h / 17) * (0.9 + k * 0.3), e = h / 4; if (a + o < -60 || a + o > W + 60) continue;
    x.fillStyle = `rgb(${c.map((v) => Math.round(v * (0.8 + k * 0.35)))})`; x.beginPath(); x.moveTo(a + o, y - 6); x.lineTo(a + o + w, y + e); x.lineTo(a + o - w, y + e); x.fill();
    x.fillStyle = 'rgba(232,238,248,.82)'; x.beginPath(); x.moveTo(a + o, y - 7); x.lineTo(a + o + w * 0.9, y + e * 0.86); x.quadraticCurveTo(a + o + w * 0.3, y + e * 0.55, a + o, y + e * 0.62); x.quadraticCurveTo(a + o - w * 0.2, y + e * 0.5, a + o - w * 0.5, y + e * 0.5); x.fill();
  }
});
const SUN_U = Math.atan2(-DIR[1], DIR[0]) / (Math.PI * 2) + 0.5, SUN_V = 0.5 - Math.asin(DIR[2]) / Math.PI;
// Ciel du matin : bleu froid, halo rosé du côté du soleil, sommets enneigés tout autour.
function skyTexture() {
  const r = seeded(23), t = canvasTex(2048, 1024, (x, W, H) => {
    const sx = SUN_U * W, sy = SUN_V * H, g = x.createLinearGradient(0, 0, 0, H * 0.5);
    g.addColorStop(0, '#4d79b4'); g.addColorStop(0.5, '#8fb0d6'); g.addColorStop(0.82, '#cbd6e6'); g.addColorStop(1, '#ecdcd6'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (const o of [-W, 0, W]) { const h = x.createRadialGradient(sx + o, sy, 6, sx + o, sy, 620); h.addColorStop(0, 'rgba(255,248,226,1)'); h.addColorStop(0.06, 'rgba(255,232,196,.8)'); h.addColorStop(0.35, 'rgba(255,206,176,.34)'); h.addColorStop(1, 'rgba(255,200,180,0)'); x.fillStyle = h; x.fillRect(0, 0, W, H * 0.52); }
    for (let i = 0; i < 40; i++) { const a = r() * W, b = 120 + r() * 250, w = 120 + r() * 300; for (let q = 0; q < 14; q++) { x.fillStyle = q % 3 ? 'rgba(255,250,248,.07)' : 'rgba(146,164,196,.06)'; x.beginPath(); x.ellipse(a + (r() - 0.5) * w, b + (r() - 0.5) * 26, w * (0.16 + r() * 0.24), 5 + r() * 15, 0, 0, 7); x.fill(); } }
    x.fillStyle = '#fffdf2'; x.beginPath(); x.arc(sx, sy, 15, 0, 7); x.fill();
    // Montagnes : chaque sommet a un versant éclairé et un versant bleu, séparés par une arête brisée.
    const jag = (x0, y0, x1, y1, n, amp) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, e = Math.sin(t * Math.PI) * amp; return [x0 + (x1 - x0) * t + (r() - 0.5) * e, y0 + (y1 - y0) * t + (r() - 0.5) * e * 0.5]; });
    const poly = (pts, c) => { x.fillStyle = c; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.fill(); };
    const range = (n, h0, h1, lit, shade, rock) => {
      const list = Array.from({ length: n }, (_, i) => [(i + r() * 0.7) * W / n, h0 + r() * r() * (h1 - h0)]).sort((a, b) => b[1] - a[1]);
      for (const [px, h] of list) {
        const w = h * (1.25 + r() * 0.5), B = H * 0.5 + 4, T = B - h, L = jag(px, T, px - w, B, 9, h * 0.16), R = jag(px, T, px + w * (0.8 + r() * 0.4), B, 9, h * 0.16), mid = jag(px, T, px + (r() - 0.5) * w * 0.5, B, 8, h * 0.34);
        let d = (px / W - SUN_U) * W; d = ((d % W) + W * 1.5) % W - W / 2; const left = d > 0; // soleil à gauche du sommet
        const ribs = Array.from({ length: 14 }, () => { const side = r() < 0.5 ? -1 : 1, t = 0.12 + r() * 0.5, sx = px + side * w * t * (0.3 + r() * 0.5); return jag(sx, T + h * (t + 0.05), sx + side * w * 0.16, T + h * (t + 0.14 + r() * 0.12), 4, h * 0.1); });
        for (const o of [-W, 0, W]) {
          if (px + o < -w * 1.3 || px + o > W + w * 1.3) continue; const m = (l) => l.map(([a, b]) => [a + o, b]);
          poly([...m(L), ...m(mid).reverse()], left ? lit : shade); poly([...m(mid), ...m(R).reverse()], left ? shade : lit);
          x.lineJoin = 'round'; for (const q of ribs) { x.strokeStyle = rock; x.lineWidth = h * 0.011; x.beginPath(); m(q).forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); }
        }
      }
    };
    range(11, 84, 150, '#e9dfe4', '#a3b8d6', 'rgba(108,126,160,.4)'); range(19, 40, 84, '#f4ecec', '#8fa8cb', 'rgba(78,96,130,.45)');
    const hz = x.createLinearGradient(0, H * 0.42, 0, H * 0.5); hz.addColorStop(0, 'rgba(214,224,238,0)'); hz.addColorStop(1, 'rgba(214,224,238,.9)'); x.fillStyle = hz; x.fillRect(0, H * 0.42, W, H * 0.08 + 1);
    x.fillStyle = '#d6e0ee'; x.fillRect(0, H * 0.5, W, H);
  });
  t.mapping = THREE.EquirectangularReflectionMapping; return t;
}

let cache = null;
export function build() { cache ||= make(); return cache; }

async function make() {
  const rep = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const wood = rep(await new THREE.TextureLoader().loadAsync(url('wood'))); wood.colorSpace = THREE.SRGBColorSpace; wood.anisotropy = 4;
  const arena = mapArena('atlas'), rnd = seeded(37), group = new THREE.Group(); arena.near = lampScenes(arena);
  const { add, flush } = binner(8, 8), X = M.w / 2, Y = M.d / 2;
  const put = (k, g, tint) => add(k, bake(arena, g, tint));
  const box = (k, x, y, h0, w, h, d, tint, r = 0) => { const g = boxAt(x, y, h0, w, h, d, r); put(k, k.startsWith('plain') ? g : planar(g), tint); };
  const bar = (k, a, b, t, tint) => { const A = new THREE.Vector3(a[0], a[1], -a[2]), B = new THREE.Vector3(b[0], b[1], -b[2]), g = new THREE.CylinderGeometry(t, t, A.distanceTo(B), 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); g.translate(...A.add(B).multiplyScalar(0.5).toArray()); put(k, g, tint); };
  // Case de la planche posée sur un mur ; `glow` : fenêtre allumée, sans éclairage.
  const card = (n, w, h, x, y, h0, r, { k = n === S.lit ? 'glow' : 'sheet', span = 1, tint = [1, 1, 1] } = {}) => {
    const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / 0.9), Math.ceil(h / 0.9)), u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, ((n % 4) + 0.006 + 0.988 * span * u.getX(i)) / 4, (n < 4 ? 0.5 : 0) + 0.5 * (0.006 + 0.988 * u.getY(i)));
    g.rotateY(r); g.translate(x, h0, -y); put(k, g, tint);
  };
  // Coussin de neige : dôme aplati aux bords irréguliers.
  const pad = (x, y, h, w, d, t, r = 0, k = 'snow') => { const g = new THREE.SphereGeometry(0.5, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + 0.16 * (noise(p.getX(i) * 4 + x, p.getZ(i) * 4 + y) - 0.5), a = p.getX(i) * 2, b = p.getZ(i) * 2, q = Math.max(0.001, Math.hypot(a, b)), sq = Math.min(1.25, q / Math.max(Math.abs(a), Math.abs(b), 0.001)); p.setXYZ(i, p.getX(i) * f * sq * w, p.getY(i) * 2 * t, p.getZ(i) * f * sq * d); } g.computeVertexNormals(); g.rotateY(r); g.translate(x, h - 0.01, -y); put(k, g, SNOW); };
  const sides = (x0, y0, x1, y1) => [[x0, y0, x1, y0, 0, -1], [x1, y0, x1, y1, 1, 0], [x1, y1, x0, y1, 0, 1], [x0, y1, x0, y0, -1, 0]];

  // ---------- Toit à deux pans, épaisse couche de neige, glaçons ----------
  function roof(x0, y0, x1, y1, H, slope = 0.95) {
    const ew = x1 - x0 >= y1 - y0, long = ew ? x1 - x0 : y1 - y0, short = ew ? y1 - y0 : x1 - x0, rise = short / 2 * slope, ov = 0.55, th = Math.atan(slope), half = short / 2 + ov, L = long + ov * 2, SL = half / Math.cos(th), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const seat = (g) => { if (!ew) g.rotateY(Math.PI / 2); g.translate(cx, H, -cy); return g; };
    for (const s of [-1, 1]) {
      const mid = rise / 2 - ov * slope / 2;
      const w = new THREE.BoxGeometry(L, 0.14, SL); w.rotateX(s * th); w.translate(0, mid + 0.06, s * half / 2); put('woodT', planar(seat(w)), [0.72, 0.56, 0.44]);
      const g = new THREE.BoxGeometry(L - 0.1, 0.36, SL + 0.1, Math.ceil(L / 0.9), 1, 5), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { const e = Math.min(1, (L / 2 - Math.abs(p.getX(i))) * 1.4, (SL / 2 - s * p.getZ(i)) * 1.4 + 0.25); p.setY(i, 0.02 + 0.3 * Math.sqrt(Math.max(0.04, e)) * (0.75 + 0.5 * noise(p.getX(i) * 0.9 + x0, p.getZ(i) + y0))); }
      g.computeVertexNormals(); g.rotateX(s * th); g.translate(0, mid + 0.06 + 0.24 / Math.cos(th), s * half / 2); put('snowT', planar(seat(g), 3), SNOW);
      for (let a = -L / 2 + 0.3; a < L / 2 - 0.2; a += 0.28 + rnd() * 0.75) { const l = 0.14 + rnd() * rnd() * 0.6, c = new THREE.ConeGeometry(0.032, l, 5); c.rotateX(Math.PI); c.translate(a, -ov * slope - l / 2 - 0.02, s * (half - 0.03)); put('plain', seat(c), [0.8, 0.95, 1.15]); }
    }
    // Pignons en planches et poutre de rive.
    for (const s of [-1, 1]) {
      const t = new THREE.Shape(); t.moveTo(-short / 2, 0); t.lineTo(short / 2, 0); t.lineTo(0, rise); t.closePath();
      const g = new THREE.ShapeGeometry(t), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getY(i) / 2.2, p.getX(i) / 2.2);
      g.rotateY(s * Math.PI / 2); g.translate(s * (long / 2 - 0.02), 0, 0); put('woodT', seat(g), [0.95, 0.74, 0.56]);
      for (const q of [-1, 1]) { const b = new THREE.BoxGeometry(0.12, 0.26, SL); b.rotateX(q * th); b.translate(s * (L / 2 - 0.04), rise / 2 - ov * slope / 2, q * half / 2); put('woodT', planar(seat(b)), [0.5, 0.37, 0.28]); }
      if (short > 4.5) { const r = ew ? s * Math.PI / 2 : s > 0 ? Math.PI : 0, gx = ew ? cx + s * (long / 2 + 0.01) : cx, gy = ew ? cy : cy - s * (long / 2 + 0.01); card(rnd() < 0.6 ? S.lit : S.win, 0.95, 0.95, gx, gy, H + rise * 0.36, ew ? r : (s > 0 ? 0 : Math.PI)); }
    }
    return { ew, rise, cx, cy, long };
  }

  // ---------- Bâtiments ----------
  M.blocks.forEach(([x0, y0, x1, y1, kind, H], n) => {
    const R = roof(x0, y0, x1, y1, H, kind === 'h' ? 0.8 : kind === 'g' ? 0.55 : 0.95), foot = kind === 'h' ? 3.1 : kind === 'g' ? 1.1 : n % 3 === 1 ? 1.2 : H;
    for (const [a, b, c, d, nx, ny] of sides(x0, y0, x1, y1)) {
      const L = Math.hypot(c - a, d - b), ux = (c - a) / L, uy = (d - b) / L, r = Math.atan2(nx, -ny), at = (s, p) => [a + ux * s + nx * p, b + uy * s + ny * p], tint = [[1, 0.97, 0.94], [0.94, 0.96, 1], [1.06, 1, 0.92]][n % 3];
      add('stone', wallGeo(arena, a, b, c, d, 0, foot, nx, ny, tint, 2.1));
      if (H > foot) { const g = wallGeo(arena, a, b, c, d, foot, H, nx, ny, [0.98, 0.76, 0.58], 2.2); add(H > 5 ? 'woodT' : 'wood', g); const [x, y] = at(L / 2, 0.06); box('wood', x, y, foot - 0.1, nx ? 0.2 : L + 0.3, 0.2, nx ? L + 0.3 : 0.2, [0.6, 0.45, 0.34]); }
      const front = kind === 's' ? L > 6 && (ny === -1 || nx === 1) : kind === 'h' ? ny === -1 : ny === -1;
      const ds = kind === 'h' ? L / 2 : L * (0.3 + rnd() * 0.4);
      if (front) {
        const w = kind === 'h' ? 2.6 : kind === 'g' ? 3.2 : 1.25, [x, y] = at(ds, 0.03); card(kind === 'g' ? S.gate : S.door, w, 2.25, x, y, 1.125, r);
        const [e, f] = at(ds, 0.1); box('wood', e, f, 2.25, nx ? 0.24 : w + 0.5, 0.2, nx ? w + 0.5 : 0.24, [0.6, 0.45, 0.34]); const [p, q] = at(ds, 0.5); box('stone', p, q, 0, nx ? 0.9 : w + 0.7, 0.12, nx ? w + 0.7 : 0.9, [1, 1, 1]);
      }
      for (const h of kind === 'h' ? [1.75, 4.5] : [1.75]) for (let s = 1.5; s < L - 1; s += kind === 'h' ? 2.15 : 2.5) {
        if (h < 3 && front && Math.abs(s - ds) < (kind === 'h' ? 2.1 : 1.6)) continue; if (kind === 'g' && ny === -1) continue;
        const [x, y] = at(s, 0.03); card(rnd() < (kind === 'h' ? 0.45 : 0.4) ? S.lit : S.win, 1.05, 1.05, x, y, h, r); const [e, f] = at(s, 0.13); box('wood', e, f, h - 0.66, nx ? 0.26 : 1.3, 0.09, nx ? 1.3 : 0.26, [0.62, 0.47, 0.35]); pad(e, f, h - 0.57, nx ? 0.26 : 1.25, nx ? 1.25 : 0.26, 0.09);
      }
      // Hôtel : balcon en bois sur la façade sud, enseigne.
      if (kind === 'h' && ny === -1) { const [x, y] = at(L / 2, 0.55); box('wood', x, y, 3.05, L - 1, 0.14, 1.1, [0.7, 0.54, 0.4]); for (const h of [3.55, 4.05]) box('wood', x, y - 0.5, h, L - 1, 0.08, 0.08, [0.75, 0.58, 0.43]); for (let s = 0.6; s < L - 0.4; s += 0.5) box('wood', a + s, y - 0.5, 3.18, 0.06, 0.88, 0.06, [0.72, 0.55, 0.41]); pad(x, y - 0.5, 4.13, L - 1.1, 0.14, 0.09); card(S.sign, 6.4, 1.9, x, b - 0.07, 6.1, r, { span: 2, k: 'sheetT' }); }
      // Congères au pied des murs.
      for (let s = 0.4; s < L; s += 1.1 + rnd() * 1.5) { if (front && Math.abs(s - ds) < 1.6) continue; const [x, y] = at(s, 0.12); pad(x, y, 0, nx ? 0.7 : 1.5 + rnd(), nx ? 1.5 + rnd() : 0.7, 0.16 + rnd() * 0.34); }
    }
    if (kind !== 'g') { const o = R.long * 0.22, x = R.cx + (R.ew ? o : 0), y = R.cy + (R.ew ? 0.9 : o); box('stoneT', x, y, H, 0.85, R.rise + 0.9, 0.85, [1, 0.96, 0.92]); box('stoneT', x, y, H + R.rise + 0.9, 1.05, 0.14, 1.05, [0.8, 0.8, 0.8]); pad(x, y, H + R.rise + 1.04, 1, 1, 0.22, 0, 'snowT'); }
  });

  // ---------- Muret d'enceinte et forêt ----------
  for (const [a, b, c, d, nx, ny] of [[-X, -Y, X, -Y, 0, 1], [X, -Y, X, Y, -1, 0], [X, Y, -X, Y, 0, -1], [-X, Y, -X, -Y, 1, 0]]) {
    const L = Math.hypot(c - a, d - b), n = 6, ux = (c - a) / L, uy = (d - b) / L;
    for (let i = 0; i < n; i++) { const s = L * i / n, e = L * (i + 1) / n; add('stone', wallGeo(arena, a + ux * s, b + uy * s, a + ux * e, b + uy * e, 0, M.wall, nx, ny, [0.96, 0.97, 1], 2.1)); }
    for (let s = 1; s < L; s += 1.9) { const x = a + ux * s, y = b + uy * s; pad(x - nx * 0.1, y - ny * 0.1, M.wall - 0.03, nx ? 0.8 : 2.3, nx ? 2.3 : 0.8, 0.26 + rnd() * 0.12, 0, 'snowT'); if (rnd() < 0.75) pad(x + nx * 0.15, y + ny * 0.15, 0, nx ? 1 : 2.4, nx ? 2.4 : 1, 0.25 + rnd() * 0.5); }
  }
  for (const [rad, h, y0, seed, c, haze, n] of [[62, 17, 1, 4, [112, 134, 164], [196, 208, 226], 3], [46, 10.5, -0.6, 9, [58, 84, 96], [222, 230, 242], 3]]) {
    const t = forestTex(seed, c, haze); t.wrapS = THREE.RepeatWrapping; t.repeat.x = n;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 60, 1, true).translate(0, y0 + h / 2, 0), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, alphaTest: 0.5, fog: false })); m.userData.tall = true; m.renderOrder = rad > 50 ? -3 : -2; group.add(m);
  }

  // ---------- Objets ----------
  const common = propMaker({ arena, add, rnd, decor });
  const leafAt = (g, x, y, h, k) => { const l = lightAt(arena, x, y, h, 0, 0, 1); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, q) => Math.min(1.5, l[q % 3] * k)), 3)); g.deleteAttribute('normal'); add('branch', tinted(g, [0.6, 0.62, 0.62])); };
  const wheel = (x, y, h, R, w, ew) => { const g = new THREE.CylinderGeometry(R, R, w, 16); if (ew) g.rotateX(Math.PI / 2); else g.rotateZ(Math.PI / 2); g.translate(x, h, -y); put('plain', g, DARK); };
  const CAP = { crate: 0.16, barrel: 0.14, low: 0.2, logs: 0.2, bench: 0.1 };
  M.props.forEach((p, i) => {
    const { x, y, k, w, d, h } = p, ew = w >= d;
    if (k === 'cedar') {
      // Cèdre : tronc droit, étages de branches presque horizontales, de plus en plus courtes.
      const H = 7.4 + rnd() * 2.6, T = 9;
      const t = new THREE.CylinderGeometry(0.07, 0.3, H, 9, 4); t.translate(x, H / 2, -y); put('woodB', planar(t, 1.4), [0.6, 0.5, 0.44]);
      pad(x, y, 0, 1.5, 1.5, 0.22);
      for (let q = 0; q < T; q++) {
        const f = q / (T - 1), L = (2.5 * (1 - f) + 0.55) * (0.85 + rnd() * 0.3), hh = 2.3 + (H - 2.5) * f, n = f > 0.8 ? 5 : 7, o = rnd() * 6.3;
        for (let m = 0; m < n; m++) { const g = new THREE.PlaneGeometry(1, 1, 2, 4), u = g.attributes.uv, v = g.attributes.position, W = L * 0.62; for (let z = 0; z < u.count; z++) { const a = u.getY(z), e = u.getX(z) - 0.5; v.setXYZ(z, e * W, 0.34 * L * a * (0.35 - a * 0.75) - Math.abs(e) * 0.24, a * L); u.setY(z, 1 - a); } g.rotateY(o + m / n * 6.283 + rnd() * 0.3); g.translate(x, hh + rnd() * 0.14, -y); leafAt(g, x + Math.cos(m) * 1.2, y + Math.sin(m) * 1.2, hh + 0.4, 0.72 + 0.3 * f + rnd() * 0.16); }
      }
    } else if (k === 'rock') {
      const g = new THREE.IcosahedronGeometry(1, 3), v = g.attributes.position; for (let q = 0; q < v.count; q++) { const a = v.getX(q), b = v.getY(q), c = v.getZ(q), f = 0.78 + 0.36 * noise(a * 1.7 + x, b * 1.7 + c * 1.3 + y); v.setXYZ(q, a * f * w * 0.56, Math.max(-0.05, b * f * h * 0.95), c * f * d * 0.56); } g.computeVertexNormals(); g.rotateY(0); g.translate(x, 0, -y);
      const c = bake(arena, planar(g, 1.8), [0.86, 0.88, 0.94]); add('stone', c); pad(x, y, h * 0.66, w * 0.8, d * 0.8, h * 0.28); pad(x, y, 0, w * 1.15, d * 1.25, 0.24);
    } else if (k === 'logs') { const L = ew ? w : d; for (const [q, hh] of [[-0.32, 0.17], [0, 0.17], [0.32, 0.17], [-0.16, 0.45], [0.16, 0.45], [0, 0.72]]) { const g = new THREE.CylinderGeometry(0.16, 0.16, L * (0.94 + rnd() * 0.06), 9); g.rotateZ(Math.PI / 2); if (!ew) g.rotateY(Math.PI / 2); g.translate(x + (ew ? 0 : q), hh, -y + (ew ? q : 0)); put('wood', planar(g, 1.2), LOG); } pad(x, y, 0.84, ew ? w : 0.5, ew ? 0.5 : d, 0.2); }
    else if (k === 'snowman') { for (const [R, hh] of [[0.45, 0.36], [0.33, 0.98], [0.23, 1.45]]) { const g = new THREE.SphereGeometry(R, 16, 12); g.translate(x, hh, -y); put('snow', planar(g, 1.5), SNOW); } const n = new THREE.ConeGeometry(0.035, 0.24, 7); n.rotateX(Math.PI / 2); n.translate(x, 1.46, -y + 0.32); put('plain', n, [1.1, 0.45, 0.08]); for (const [a, b] of [[-0.08, 1.53], [0.08, 1.53], [0, 1.08], [0, 0.94]]) { const g = new THREE.SphereGeometry(0.026, 6, 5); g.translate(x + a, b, -y + (b > 1.4 ? 0.21 : 0.33)); put('plain', g, DARK); } const hat = new THREE.CylinderGeometry(0.15, 0.17, 0.24, 14); hat.translate(x, 1.76, -y); put('plain', hat, [0.5, 0.1, 0.09]); const br = new THREE.CylinderGeometry(0.27, 0.27, 0.03, 16); br.translate(x, 1.65, -y); put('plain', br, [0.5, 0.1, 0.09]); for (const s of [-1, 1]) bar('wood', [x + s * 0.28, 1.02, y], [x + s * 0.72, 1.32, y], 0.02, [0.5, 0.4, 0.3]); }
    else if (k === 'pylon') { bar('plainT', [x, 0, y], [x, M.lift.h + 0.4, y], 0.17, STEEL); for (const q of [0.5, 1.5, 2.5, 3.5, 4.5, 5.5]) bar('plain', [x - 0.3, q, y - 0.16], [x + 0.3, q, y - 0.16], 0.02, STEEL); for (const s of [0, 0.3]) bar('plainT', [x, M.lift.h + s, y - 1.5], [x, M.lift.h + s, y + 1.5], 0.07, STEEL); box('plain', x, y, 0, 0.7, 0.35, 0.7, [0.6, 0.6, 0.62]); pad(x, y, 0.34, 0.75, 0.75, 0.16); }
    else if (k === 'bench') { for (const q of [-0.16, 0.02, 0.2]) box('wood', x, y + q, 0.42, w, 0.05, 0.14, LOG); for (const s of [-0.7, 0.7]) box('wood', x + s, y, 0, 0.1, 0.42, 0.44, [0.6, 0.46, 0.34]); pad(x, y, 0.47, w * 0.95, 0.5, 0.13); }
    else if (k === 'skis') { for (const hh of [0.55, 1.15]) box('wood', x, y, hh, w, 0.08, 0.08, LOG); for (const s of [-0.9, 0.9]) box('wood', x + s, y, 0, 0.1, 1.3, 0.4, LOG); for (let q = 0; q < 6; q++) { const g = new THREE.BoxGeometry(0.09, 1.75, 0.025, 1, 6, 1), v = g.attributes.position; for (let z = 0; z < v.count; z++) { const t = Math.max(0, v.getY(z) - 0.6); v.setZ(z, v.getZ(z) + t * t * 1.6); } g.rotateX(-0.14); g.translate(x - 0.72 + q * 0.28, 0.9, -y + 0.12); put('plain', g, [[0.75, 0.12, 0.1], [0.1, 0.32, 0.62], [0.9, 0.66, 0.1]][(q >> 1) % 3]); } }
    else if (k === 'fence') { const L = ew ? w : d; for (const s of [-0.5, 0, 0.5]) box('wood', x + (ew ? s * (L - 0.15) : 0), y + (ew ? 0 : s * (L - 0.15)), 0, 0.13, 1.1, 0.13, LOG); for (const hh of [0.4, 0.8]) { box('wood', x, y, hh, ew ? L : 0.07, 0.13, ew ? 0.07 : L, LOG); pad(x, y, hh + 0.13, ew ? L * 0.96 : 0.12, ew ? 0.12 : L * 0.96, 0.07); } }
    else if (k === 'low') { box('stone', x, y, 0, w, h - 0.1, d, [1, 1, 1]); pad(x, y, h - 0.12, w * 1.04, d * 1.15, 0.24); pad(x, y - 0.2, 0, w * 1.1, 1, 0.25); }
    else if (k === 'fire') {
      for (let q = 0; q < 10; q++) { const a = q * 0.628, g = new THREE.DodecahedronGeometry(0.17 + rnd() * 0.05); g.translate(x + Math.cos(a) * 0.52, 0.12, -y + Math.sin(a) * 0.52); put('plain', g, [0.4, 0.4, 0.42]); }
      for (let q = 0; q < 7; q++) bar('wood', [x + Math.cos(q * 0.9) * 0.4, 0.06, y + Math.sin(q * 0.9) * 0.4], [x - Math.cos(q * 0.9) * 0.08, 0.5, y - Math.sin(q * 0.9) * 0.08], 0.05, [0.3, 0.2, 0.15]);
      for (let q = 0; q < 9; q++) { const s = 0.5 + rnd() * 0.5, g = new THREE.ConeGeometry(0.13 * s, 0.75 * s, 6, 1, true); g.translate(x + (rnd() - 0.5) * 0.4, 0.2 + 0.36 * s, -y + (rnd() - 0.5) * 0.4); put('flame', g, [1, 1, 1]); }
    } else if (k === 'car') {
      const c = [[0.5, 0.12, 0.1], [0.14, 0.3, 0.44], [0.62, 0.6, 0.55]][i % 3], B = (a, b, h0, ww, hh, l, t) => box('plain', x + (ew ? b : a), y + (ew ? a : b), h0, ew ? l : ww, hh, ew ? ww : l, t);
      B(0, 0, 0.34, 1.72, 0.52, 4.1, c); B(0, 0, 0.26, 1.78, 0.14, 4.25, DARK); B(0, -0.25, 0.86, 1.5, 0.48, 2.1, [0.1, 0.13, 0.17]); B(0, -0.25, 1.3, 1.54, 0.07, 2, c);
      for (const s of [-1, 1]) { for (const q of [-1.3, 1.3]) wheel(x + (ew ? q : s * 0.8), y + (ew ? s * 0.8 : q), 0.32, 0.32, 0.22, ew); for (const e of [-1, 1]) B(s * 0.62, e * 2.06, 0.58, 0.32, 0.14, 0.05, e > 0 ? [1.1, 1.05, 0.9] : [0.7, 0.05, 0.04]); }
      pad(x + (ew ? -0.25 : 0), y + (ew ? 0 : -0.25), 1.36, ew ? 1.95 : 1.5, ew ? 1.5 : 1.95, 0.3); pad(x + (ew ? 1.45 : 0), y + (ew ? 0 : 1.45), 0.85, ew ? 1.1 : 1.6, ew ? 1.6 : 1.1, 0.2); pad(x + (ew ? -1.7 : 0), y + (ew ? 0 : -1.7), 0.85, ew ? 0.7 : 1.6, ew ? 1.6 : 0.7, 0.16); pad(x, y, 0, w * 1.15, d * 1.1, 0.24);
    } else if (k === 'bus') {
      box('plain', x, y, 0.42, w, 1.15, d, [0.72, 0.5, 0.12]); box('plain', x, y, 1.57, w - 0.08, 0.95, d - 0.08, [0.12, 0.15, 0.18]); box('plain', x, y, 2.5, w, 0.3, d, [0.82, 0.8, 0.74]); box('plain', x, y, 1.02, w + 0.03, 0.14, d + 0.02, [0.8, 0.78, 0.72]);
      for (const s of [-1, 1]) { const r = s * Math.PI / 2; for (let q = 0; q < 6; q++) card(S.glass, 1.24, 0.82, x + s * (w / 2 + 0.005), y - d / 2 + 0.9 + q * 1.44, 2.04, r); for (let q = 0; q < 7; q++) box('plain', x + s * (w / 2 - 0.01), y - d / 2 + 0.18 + q * 1.44, 1.5, 0.08, 1.05, 0.12, [0.72, 0.5, 0.12]); for (const q of [-2.9, 2.7]) wheel(x + s * (w / 2 - 0.12), y + q, 0.48, 0.48, 0.28, false); card(S.glass, w - 0.3, 1.1, x, y + s * (d / 2 + 0.005), 1.95, s > 0 ? Math.PI : 0); for (const q of [-0.95, 0.95]) box('plain', x + q, y + s * d / 2, 0.72, 0.34, 0.2, 0.06, s < 0 ? [1.1, 1.05, 0.9] : [0.7, 0.05, 0.04]); }
      pad(x, y, 2.78, w * 0.98, d * 0.98, 0.42); pad(x - 1, y, 0, 1.6, d * 1.05, 0.5); pad(x + 1, y, 0, 1.6, d * 1.05, 0.42);
    } else common(p, i);
    if (CAP[k] && k !== 'logs' && k !== 'low' && k !== 'bench') pad(x, y, k === 'barrel' ? 0.94 : h, k === 'barrel' ? 0.56 : w * 0.97, k === 'barrel' ? 0.56 : d * 0.97, CAP[k]);
  });

  // ---------- Lac gelé, télésiège, panneau ----------
  { const { x, y, r } = M.lake, t = canvasTex(512, 512, (c, W) => { const q = seeded(3), g = c.createRadialGradient(W / 2, W / 2, 40, W / 2, W / 2, W / 2); g.addColorStop(0, '#7fa9c4'); g.addColorStop(0.75, '#a9c9dc'); g.addColorStop(1, '#e4ecf4'); c.fillStyle = g; c.fillRect(0, 0, W, W); for (let i = 0; i < 34; i++) { let a = q() * W, b = q() * W, o = q() * 6.3; c.strokeStyle = `rgba(240,248,255,${0.3 + q() * 0.5})`; c.lineWidth = 0.8 + q() * 2; c.beginPath(); c.moveTo(a, b); for (let m = 0; m < 9; m++) { o += (q() - 0.5) * 0.9; a += Math.cos(o) * 24; b += Math.sin(o) * 24; c.lineTo(a, b); } c.stroke(); } for (let i = 0; i < 26; i++) { const a = q() * W, b = q() * W, s = 20 + q() * 60, h = c.createRadialGradient(a, b, 2, a, b, s); h.addColorStop(0, 'rgba(244,248,253,.75)'); h.addColorStop(1, 'rgba(244,248,253,0)'); c.fillStyle = h; c.fillRect(a - s, b - s, s * 2, s * 2); } });
    const g = new THREE.CircleGeometry(r, 40, 0, Math.PI * 2), p = g.attributes.position; for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), f = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7); p.setXY(i, p.getX(i) * f, p.getY(i) * f); } g.rotateX(-Math.PI / 2); g.translate(x, 0.012, -y);
    const fine = bake(arena, g, [1, 1, 1]); add('ice', fine); group.userData.ice = t;
    for (let q = 0; q < 34; q++) { const a = q / 34 * 6.283, f = r * (1 + 0.12 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7)) + 0.15, px = x + Math.cos(a) * f, py = y + Math.sin(a) * f; pad(px, py, 0, 1.5 + rnd(), 0.9 + rnd() * 0.5, 0.1 + rnd() * 0.12, a + 1.57); } }
  { const { y, h, x0, x1 } = M.lift; for (const s of [-1.4, 1.4]) { bar('plainT', [x0, h + 0.45, y + s], [x1, h + 0.45, y + s], 0.022, DARK); for (let x = x0 + (s > 0 ? 3 : 5.4); x < x1 - 1; x += 5.2) { if (M.props.some((p) => p.k === 'pylon' && Math.abs(p.x - x) < 0.9)) continue; bar('plainT', [x, h + 0.45, y + s], [x, h - 1.5, y + s], 0.03, STEEL); for (const q of [-0.5, 0.5]) bar('plainT', [x + 0.25, h - 1.5, y + s + q], [x - 0.35, h - 2.35, y + s + q], 0.025, STEEL); box('plainT', x, y + s, h - 2.4, 0.5, 0.07, 1.15, [0.62, 0.16, 0.12]); box('plainT', x + 0.25, y + s, h - 2.1, 0.06, 0.5, 1.15, [0.62, 0.16, 0.12]); pad(x, y + s, h - 2.33, 0.5, 1.1, 0.14, 0, 'snowT'); } }
    const g = new THREE.TorusGeometry(1.4, 0.09, 8, 28); g.rotateX(Math.PI / 2); g.translate(11.6, h + 0.45, -y); put('plainT', g, STEEL); bar('plainT', [11.6, 4.4, y], [11.6, h + 0.6, y], 0.2, STEEL); }
  box('wood', -4.6, -14.6, 0, 0.14, 2.1, 0.14, LOG); card(S.board, 1.5, 1.15, -4.6, -14.69, 1.75, 0); pad(-4.6, -14.6, 2.33, 1.5, 0.2, 0.12);

  // ---------- Traces dans la neige ----------
  const mark = (n, w, x, y, r, l = w) => { const g = new THREE.PlaneGeometry(w, l), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, (n + u.getX(i)) / 3); g.rotateX(-Math.PI / 2); g.rotateY(r); g.translate(x, 0.016, -y); put('mark', g, [1, 1, 1]); };
  for (const [x, y] of [[1, -19], [-3, -11.4], [3.4, -5.6], [-12, 11], [-16.4, -16.8], [14.6, -17.4], [19, -7], [7.4, 8.4], [0.4, 12.6], [9, 15.4], [-16, 4.4], [22.4, 15.4]]) mark(0, 1.5 + rnd(), x, y, rnd() * 6);
  for (const [x, y, r] of [[0.2, -24, 0], [0.6, -21.4, 0.05], [-0.8, -13.6, 0.2], [-1.6, -11, 0.3], [-3.6, -4, 1.2], [1.4, 3.6, -0.1], [1.2, 6.2, 0], [0.6, 8.8, 0.15], [-11.4, 8.4, 0.5], [12, -16.6, 1.2], [15, -13, 0.9], [7.2, -11.8, 1.3], [-15, -8.4, 0.1], [-15.2, -2.6, 0], [6.8, 16.2, -0.6], [22, 13.9, 1.5]]) mark(1, 2.5, x, y, r);
  for (const [x, y, r, l] of [[4.4, -28.3, 0, 3], [-2.6, -25, 0.02, 7], [16.4, -7.4, 0, 4.6]]) mark(2, 2.2, x, y, r, l);

  // ---------- Lanternes ----------
  const bulbs = [];
  for (const [x, y, nx, ny] of M.lamps) { const b = new THREE.CylinderGeometry(0.075, 0.09, 0.22, 6); b.translate(x, LAMP_H, -y); bulbs.push(b); for (const q of [LAMP_H - 0.14, LAMP_H + 0.13]) { const c = new THREE.CylinderGeometry(q > LAMP_H ? 0.04 : 0.11, 0.13, 0.05, 6); c.translate(x, q, -y); put('plain', c, DARK); } bar('plain', [x, LAMP_H + 0.24, y], [x - nx * 0.4, LAMP_H + 0.24, y - ny * 0.4], 0.02, DARK); pad(x, y, LAMP_H + 0.15, 0.24, 0.24, 0.07); }
  group.add(new THREE.Mesh(mergeGeometries(bulbs), new THREE.MeshBasicMaterial({ color: 0xffd08a })));

  // ---------- Assemblage ----------
  const both = { side: THREE.DoubleSide }, sheet = sheetTex(), snowMap = rep(snowTex()), stoneMap = rep(stoneTex());
  const snow = litMaterial({ map: snowMap, ...both }), stone = litMaterial({ map: stoneMap, ...both }), wd = litMaterial({ map: wood, ...both }), plain = litMaterial(both), sh = litMaterial({ map: sheet, ...both }), off = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  flush(group, { snow, snowT: snow, stone, stoneT: stone, wood: wd, woodT: wd, woodB: wd, plain, plainT: plain, sheet: sh, sheetT: sh, glow: new THREE.MeshBasicMaterial({ map: sheet }), flame: new THREE.MeshBasicMaterial({ color: 0xffa238, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }), ice: litMaterial({ map: group.userData.ice, ...off }), branch: litMaterial({ map: branchTex(), alphaTest: 0.35, ...both }), mark: litMaterial({ map: markTex(), transparent: true, depthWrite: false, ...off }) },
    (k, mesh) => { if (/T$/.test(k) || k === 'branch' || k === 'woodB') mesh.userData.tall = true; if (k === 'mark') mesh.renderOrder = 1; });
  const ground = litMaterial({ map: snowMap });
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) group.add(new THREE.Mesh(floorGeo(arena, -30 + 15 * i, -30 + 15 * j, -15 + 15 * i, -15 + 15 * j, [0.95, 0.97, 1], [0.6, 0.62, 0.66], 3.6), ground));

  const light = { hemi: 1.25, sun: 2, color: 0xffe2c4, dir: [DIR[0] * 10, DIR[2] * 10, -DIR[1] * 10], rim: 0.4, torch: 3, lamp: 2 };
  torch.value = 0.08;
  return { cull: culler(group), group, sky: skyTexture(), fog: new THREE.FogExp2(0xd3ddeb, 0.0105), lamps: M.lamps.map(([x, y]) => ({ x, y, h: LAMP_H })), torch, light, far: 70, snow: true };
}
