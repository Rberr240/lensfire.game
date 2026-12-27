// Décor de la kasbah du désert, au coucher du soleil : pisé, tours à motifs, palmeraie, dunes.
// Même principe que les autres cartes (js/decor.js) ; ici la lumière vient surtout du soleil, avec ses ombres.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';
import { KASBAH as M, mapArena } from './maps.js';
import { propMaker, CLOTHS } from './props.js';
import { createDecor, seeded, noise, canvasTex } from './decor.js';

const LAMP_H = 2.7, D = [-0.76, -0.42, 0.5], DL = Math.hypot(...D), DIR = D.map((v) => v / DL); // vers le soleil : ouest, un peu sud, 30° de haut
const decor = createDecor(M, { LAMP_H, LAMP: [1.5, 0.85, 0.35], AMBIENT: [0.4, 0.36, 0.42], REACH: 7, SUN: { dir: DIR, color: [2.25, 1.42, 0.78] } });
const { torch, litMaterial, lampScenes, wallGeo, floorGeo, bake, planar, boxAt, tinted, lightAt, binner, culler } = decor;
const url = (f) => new URL(`../assets/maps/medina/${f}.jpg`, import.meta.url).href;

// ---------- Textures dessinées ----------
// Pisé : terre et paille, lits horizontaux, fissures. Se répète sans couture.
const adobeTex = () => canvasTex(512, 512, (x, W, H) => {
  const r = seeded(31); x.fillStyle = '#c79a72'; x.fillRect(0, 0, W, H);
  const wrap = (a, b, s, f) => { for (const i of [-W, 0, W]) for (const j of [-H, 0, H]) if (a + i > -s && a + i < W + s && b + j > -s && b + j < H + s) f(a + i, b + j); };
  for (let i = 0; i < 90; i++) { const s = 30 + r() * 80, c = r() < 0.5 ? '236,196,150' : '140,94,62', o = 0.05 + r() * 0.12; wrap(r() * W, r() * H, s, (a, b) => { const g = x.createRadialGradient(a, b, 2, a, b, s); g.addColorStop(0, `rgba(${c},${o})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(a - s, b - s, s * 2, s * 2); }); }
  for (let j = 0; j < 4; j++) { x.fillStyle = 'rgba(92,58,36,.22)'; for (let i = 0; i < W; i += 4) x.fillRect(i, j * 128 + Math.sin(i / W * 12.566 + j) * 3, 4, 2 + r() * 2.5); for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(48,28,18,.62)'; x.fillRect(30 + i * 102 + (j % 2) * 50, j * 128 + 10, 7, 7); } }
  for (let i = 0; i < 1500; i++) { x.strokeStyle = r() < 0.6 ? `rgba(240,212,160,${r() * 0.5})` : `rgba(90,58,38,${r() * 0.45})`; x.lineWidth = 0.7 + r(); const a = r() * W, b = r() * H, t = r() * 3.1; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * 11, b + Math.sin(t) * 5); x.stroke(); }
  for (let i = 0; i < 6; i++) { let a = 40 + r() * (W - 80), b = 30 + r() * 300; x.strokeStyle = 'rgba(70,42,26,.36)'; x.lineWidth = 0.7 + r(); x.beginPath(); x.moveTo(a, b); for (let q = 0; q < 9; q++) { a += (r() - 0.5) * 20; b += 6 + r() * 12; x.lineTo(a, b); } x.stroke(); }
});
// Sable : rides du vent, grains, petits cailloux.
const sandTex = () => canvasTex(512, 512, (x, W, H) => {
  const r = seeded(77); x.fillStyle = '#d3ab7c'; x.fillRect(0, 0, W, H);
  const im = x.getImageData(0, 0, W, H), d = im.data, w = Math.PI * 2 / W;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, v = Math.sin((j * 11 + Math.sin(i * w * 2) * 60 + Math.sin(i * w * 5 + j * w * 2) * 22) * w) * 9 * (0.5 + 0.5 * Math.sin(i * w + Math.sin(j * w) * 2)) + (r() - 0.5) * 26; d[k] += v; d[k + 1] += v * 0.95; d[k + 2] += v * 0.85; }
  x.putImageData(im, 0, 0);
  for (let i = 0; i < 260; i++) { const a = r() * W, b = r() * H, s = 0.8 + r() * 2.6; x.fillStyle = 'rgba(80,52,34,.5)'; x.beginPath(); x.ellipse(a + 1, b + 1, s, s * 0.7, 0, 0, 7); x.fill(); x.fillStyle = `rgb(${168 + r() * 50},${136 + r() * 40},${104 + r() * 30})`; x.beginPath(); x.ellipse(a, b, s, s * 0.7, 0, 0, 7); x.fill(); }
});
// Planche 4 × 2 : porte, fenêtre, volet, zellige · motif de tour, frise, tapis, tapis.
const SHEET = { door: 0, win: 1, shut: 2, zel: 3, tower: 4, frieze: 5, rug0: 6, rug1: 7 };
const sheetTex = () => canvasTex(1024, 512, (x) => {
  const r = seeded(12), cell = (i, f) => { x.save(); x.translate((i % 4) * 256, Math.floor(i / 4) * 256); x.beginPath(); x.rect(0, 0, 256, 256); x.clip(); f(); x.restore(); }, mud = (l = 0) => { x.fillStyle = l ? '#b98a62' : '#c2946b'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '90,58,38' : '240,210,165'},${r() * 0.28})`; x.fillRect(r() * 256, r() * 256, 2 + r() * 8, 1 + r() * 2); } };
  const dark = 'rgba(52,30,20,.86)', lite = 'rgba(244,214,170,.5)';
  cell(0, () => { x.fillStyle = '#4a2f1c'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { const l = 0.8 + r() * 0.35; x.fillStyle = `rgb(${118 * l},${78 * l},${46 * l})`; x.fillRect(i * 32 + 2, 0, 29, 256); for (let q = 0; q < 7; q++) { x.fillStyle = 'rgba(40,24,14,.35)'; x.fillRect(i * 32 + 4 + r() * 22, r() * 200, 1.5, 30 + r() * 50); } } for (const b of [28, 112, 200]) { x.fillStyle = '#5a3b24'; x.fillRect(0, b, 256, 26); for (let i = 0; i < 12; i++) { x.fillStyle = '#1d1612'; x.beginPath(); x.arc(12 + i * 21, b + 13, 5, 0, 7); x.fill(); x.fillStyle = '#8d7a62'; x.beginPath(); x.arc(11 + i * 21, b + 11.5, 2, 0, 7); x.fill(); } } x.strokeStyle = '#1a1310'; x.lineWidth = 6; x.beginPath(); x.arc(176, 156, 13, 0, 7); x.stroke(); });
  cell(1, () => { mud(); x.fillStyle = '#efe6d4'; x.fillRect(38, 22, 180, 212); x.fillStyle = '#17100c'; x.fillRect(60, 44, 136, 168); x.strokeStyle = '#2b1d14'; x.lineWidth = 7; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(60 + i * 34, 44); x.lineTo(60 + i * 34, 212); x.stroke(); } for (const b of [86, 128, 170]) { x.beginPath(); x.moveTo(60, b); x.lineTo(196, b); x.stroke(); } });
  cell(2, () => { mud(); x.fillStyle = '#efe6d4'; x.fillRect(38, 22, 180, 212); for (let i = 0; i < 2; i++) { x.fillStyle = i ? '#2f6f86' : '#357a92'; x.fillRect(58 + i * 71, 42, 69, 172); x.strokeStyle = 'rgba(12,34,44,.7)'; x.lineWidth = 3; x.strokeRect(66 + i * 71, 52, 53, 68); x.strokeRect(66 + i * 71, 132, 53, 72); } });
  cell(3, () => { x.fillStyle = '#e9e2d0'; x.fillRect(0, 0, 256, 256); const C = ['#1d5f73', '#2f7d4f', '#1b3f6e', '#c08a2a']; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.save(); x.translate(32 + i * 64, 32 + j * 64); x.fillStyle = C[(i + j) % 2]; for (const t of [0, 0.7854]) { x.rotate(t); x.fillRect(-19, -19, 38, 38); } x.fillStyle = C[2 + (i + j) % 2]; x.beginPath(); x.arc(0, 0, 9, 0, 7); x.fill(); x.restore(); x.fillStyle = C[2]; x.save(); x.translate(i * 64, j * 64); x.rotate(0.7854); x.fillRect(-9, -9, 18, 18); x.restore(); } });
  // Décor des tours : losanges et niches en brique crue.
  cell(4, () => { mud(1); for (let i = 0; i < 4; i++) { const a = 32 + i * 64; for (let k = 0; k < 7; k++) { const w = (k < 4 ? k + 1 : 7 - k) * 13; x.fillStyle = dark; x.fillRect(a - w / 2, 40 + k * 12, w, 10); } x.fillStyle = lite; x.fillRect(a - 28, 32, 56, 4); x.fillStyle = dark; x.beginPath(); x.moveTo(a - 13, 226); x.lineTo(a - 13, 172); x.arc(a, 172, 13, Math.PI, 0); x.lineTo(a + 13, 226); x.fill(); x.fillStyle = lite; x.fillRect(a - 18, 228, 36, 5); } x.fillStyle = dark; for (let i = 0; i < 16; i++) x.fillRect(i * 16 + 3, 140, 9, 9); x.fillStyle = lite; x.fillRect(0, 133, 256, 3); x.fillRect(0, 153, 256, 3); });
  cell(5, () => { mud(1); x.fillStyle = dark; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(i * 32, 178); x.lineTo(i * 32 + 16, 90); x.lineTo(i * 32 + 32, 178); x.lineTo(i * 32 + 25, 178); x.lineTo(i * 32 + 16, 120); x.lineTo(i * 32 + 7, 178); x.fill(); } for (const b of [52, 198]) for (let i = 0; i < 16; i++) x.fillRect(i * 16 + 3, b, 10, 14); x.fillStyle = lite; for (const b of [40, 76, 188, 222]) x.fillRect(0, b, 256, 4); });
  for (const [n, a, b, c] of [[6, '#8e1f1a', '#d9a441', '#1f2e4a'], [7, '#b5552a', '#efe0bc', '#3b1d1a']]) cell(n, () => { x.fillStyle = a; x.fillRect(0, 0, 256, 256); x.strokeStyle = b; x.lineWidth = 6; x.strokeRect(12, 12, 232, 232); x.fillStyle = c; x.fillRect(26, 26, 204, 204); for (let q = 0; q < 3; q++) for (let k = 0; k < 6; k++) { const s = 34 - k * 6; x.fillStyle = k % 2 ? b : a; x.beginPath(); x.moveTo(128, 62 + q * 66 - s); x.lineTo(128 + s * 2.2, 62 + q * 66); x.lineTo(128, 62 + q * 66 + s); x.lineTo(128 - s * 2.2, 62 + q * 66); x.fill(); } for (let i = 0; i < 1200; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.16})`; x.fillRect(r() * 256, r() * 256, 1, 4); } x.fillStyle = b; for (let i = 0; i < 32; i++) { x.fillRect(i * 8 + 2, 0, 3, 9); x.fillRect(i * 8 + 2, 247, 3, 9); } });
});
const markTex = () => canvasTex(512, 256, (x) => {
  const r = seeded(6);
  for (let i = 0; i < 60; i++) { const a = r() * 7, d = r() * r() * 108; x.fillStyle = `rgba(${74 + r() * 34},10,6,.55)`; x.beginPath(); x.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 4 + r() * 24, 4 + r() * 15, r() * 7, 0, 7); x.fill(); }
  for (let i = 0; i < 13; i++) for (const s of [0, 15]) { x.fillStyle = 'rgba(88,54,30,.42)'; x.beginPath(); x.ellipse(340 + s * 2.4 + r() * 5, 12 + i * 19 + s * 0.6, 6, 9, 0.1, 0, 7); x.fill(); }
});
// Feuille de dattier : nervure et folioles.
const frondTex = () => canvasTex(256, 512, (x) => {
  const r = seeded(15);
  for (let i = 0; i < 46; i++) for (const s of [-1, 1]) { const b = 4 + i * 10.4, l = 122 * Math.sin(Math.min(1, (i + 6) / 18) * 1.571) * (i > 34 ? (48 - i) / 14 : 1), c = 0.75 + r() * 0.4; x.fillStyle = `rgb(${104 * c},${116 * c},${58 * c})`; x.beginPath(); x.moveTo(128, b - 2); x.quadraticCurveTo(128 + s * l * 0.55, b + 8, 128 + s * l, b + 36 + r() * 12); x.quadraticCurveTo(128 + s * l * 0.5, b + 22, 128, b + 7); x.fill(); }
  x.strokeStyle = '#96884e'; x.lineWidth = 9; x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 500); x.stroke();
});
const leafTex = () => canvasTex(256, 256, (x) => { const r = seeded(3); for (let k = 0; k < 2; k++) for (let i = 0; i < 90; i++) { x.fillStyle = k ? `rgb(${70 + r() * 50},${100 + r() * 50},${46 + r() * 24})` : (r() < 0.35 ? `rgb(${190 + r() * 50},${40 + r() * 40},${50 + r() * 30})` : `rgb(${72 + r() * 46},${104 + r() * 44},48)`); const a = r() * 7, d = r() * 54; x.beginPath(); x.ellipse(64 + Math.cos(a) * d, k * 128 + 64 + Math.sin(a) * d * 0.9, 9, 4, r() * 3, 0, 7); x.fill(); x.beginPath(); x.ellipse(192 + Math.cos(a) * d, k * 128 + 64 + Math.sin(a) * d * 0.9, 9, 4, r() * 3, 0, 7); x.fill(); } });

const SUN_U = Math.atan2(-DIR[1], DIR[0]) / (Math.PI * 2) + 0.5, SUN_V = 0.5 - Math.asin(DIR[2]) / Math.PI;
// Ciel du soir : horizon doré côté soleil, violet à l'opposé, Atlas enneigé au nord, dunes tout autour.
function skyTexture() {
  const r = seeded(19), t = canvasTex(2048, 1024, (x, W, H) => {
    const sx = SUN_U * W, sy = SUN_V * H, g = x.createLinearGradient(0, 0, 0, H * 0.5);
    g.addColorStop(0, '#24406e'); g.addColorStop(0.45, '#5b7096'); g.addColorStop(0.75, '#b08d86'); g.addColorStop(1, '#e0a272'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (const o of [-W, 0, W]) { const h = x.createRadialGradient(sx + o, sy, 6, sx + o, sy, 760); h.addColorStop(0, 'rgba(255,238,190,1)'); h.addColorStop(0.05, 'rgba(255,214,140,.85)'); h.addColorStop(0.3, 'rgba(255,170,90,.4)'); h.addColorStop(1, 'rgba(255,140,80,0)'); x.fillStyle = h; x.fillRect(0, 0, W, H * 0.52); }
    // Nuages en bandes, éclairés par-dessous.
    for (let i = 0; i < 46; i++) { const a = r() * W, b = 150 + r() * 290, w = 90 + r() * 300, h = 3 + r() * 10; for (let q = 0; q < 16; q++) { x.fillStyle = q % 2 ? `rgba(255,${170 + r() * 40},${120 + r() * 40},.09)` : 'rgba(96,72,96,.08)'; x.beginPath(); x.ellipse(a + (r() - 0.5) * w, b + (r() - 0.5) * h * 2, w * (0.2 + r() * 0.3), h * (0.4 + r()), 0, 0, 7); x.fill(); } }
    x.fillStyle = '#fff6dc'; x.beginPath(); x.arc(sx, sy, 17, 0, 7); x.fill();
    const ridge = (base, amp, f, s, col, fn) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, H); const y = (i) => H * 0.5 - fn(i / W) * (base + amp * Math.abs(noise(i / f, s) - 0.5) * 2 + amp * 0.3 * noise(i / (f / 5), s + 3)); for (let i = 0; i <= W; i += 3) x.lineTo(i, y(i < W - 120 ? i : i + (0 - i) * ((i - W + 120) / 120))); x.lineTo(W, H); x.fill(); return y; };
    const north = (u) => 0.25 + 0.75 * Math.max(0, Math.cos((u - 0.25) * Math.PI * 2)), y = ridge(26, 84, 120, 2, '#8b7488', north);
    for (let i = 60; i < W - 130; i += 2) { const a = y(i), h = H * 0.5 - a; if (h > 62) { x.fillStyle = 'rgba(255,226,206,.8)'; x.fillRect(i, a, 2.4, (h - 58) * (0.35 + 0.5 * noise(i / 7, 9))); } }
    ridge(8, 26, 70, 5, '#a97a63', () => 1); ridge(4, 17, 210, 8, '#c08a5c', () => 1);
    x.fillStyle = '#c79264'; x.fillRect(0, H * 0.5, W, H);
  });
  t.mapping = THREE.EquirectangularReflectionMapping; return t;
}

let cache = null;
export function build() { cache ||= make(); return cache; }

async function make() {
  const loader = new THREE.TextureLoader();
  const load = async (f) => { const t = await loader.loadAsync(url(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const [plaster, wood] = await Promise.all(['plaster', 'wood'].map(load)), rep = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const arena = mapArena('kasbah'), rnd = seeded(29), group = new THREE.Group(); arena.near = lampScenes(arena);
  const { add, flush } = binner(8, 8), X = M.w / 2, Y = M.d / 2;
  const PISE = [[1, 0.9, 0.82], [1.08, 0.86, 0.72], [0.94, 0.86, 0.8], [1.12, 0.94, 0.8]];
  // Dessin de la planche posé dans le décor.
  const card = (n, w, h, x, y, h0, r, tint = [1, 1, 1], o = {}) => {
    const g = new THREE.PlaneGeometry(w, h, Math.max(1, Math.ceil(w / 0.8)), Math.max(1, Math.ceil(h / 0.8))), u = g.attributes.uv, rx = o.rx || 1;
    for (let i = 0; i < u.count; i++) u.setXY(i, ((n % 4) + 0.004 + 0.992 * (rx > 1 ? (u.getX(i) * rx) % 1.0001 : u.getX(i))) / 4, (n < 4 ? 0.5 : 0) + (o.v0 || 0) / 2 + 0.5 * (o.vh || 1) * (0.004 + 0.992 * u.getY(i)));
    if (o.flat) g.rotateX(-Math.PI / 2); if (o.tilt) g.rotateX(o.tilt); g.rotateY(r); g.translate(x, h0, -y); add(o.k || 'sheet', bake(arena, g, tint));
  };
  const box = (k, x, y, h0, w, h, d, tint, r = 0) => { const g = boxAt(x, y, h0, w, h, d, r); add(k, bake(arena, k.startsWith('plain') ? g : planar(g), tint)); };
  const bar = (k, a, b, t, tint) => { const A = new THREE.Vector3(a[0], a[1], -a[2]), B = new THREE.Vector3(b[0], b[1], -b[2]), g = new THREE.CylinderGeometry(t, t, A.distanceTo(B), 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); g.translate(...A.add(B).multiplyScalar(0.5).toArray()); add(k, bake(arena, g, tint)); };
  const sides = (x0, y0, x1, y1) => [[x0, y0, x1, y0, 0, -1], [x1, y0, x1, y1, 1, 0], [x1, y1, x0, y1, 0, 1], [x0, y1, x0, y0, -1, 0]];
  const inMap = (x, y) => Math.abs(x) < X - 0.05 && Math.abs(y) < Y - 0.05;
  // Rétrécit un mur avec la hauteur (fruit du pisé), au-dessus de 1 m pour garder le pied exact.
  const taper = (g, cx, cy, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 - k * Math.max(0, p.getY(i) - 1); p.setX(i, cx + (p.getX(i) - cx) * f); p.setZ(i, -cy + (p.getZ(i) + cy) * f); } return g; };
  const merlon = (k, x, y, h, s, tint) => { box(k, x, y, h, s, 0.42, s, tint); box(k, x, y, h + 0.42, s * 0.66, 0.34, s * 0.66, tint); box(k, x, y, h + 0.76, s * 0.33, 0.3, s * 0.33, tint); };

  // ---------- Bâtiments ----------
  M.blocks.forEach(([x0, y0, x1, y1, kind, H], n) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, tint = PISE[n % 4], split = 4.4, tall = H > 4.7 ? 'adobeT' : 'adobe';
    if (kind === 'm') {
      for (const s of sides(x0, y0, x1, y1)) add('adobe', wallGeo(arena, s[0], s[1], s[2], s[3], 0, H, s[4], s[5], tint, 2.8));
      add('adobe', bake(arena, planar(boxAt(cx, cy, H - 0.02, x1 - x0 + 0.12, 0.16, y1 - y0 + 0.12)), tint));
      if (H > 4) for (let t = 0.6; t < Math.max(x1 - x0, y1 - y0); t += 1.7) box('adobe', x1 - x0 > y1 - y0 ? x0 + t : cx, x1 - x0 > y1 - y0 ? cy : y0 + t, H + 0.12, 0.62, 0.5, 0.62, tint);
      return;
    }
    if (kind === 'q') { // koubba blanchie à la chaux
      const W = [1.02, 1, 0.95]; for (const s of sides(x0, y0, x1, y1)) { add('plaster', wallGeo(arena, s[0], s[1], s[2], s[3], 0, H, s[4], s[5], W, 2.6)); const mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2, r = Math.atan2(s[4], -s[5]); if (s[5] === -1) { card(SHEET.zel, 2.3, 3, mx, my - 0.02, 1.5, r, [1, 1, 1]); card(SHEET.door, 1.35, 2.3, mx, my - 0.05, 1.15, r, [0.6, 1, 0.7]); } else card(SHEET.win, 0.9, 1.1, mx + s[4] * 0.02, my + s[5] * 0.02, 2.1, r); box('plaster', mx + s[4] * 0.06, my + s[5] * 0.06, H - 0.2, s[4] ? 0.2 : x1 - x0 + 0.3, 0.24, s[4] ? y1 - y0 + 0.3 : 0.2, W); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) merlon('plaster', cx + a * 2.15, cy + b * 2.15, H, 0.6, W);
      const drum = new THREE.CylinderGeometry(1.95, 2, 0.7, 24, 1, true); drum.translate(cx, H + 0.35, -cy); add('plaster', bake(arena, drum, W));
      const dome = new THREE.SphereGeometry(1.95, 24, 12, 0, 6.3, 0, 1.571); dome.scale(1, 1.08, 1); dome.translate(cx, H + 0.7, -cy); add('plaster', bake(arena, dome, W)); for (const [h, q] of [[2.95, 0.17], [3.3, 0.12], [3.58, 0.07]]) { const g = new THREE.SphereGeometry(q, 10, 8); g.translate(cx, H + h, -cy); add('plain', bake(arena, g, [0.85, 0.6, 0.18])); }
      return;
    }
    const k = kind === 't' ? 0.022 : 0.006, tp = (g) => taper(g, cx, cy, k);
    for (const [a, b, c, d, nx, ny] of sides(x0, y0, x1, y1)) {
      if (!inMap((a + c) / 2 + nx * 0.2, (b + d) / 2 + ny * 0.2)) continue;
      add('adobe', tp(wallGeo(arena, a, b, c, d, 0, Math.min(split, H), nx, ny, tint, 2.8))); if (H > split) add(tall, tp(wallGeo(arena, a, b, c, d, split, H, nx, ny, tint, 2.8)));
      const L = Math.hypot(c - a, d - b), ux = (c - a) / L, uy = (d - b) / L, r = Math.atan2(nx, -ny), at = (s, p, h) => { const f = 1 - k * Math.max(0, h - 1); return [cx + (a + ux * s - cx) * f + nx * p, cy + (b + uy * s - cy) * f + ny * p]; };
      const lay = (g, s, h) => { const [x, y] = at(s, 0.03, h); return [x, y]; };
      if (kind === 't') { // tour : deux étages de motifs, merlons aux angles
        for (const [h, w, n2, hh] of [[H - 1.7, L * 0.9, SHEET.tower, 2.4], [H - 3.7, L * 0.92, SHEET.frieze, 1.3]]) { const [x, y] = at(L / 2, 0.02, h - hh / 2 + 0.1), f = 1 - k * (h - 1); card(n2, w * f, hh, x, y, h, r, tint, { k: 'sheetT', tilt: 0 }); }
        for (const h of [2.6, 5]) if (h < H - 4.6) { const [x, y] = at(L / 2, 0.02, h); box('plain', x, y, h, nx ? 0.06 : 0.16, 0.75, nx ? 0.16 : 0.06, [0.07, 0.045, 0.035]); }
      } else {
        // Maison : porte, volets, fenêtres, poutres du plancher, frise en haut.
        const hasDoor = L > 5; const ds = L * (0.3 + rnd() * 0.4);
        if (hasDoor) { const [x, y] = at(ds, 0.03, 1); card(SHEET.door, 1.5, 2.3, x, y, 1.15, r, [1, 1, 1]); for (const q of [-0.9, 0.9]) { const [e, f] = at(ds + q, 0.06, 1); box('adobe', e, f, 0, nx ? 0.2 : 0.32, 2.55, nx ? 0.32 : 0.2, [1.2, 1.1, 1]); } const [e, f] = at(ds, 0.08, 1); box('wood', e, f, 2.36, nx ? 0.26 : 2.2, 0.2, nx ? 2.2 : 0.26, [1, 0.8, 0.6]); }
        for (let s = 1.5; s < L - 1; s += 2.5) for (const h of [1.9, 4.6]) { if (h > H - 0.9 || (h < 3 && (Math.abs(s - ds) < 1.7 || rnd() < 0.5))) continue; const [x, y] = at(s, 0.025, h); card(rnd() < 0.4 ? SHEET.shut : SHEET.win, 0.95, 1, x, y, h, r); }
        for (let s = 0.7; s < L - 0.4; s += 0.95) { const [x, y] = at(s, 0.16, 3.4), g = new THREE.CylinderGeometry(0.065, 0.075, 0.5, 7); if (nx) g.rotateZ(Math.PI / 2); else g.rotateX(Math.PI / 2); g.translate(x, 3.35 + (s % 0.3) * 0.1, -y); add('wood', bake(arena, g, [0.85, 0.66, 0.48])); }
        if (H > 5.3) for (let s = 0; s < L - 0.6; s += 3) { const w = Math.min(3, L - s), [x, y] = at(s + w / 2, 0.02, H - 0.6); card(SHEET.frieze, w, 1, x, y, H - 0.55, r, tint, { k: 'sheetT' }); }
      }
      // Acrotère.
      const [ex, ey] = at(L / 2, 0, H), f = 1 - k * (H - 1); box(tall, ex, ey, H - 0.05, nx ? 0.36 : L * f + 0.34, 0.3, nx ? L * f + 0.34 : 0.36, tint);
    }
    const f = 1 - k * (H - 1); for (const a of [x0, x1]) for (const b of [y0, y1]) if (inMap(a * 0.98, b * 0.98) || kind === 't') merlon(tall, cx + (a - cx) * f, cy + (b - cy) * f, H + 0.2, kind === 't' ? 0.8 : 0.62, tint);
    if (kind === 't') for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) box(tall, cx + a * (x1 - x0) / 2 * f, cy + b * (y1 - y0) / 2 * f, H + 0.2, 0.55, 0.5, 0.55, tint);
  });

  // ---------- Remparts et porte sud ----------
  const W = M.wall;
  for (const [a, b, c, d, nx, ny] of [[-X, -Y, -2.6, -Y, 0, 1], [2.6, -Y, X, -Y, 0, 1], [X, -Y, X, Y, -1, 0], [X, Y, -X, Y, 0, -1], [-X, Y, -X, -Y, 1, 0]]) {
    const L = Math.hypot(c - a, d - b), n = Math.ceil(L / 10), ux = (c - a) / L, uy = (d - b) / L;
    for (let i = 0; i < n; i++) { const s = L * i / n, e = L * (i + 1) / n, p = [a + ux * s, b + uy * s, a + ux * e, b + uy * e]; add('adobe', wallGeo(arena, ...p, 0, W, nx, ny, [1.02, 0.86, 0.74], 3)); box('adobe', (p[0] + p[2]) / 2 - nx * 0.1, (p[1] + p[3]) / 2 - ny * 0.1, W - 0.06, nx ? 0.6 : L / n, 0.24, nx ? L / n : 0.6, [1.02, 0.86, 0.74]); }
    for (let s = 0.5; s < L; s += 1.5) box('adobe', a + ux * s - nx * 0.12, b + uy * s - ny * 0.12, W + 0.16, nx ? 0.4 : 0.8, 0.75, nx ? 0.8 : 0.4, [1.02, 0.86, 0.74]);
  }
  card(SHEET.door, 5.2, 4.1, 0, -Y + 0.05, 2.05, Math.PI, [1, 0.95, 0.9]);
  { const s = new THREE.Shape(); s.moveTo(-3.3, 0); s.lineTo(-3.3, 6.2); s.lineTo(3.3, 6.2); s.lineTo(3.3, 0); s.lineTo(2.2, 0); s.lineTo(2.2, 2.2); s.absarc(0, 2.2, 2.2, 0, Math.PI, false); s.lineTo(-2.2, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false, curveSegments: 20, steps: 1 }); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 2.8, u.getY(i) / 2.8); g.translate(0, 0, Y - 0.72); add('adobe', bake(arena, g, PISE[3])); card(SHEET.frieze, 3, 1.1, -1.6, -Y + 0.73, 5.4, Math.PI, PISE[3]); card(SHEET.frieze, 3, 1.1, 1.6, -Y + 0.73, 5.4, Math.PI, PISE[3]); for (const q of [-2.8, -1.4, 0, 1.4, 2.8]) merlon('adobe', q, -Y + 0.35, 6.2, 0.7, PISE[3]); }
  // Dunes et palmeraie au loin, au-dessus des remparts.
  { const g = new THREE.CylinderGeometry(74, 60, 1, 90, 5, true), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = p.getY(i) + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), h = v * (6.4 + 4.6 * Math.sin(a * 3 + 1) * Math.sin(a * 5) + 2 * Math.sin(a * 11)); p.setY(i, h - 0.5); const l = 0.5 + 0.35 * Math.sin(a * 5 + v * 4) * v; c.set([0.95 * l + 0.2, 0.62 * l + 0.16, 0.4 * l + 0.16], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })); m.userData.tall = true; group.add(m); }

  // ---------- Objets ----------
  const common = propMaker({ arena, add, rnd, decor }), leafAt = (g, x, y, h, k, mat) => { const l = lightAt(arena, x, y, h, 0, 0, 1); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, q) => l[q % 3] * k), 3)); g.deleteAttribute('normal'); add(mat, tinted(g, [0.6, 0.6, 0.6])); };
  M.props.forEach((p, i) => {
    const { x, y, k } = p, ew = p.w >= p.d;
    if (k === 'date') {
      // Dattier : tronc écailleux légèrement penché, trois couronnes de palmes, régimes de dattes.
      const a = rnd() * 6.3, lean = 0.12 + rnd() * 0.25, H = 5 + rnd() * 1.1, px = (t) => x + Math.cos(a) * lean * t * t, py = (t) => y + Math.sin(a) * lean * t * t, n = 15;
      for (let q = 0; q < n; q++) { const t = q / n, g = new THREE.CylinderGeometry(0.235 - t * 0.05, 0.17 - t * 0.035, H / n + 0.03, 9, 1, true); g.rotateY(q * 1.3); g.translate(px(t), H * (t + 0.5 / n), -py(t)); add('wood', bake(arena, planar(g, 1.2), [0.95, 0.8, 0.64])); }
      for (let q = 0; q < 33; q++) { const ring = q % 3, g = new THREE.PlaneGeometry(1.15, 3, 2, 6), u = g.attributes.uv, v = g.attributes.position, up = [0.75, 0.25, -0.35][ring]; for (let m = 0; m < u.count; m++) { const t = u.getY(m), e = u.getX(m) - 0.5; v.setXYZ(m, e * 1.15, Math.sin(t * 1.5) * up * 1.5 - t * t * (1.25 - up * 0.3) - Math.abs(e) * 0.42, 0.1 + t * (2.5 - ring * 0.25)); } g.rotateY(q * 0.571 + ring * 0.19 + rnd() * 0.2); g.translate(px(1), H + 0.05, -py(1)); leafAt(g, px(1), py(1), H + 1.5, [1, 0.8, 0.58][ring] * (0.85 + rnd() * 0.3), 'frond'); }
      for (let q = 0; q < 4; q++) { const g = new THREE.SphereGeometry(0.17, 7, 6); g.scale(1, 1.7, 1); g.translate(px(1) + Math.cos(q * 1.6) * 0.34, H - 0.4, -py(1) + Math.sin(q * 1.6) * 0.34); add('plain', bake(arena, g, [0.5, 0.24, 0.07])); }
      for (let q = 0; q < 9; q++) { const c = new THREE.PlaneGeometry(0.6, 0.5), u = c.attributes.uv; for (let m = 0; m < 4; m++) u.setXY(m, 0.5 + u.getX(m) / 2, u.getY(m) / 2); c.rotateY(rnd() * 6); c.translate(x + (rnd() - 0.5) * 1.1, 0.2, -y + (rnd() - 0.5) * 1.1); leafAt(c, x + 0.4, y + 0.4, 0.4, 0.8, 'leaf'); }
    } else if (k === 'well') {
      const g = new THREE.CylinderGeometry(1.08, 1.14, 0.9, 28, 3, true), u = g.attributes.uv; for (let q = 0; q < u.count; q++) u.setXY(q, u.getX(q) * 3, u.getY(q) * 0.4); g.translate(x, 0.45, -y); add('adobe', bake(arena, g, [1.15, 1.05, 0.95])); const rim = new THREE.TorusGeometry(1, 0.13, 8, 28); rim.rotateX(Math.PI / 2); rim.translate(x, 0.9, -y); add('plaster', bake(arena, rim, [0.92, 0.88, 0.8])); const w = new THREE.CircleGeometry(0.95, 24); w.rotateX(-Math.PI / 2); w.translate(x, 0.52, -y); add('plain', bake(arena, w, [0.02, 0.035, 0.045]));
      for (const s of [-1, 1]) bar('wood', [x + s * 1.05, 0.7, y], [x + s * 0.8, 2.75, y], 0.08, [0.9, 0.72, 0.52]); bar('wood', [x - 1.1, 2.7, y], [x + 1.1, 2.7, y], 0.08, [0.9, 0.72, 0.52]); const pu = new THREE.TorusGeometry(0.2, 0.05, 6, 16); pu.translate(x, 2.42, -y); add('wood', bake(arena, pu, [0.8, 0.6, 0.42])); bar('plain', [x + 0.2, 2.4, y], [x + 0.2, 1.2, y], 0.018, [0.55, 0.45, 0.3]); const bk = new THREE.CylinderGeometry(0.17, 0.12, 0.3, 12); bk.translate(x + 0.2, 1.1, -y); add('wood', bake(arena, bk, [1.1, 0.85, 0.6]));
    } else if (k === 'tent') {
      // Tente nomade en laine sombre, rayée, posée sur des piquets.
      const hw = p.w / 2, hd = p.d / 2, C = i % 2 ? [[0.2, 0.13, 0.1], [0.62, 0.5, 0.36]] : [[0.36, 0.1, 0.07], [0.72, 0.58, 0.4]];
      for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(p.w, 1, 14, 6), v = g.attributes.position, u = g.attributes.uv; for (let q = 0; q < v.count; q++) { const t = u.getY(q), e = u.getX(q) * 2 - 1; v.setXYZ(q, e * hw, p.h * (0.32 + 0.68 * t) - Math.sin(t * Math.PI) * 0.14 - Math.abs(Math.sin(e * 3.1)) * 0.1 * (1 - t), s * hd * (1 - t)); } g.computeVertexNormals(); if (s < 0) { const m = g.attributes.normal; for (let q = 0; q < m.count; q++) m.setXYZ(q, m.getX(q), Math.abs(m.getY(q)), m.getZ(q)); } const nm = g.attributes.normal; for (let q = 0; q < nm.count; q++) nm.setXYZ(q, 0, 0.8, s * 0.6); g.translate(x, 0, -y); const b = bake(arena, g, [1, 1, 1]), col = b.attributes.color, uu = b.attributes.uv; for (let q = 0; q < col.count; q++) { const f = C[Math.floor(Math.min(0.999, uu.getY(q)) * 6) % 3 === 1 ? 1 : 0]; col.setXYZ(q, col.getX(q) * f[0], col.getY(q) * f[1], col.getZ(q) * f[2]); } add('plain', b); }
      for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(p.d, p.h * 0.94, 6, 4), v = g.attributes.position, u = g.attributes.uv; for (let q = 0; q < v.count; q++) v.setY(q, u.getY(q) * p.h * (0.32 + 0.64 * (1 - Math.abs(u.getX(q) * 2 - 1)))); g.rotateY(s * Math.PI / 2); g.translate(x + s * hw * 0.96, 0, -y); add('plain', bake(arena, g, C[0].map((q) => q * 0.8))); for (const q of [-1, 1]) { bar('plain', [x + s * hw, 0.72, y + q * hd], [x + s * (hw + 0.7), 0.02, y + q * (hd + 0.5)], 0.014, [0.6, 0.5, 0.36]); bar('wood', [x + s * hw, 0, y + q * hd], [x + s * hw, 0.8, y + q * hd], 0.035, [0.8, 0.6, 0.42]); } bar('wood', [x + s * hw * 0.98, 0, y], [x + s * hw * 0.98, p.h + 0.18, y], 0.05, [0.8, 0.6, 0.42]); }
      for (const s of [-1, 1]) box('plain', x, y + s * hd * 0.98, 0, p.w * 0.94, 0.7, 0.04, C[0].map((q) => q * 0.9));
    } else if (k === 'low') { const g = planar(new THREE.BoxGeometry(p.w, p.h, p.d, Math.ceil(p.w / 0.5), 2, Math.ceil(p.d / 0.5))), v = g.attributes.position; for (let q = 0; q < v.count; q++) if (v.getY(q) > 0.3) v.setY(q, v.getY(q) - 0.16 * noise(v.getX(q) * 1.7 + x, v.getZ(q) * 1.7 + y)); g.translate(x, p.h / 2, -y); add('adobe', bake(arena, g, [1, 0.88, 0.76])); }
    else if (k === 'basin') { for (const [a, b, w, d] of [[0, p.d / 2 - 0.15, p.w, 0.3], [0, -p.d / 2 + 0.15, p.w, 0.3], [p.w / 2 - 0.15, 0, 0.3, p.d - 0.6], [-p.w / 2 + 0.15, 0, 0.3, p.d - 0.6]]) box('plaster', x + a, y + b, 0, w, p.h, d, [0.9, 0.84, 0.74]); const g = new THREE.PlaneGeometry(p.w - 0.6, p.d - 0.6).rotateX(-Math.PI / 2); g.translate(x, 0.34, -y); group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x4d7f86, transparent: true, opacity: 0.94 }))); const s = new THREE.PlaneGeometry(p.w - 0.7, 0.5).rotateX(-Math.PI / 2); s.translate(x, 0.345, -(y - 0.4)); group.add(new THREE.Mesh(s, new THREE.MeshBasicMaterial({ color: 0xf0b27a, transparent: true, opacity: 0.35, depthWrite: false }))); }
    else if (k === 'basket') { const g = new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.34, 0.3], [0.32, 0.5], [0.28, 0.46]].map(([a, b]) => new THREE.Vector2(a, b)), 14); g.translate(x, 0, -y); add('wood', bake(arena, planar(g, 0.7), [1.5, 1.25, 0.8])); for (let q = 0; q < 14; q++) { const s = new THREE.SphereGeometry(0.075, 6, 5); s.translate(x + (rnd() - 0.5) * 0.4, 0.47 + rnd() * 0.07, -y + (rnd() - 0.5) * 0.4); add('plain', bake(arena, s, i % 2 ? [0.45, 0.2, 0.06] : [0.75, 0.16, 0.07])); } }
    else if (k === 'rugs') { for (let q = 0; q < 5; q++) { const g = new THREE.CylinderGeometry(0.13, 0.13, 1.55, 12); g.rotateZ(Math.PI / 2); g.translate(x, 0.13 + (q > 2 ? 0.23 : 0), -y + (q > 2 ? (q - 3.5) * 0.26 : (q - 1) * 0.26)); add('plain', bake(arena, g, CLOTHS[(q + i) % 4])); } card(i % 2 ? SHEET.rug0 : SHEET.rug1, 1.5, 2.2, x + 0.2, y - 1.6, 0.015, 0.1, [1, 1, 1], { flat: true, k: 'sheetF' }); }
    else if (k === 'fire') { for (let q = 0; q < 9; q++) { const a = q * 0.698, g = new THREE.DodecahedronGeometry(0.15 + rnd() * 0.05); g.translate(x + Math.cos(a) * 0.5, 0.1, -y + Math.sin(a) * 0.5); add('plain', bake(arena, g, [0.42, 0.38, 0.34])); } for (let q = 0; q < 6; q++) bar('wood', [x + Math.cos(q) * 0.4, 0.05, y + Math.sin(q) * 0.4], [x - Math.cos(q) * 0.08, 0.34, y - Math.sin(q) * 0.08], 0.045, [0.3, 0.24, 0.2]); }
    else if (k === 'jeep') {
      const c = [0.5, 0.46, 0.32], d = [0.07, 0.065, 0.06], put = (g, t) => { g.translate(x, 0, -y); add('plain', bake(arena, g, t)); }, bx = (w, h, l, a, h0, b) => { const g = new THREE.BoxGeometry(w, h, l, 2, 1, 3); g.translate(a, h0 + h / 2, b); return g; };
      put(bx(1.62, 0.62, 3.9, 0, 0.5, 0), c); put(bx(1.62, 0.12, 1.4, 0, 1.1, -1.2), c.map((v) => v * 1.05)); put(bx(1.5, 0.6, 1.95, 0, 1.12, 0.85), [0.05, 0.06, 0.065]); put(bx(1.56, 0.07, 2.1, 0, 1.72, 0.8), c); for (const s of [-1, 1]) { for (const z of [-0.18, 0.75, 1.82]) put(bx(0.08, 0.64, 0.09, s * 0.75, 1.1, z), c); for (const z of [-1.25, 1.2]) { const w = new THREE.CylinderGeometry(0.4, 0.4, 0.27, 18); w.rotateZ(Math.PI / 2); w.translate(s * 0.8, 0.4, z); put(w, d); const h = new THREE.CylinderGeometry(0.19, 0.19, 0.29, 12); h.rotateZ(Math.PI / 2); h.translate(s * 0.8, 0.4, z); put(h, [0.5, 0.48, 0.42]); put(bx(0.34, 0.08, 1, s * 0.8, 0.86, z), c.map((v) => v * 0.8)); } const l = new THREE.CylinderGeometry(0.12, 0.12, 0.05, 14); l.rotateX(Math.PI / 2); l.translate(s * 0.55, 0.88, -1.97); put(l, [1.1, 1.05, 0.85]); }
      put(bx(1.75, 0.16, 0.14, 0, 0.42, -2.02), d); put(bx(0.7, 0.4, 0.04, 0, 0.62, -1.96), d); for (let q = 0; q < 3; q++) put(bx(0.4 + rnd() * 0.3, 0.26, 0.5, (q - 1) * 0.45, 1.78, 0.7), [CLOTHS[0], [0.4, 0.34, 0.2], CLOTHS[3]][q]); const sp = new THREE.CylinderGeometry(0.36, 0.36, 0.22, 18); sp.rotateX(Math.PI / 2); sp.translate(0.2, 1, 2.05); put(sp, d);
    } else common(p, i);
  });

  // ---------- Toiles tendues, câbles de fanions, tapis au mur ----------
  const cloth = (x0, y0, x1, y1, h, w, c) => { const L = Math.hypot(x1 - x0, y1 - y0), g = new THREE.PlaneGeometry(L, w, 10, 4), v = g.attributes.position, u = g.attributes.uv; for (let q = 0; q < v.count; q++) { const a = u.getX(q), e = u.getY(q); v.setXYZ(q, v.getX(q), h - Math.sin(a * Math.PI) * 0.4 - Math.sin(e * Math.PI) * 0.18, v.getY(q)); } g.computeVertexNormals(); const n = g.attributes.normal; for (let q = 0; q < n.count; q++) n.setXYZ(q, 0, 1, 0); g.rotateY(Math.atan2(y1 - y0, x1 - x0)); g.translate((x0 + x1) / 2, 0, -(y0 + y1) / 2); add('plain', bake(arena, g, c)); };
  cloth(-17, -21, -13, -21, 4, 2.4, [0.8, 0.72, 0.56]); cloth(-17, -17.6, -13, -17.6, 3.9, 2, CLOTHS[0]); cloth(-15, 0.4, -10.6, 0.4, 3.8, 2.2, [0.75, 0.42, 0.16]); cloth(20.6, 15, 24.2, 15, 4, 2.6, [0.8, 0.72, 0.56]); cloth(16, -9.4, 20, -9.4, 3.9, 1.6, CLOTHS[0]);
  for (const s of [-1, 1]) bar('wood', [-10.6, 0, 0.4 + s], [-10.6, 3.8, 0.4 + s], 0.05, [0.8, 0.6, 0.42]);
  for (const [x, y, r, n] of [[10.72, -12.6, Math.PI / 2, 6], [10.72, -14.6, Math.PI / 2, 7], [17.4, -9.72, 0, 6], [-16.98, -10.6, Math.PI / 2, 7], [-14.98, -1.4, Math.PI / 2, 6]]) card(n, 1.25, 1.9, x, y, 1.6, r);
  // ---------- Traces ----------
  const mark = (n, w, x, y, r) => { const g = new THREE.PlaneGeometry(w, w), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, n / 2 + u.getX(i) / 2); g.rotateX(-Math.PI / 2); g.rotateY(r); g.translate(x, 0.013, -y); add('mark', bake(arena, g, [1, 1, 1])); };
  for (const [x, y] of [[1, -21.6], [-1.4, -15], [2, -8.8], [-3.4, 1.4], [18, -21], [15, -11.6], [22.6, -7], [8.6, 9], [-15, 5.6], [-8, 14], [5, 24.6], [11, 15], [23, 9.4], [-24, 15.6], [-10.6, 22]]) mark(0, 1.7 + rnd(), x, y, rnd() * 6);
  for (const [x, y, r] of [[0.4, -23, 0], [0.8, -17, 0.2], [0, -11, -0.2], [8, -18.6, 1.4], [3, 9, -0.4], [-3, 20, 0.5], [10, 23, 0.6], [-14.4, -7, 0.1], [22, -6.4, 1.5]]) mark(1, 2.6, x, y, r);

  // ---------- Lanternes en fer ----------
  const bulbs = [];
  for (const [x, y, nx, ny] of M.lamps) { const b = new THREE.CylinderGeometry(0.07, 0.09, 0.2, 6); b.translate(x, LAMP_H - 0.02, -y); bulbs.push(b); for (const q of [LAMP_H - 0.16, LAMP_H + 0.1]) { const c = new THREE.CylinderGeometry(q > LAMP_H ? 0.03 : 0.11, 0.12, 0.05, 6); c.translate(x, q, -y); add('plain', bake(arena, c, [0.1, 0.08, 0.06])); } bar('plain', [x, LAMP_H + 0.3, y], [x - nx * 0.4, LAMP_H + 0.3, y - ny * 0.4], 0.02, [0.1, 0.08, 0.06]); bar('plain', [x, LAMP_H + 0.1, y], [x, LAMP_H + 0.3, y], 0.012, [0.1, 0.08, 0.06]); }
  group.add(new THREE.Mesh(mergeGeometries(bulbs), new THREE.MeshBasicMaterial({ color: 0xffd08a })));

  // ---------- Assemblage ----------
  const both = { side: THREE.DoubleSide }, adobe = litMaterial({ map: rep(adobeTex()), ...both }), sheet = sheetTex(), sm = litMaterial({ map: sheet, ...both }), off = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  flush(group, { adobe, adobeT: adobe, sheet: sm, sheetT: sm, sheetF: litMaterial({ map: sheet, ...both, ...off }), plaster: litMaterial({ map: plaster, ...both }), stone: litMaterial({ map: adobe.map, ...both }), wood: litMaterial({ map: wood, ...both }), plain: litMaterial(both), leaf: litMaterial({ map: leafTex(), alphaTest: 0.4, ...both }), frond: litMaterial({ map: frondTex(), alphaTest: 0.3, ...both }), mark: litMaterial({ map: markTex(), transparent: true, depthWrite: false, ...off }) },
    (k, mesh) => { if (/T$/.test(k) || k === 'frond') mesh.userData.tall = true; if (k === 'mark') mesh.renderOrder = 1; });
  const sand = litMaterial({ map: rep(sandTex()) });
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) group.add(new THREE.Mesh(floorGeo(arena, -30 + 15 * i, -30 + 15 * j, -15 + 15 * i, -15 + 15 * j, [1, 0.96, 0.9], [0.7, 0.62, 0.5], 3.4), sand));

  // Zombies éclairés par le soleil (repère three.js : x, haut, −y).
  const light = { hemi: 1.15, sun: 2.4, color: 0xffc98a, dir: [DIR[0] * 10, DIR[2] * 10, -DIR[1] * 10], rim: 0.35, torch: 3, lamp: 2 };
  torch.value = 0.12;
  return { cull: culler(group), group, sky: skyTexture(), fog: new THREE.FogExp2(0xd29a6c, 0.0085), lamps: M.lamps.map(([x, y]) => ({ x, y, h: LAMP_H })), torch, light, far: 70 };
}
