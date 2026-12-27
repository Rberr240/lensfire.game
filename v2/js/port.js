// Décor du port de Tanger, de nuit : conteneurs, hangar, portique, quai, cargo et mer.
// Même principe que la médina (js/decor.js) : l'éclairage est calculé une fois, au chargement.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';
import { PORT as M, mapArena } from './maps.js';
import { createDecor, seeded, noise, patina, canvasTex } from './decor.js';

const FOG = 0x101b29, LAMP_H = 4.2, CH = 2.6; // CH : hauteur d'un conteneur
const { torch, litMaterial, lampScenes, wallGeo, floorGeo, bake, planar, boxAt, binner, culler } = createDecor(M, { LAMP_H, LAMP: [4.9, 3.5, 1.9], AMBIENT: [0.17, 0.23, 0.35], REACH: 14 });
const url = (f) => new URL(`../assets/maps/medina/${f}.jpg`, import.meta.url).href;

// ---------- Textures dessinées ----------
// Tôle ondulée : une onde tous les 25 cm, rouille et coulures.
const steelTex = (rust, waves) => canvasTex(512, 512, (x, W, H) => {
  const r = seeded(17 + waves); x.fillStyle = '#d5d5d5'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < waves; i++) {
    const w = W / waves, g = x.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    g.addColorStop(0, '#6d6d6d'); g.addColorStop(0.16, '#f4f4f4'); g.addColorStop(0.48, '#dedede'); g.addColorStop(0.64, '#7a7a7a'); g.addColorStop(0.95, '#a2a2a2'); g.addColorStop(1, '#6d6d6d'); x.fillStyle = g; x.fillRect(i * w, 0, w + 1, H);
  }
  for (let i = 0; i < 240; i++) { x.fillStyle = `rgba(${40 + r() * 40},${36 + r() * 30},30,${r() * 0.16})`; x.fillRect(r() * W, r() * H, 2 + r() * 5, 20 + r() * 120); }
  // Rouille : taches irrégulières, surtout en bas, qui coulent le long des ondes.
  for (let i = 0; i < rust; i++) {
    const a = r() * W, b = H - r() ** 1.7 * H, n = 5 + r() * 22, c = `${84 + r() * 44},${40 + r() * 16},${14 + r() * 8}`;
    for (let q = 0; q < n; q++) { x.fillStyle = `rgba(${c},${0.12 + r() * 0.4})`; x.beginPath(); x.ellipse(a + (r() - 0.5) * 34, b + (r() - 0.5) * 22, 0.6 + r() * 4.5, 0.6 + r() * 7, 0, 0, 7); x.fill(); }
    const g = x.createLinearGradient(0, b, 0, b + 90); g.addColorStop(0, `rgba(${c},.3)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(a - 5, b, 3 + r() * 9, 90);
  }
});
// Tôle soudée (coque, portique) : plaques de 1,2 m, rivets, coulures de rouille.
const plateTex = () => canvasTex(512, 512, (x, W, H) => {
  const r = seeded(63); x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, W, H);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const a = ((i + (j % 2) / 2) * W / 3) % W, l = 196 + r() * 44; x.fillStyle = `rgb(${l},${l},${l})`; x.fillRect(a, j * 128, W / 3, 128); if (a + W / 3 > W) x.fillRect(a - W, j * 128, W / 3, 128); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(a, j * 128, 2, 128); }
  for (let j = 0; j < 4; j++) { x.fillStyle = 'rgba(0,0,0,.34)'; x.fillRect(0, j * 128, W, 2.5); x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(0, j * 128 + 3, W, 1.5); x.fillStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i < W; i += 16) x.fillRect(i, j * 128 + 8, 3, 3); }
  for (let i = 0; i < 70; i++) { const a = r() * W, b = Math.floor(r() * 4) * 128, h = 30 + r() * 120, g = x.createLinearGradient(0, b, 0, b + h), c = r() < 0.6 ? '104,50,20' : '30,32,36'; g.addColorStop(0, `rgba(${c},${0.2 + r() * 0.4})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(a, b, 1 + r() * 9, h); }
});
// Portes de conteneur : deux battants, barres de fermeture, plaques.
const doorsTex = () => canvasTex(256, 256, (x, W, H) => {
  const r = seeded(9); x.fillStyle = '#c4c4c4'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.16)'; x.fillRect(0, 14 + i * 48, W, 24); }
  x.strokeStyle = '#3c3c3c'; x.lineWidth = 12; x.strokeRect(0, 0, W, H); x.fillStyle = '#262626'; x.fillRect(W / 2 - 3, 0, 6, H);
  for (const a of [44, 92, 164, 212]) { x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(a + 3, 8, 6, H - 16); x.fillStyle = '#f2f2f2'; x.fillRect(a, 8, 5, H - 16); x.fillStyle = '#4a4a4a'; for (const b of [22, 120, 226]) x.fillRect(a - 5, b, 16, 9); x.fillStyle = '#eee'; x.fillRect(a - 2, 146, 24, 5); }
  x.fillStyle = '#efefef'; x.fillRect(182, 36, 50, 34); x.fillStyle = '#333'; x.font = 'bold 11px monospace'; x.fillText('ZLJU 40', 185, 50); x.fillText('22G1', 185, 64);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(105,50,20,${r() * 0.5})`; x.beginPath(); x.ellipse(r() * W, H - r() * r() * H, 2 + r() * 9, 3 + r() * 22, 0, 0, 7); x.fill(); }
});
// Compagnies inventées, peintes au pochoir : 4 bandes.
const NAMES = ['ZELLIJ CARGO', 'BAB EL BAHR', 'NORD ATLAS', 'SALMA LINES'];
const nameTex = () => canvasTex(1024, 512, (x, W) => {
  const r = seeded(4); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 96px Arial, sans-serif';
  NAMES.forEach((n, i) => { x.fillStyle = '#f3f0e6'; x.fillText(n, W / 2, i * 128 + 66, W - 60); });
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.8})`; x.fillRect(r() * W, r() * 512, 1 + r() * 9, 1 + r() * 4); }
});
// Marquages, sang, papiers, huile, écritures : planche de 4 × 2.
const markTex = () => canvasTex(1024, 512, (x) => {
  const r = seeded(21), cell = (i, f) => { x.save(); x.translate((i % 4) * 256, Math.floor(i / 4) * 256); x.beginPath(); x.rect(0, 0, 256, 256); x.clip(); f(); x.restore(); };
  const wear = () => { x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(0,0,0,${r()})`; x.fillRect(r() * 256, r() * 256, 1 + r() * 10, 1 + r() * 8); } x.globalCompositeOperation = 'source-over'; };
  cell(0, () => { x.fillStyle = '#d9a514'; x.fillRect(0, 96, 256, 64); wear(); });
  cell(1, () => { x.fillStyle = '#d8d4c6'; for (let i = 0; i < 4; i++) x.fillRect(14 + i * 62, 12, 34, 232); wear(); });
  cell(2, () => { x.fillStyle = '#d9a514'; for (let i = -4; i < 9; i++) { x.beginPath(); x.moveTo(i * 44, 256); x.lineTo(i * 44 + 22, 256); x.lineTo(i * 44 + 128, 0); x.lineTo(i * 44 + 106, 0); x.fill(); } wear(); });
  cell(3, () => { x.fillStyle = '#d8d4c6'; x.font = '900 86px Arial'; x.textAlign = 'center'; x.fillText('STOP', 128, 156); wear(); });
  cell(4, () => { for (let i = 0; i < 60; i++) { const a = r() * 7, d = r() * r() * 108; x.fillStyle = `rgba(${58 + r() * 34},4,4,.6)`; x.beginPath(); x.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 4 + r() * 24, 4 + r() * 15, r() * 7, 0, 7); x.fill(); } });
  cell(5, () => { for (let i = 0; i < 10; i++) { x.save(); x.translate(36 + r() * 184, 36 + r() * 184); x.rotate(r() * 7); x.fillStyle = '#cfcaba'; x.fillRect(-15, -20, 30, 40); x.fillStyle = 'rgba(40,40,40,.5)'; for (let k = -13; k < 15; k += 6) x.fillRect(-10, k, 20, 2); x.restore(); } });
  cell(6, () => { for (let i = 0; i < 26; i++) { const a = r() * 7, d = r() * 60, g = x.createRadialGradient(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 46); g.addColorStop(0, 'rgba(8,9,12,.5)'); g.addColorStop(1, 'rgba(8,9,12,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); } });
  cell(7, () => { x.fillStyle = '#8c1410'; x.font = '900 52px Arial'; x.textAlign = 'center'; x.save(); x.translate(128, 128); x.rotate(-0.06); x.fillText('N’ENTREZ', 0, -22, 236); x.fillText('PAS', 0, 38); x.restore(); for (let i = 0; i < 9; i++) x.fillRect(40 + r() * 176, 150, 3, 20 + r() * 60); });
});
const fenceTex = () => canvasTex(128, 128, (x) => { x.strokeStyle = '#aab2b8'; x.lineWidth = 3.4; for (let i = -128; i < 256; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.moveTo(i + 128, 0); x.lineTo(i, 128); x.stroke(); } });
const officeTex = () => canvasTex(256, 128, (x) => {
  const r = seeded(3); x.fillStyle = '#20262a'; x.fillRect(0, 0, 256, 128); const g = x.createLinearGradient(0, 0, 256, 128); g.addColorStop(0, '#31424d'); g.addColorStop(1, '#0c1319'); x.fillStyle = g; x.fillRect(8, 8, 240, 112);
  for (let y = 10; y < 116; y += 7) { x.fillStyle = `rgba(190,200,200,${0.1 + r() * 0.14})`; x.fillRect(10, y, 236 * (r() < 0.2 ? 0.7 : 1), 4); } x.fillStyle = '#20262a'; x.fillRect(125, 0, 6, 128);
  x.strokeStyle = 'rgba(220,235,240,.6)'; x.lineWidth = 1.4; for (let i = 0; i < 9; i++) { const a = r() * 7; x.beginPath(); x.moveTo(190, 60); x.lineTo(190 + Math.cos(a) * 46, 60 + Math.sin(a) * 40); x.stroke(); }
});
const seaTex = () => canvasTex(512, 512, (x) => {
  const r = seeded(8); x.fillStyle = '#0a1622'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { const l = r(); x.fillStyle = l > 0.93 ? `rgba(190,205,225,${0.25 + r() * 0.4})` : `rgba(${20 + l * 40},${38 + l * 46},${58 + l * 56},.5)`; x.beginPath(); x.ellipse(r() * 512, r() * 512, 4 + r() * 22, 0.8 + r() * 1.6, 0, 0, 7); x.fill(); }
});
// Ciel du détroit : nuages, lune, collines et lumières de la ville au sud, phares au nord.
function skyTexture() {
  const r = seeded(41), t = canvasTex(2048, 1024, (x, W, H) => {
    const g = x.createLinearGradient(0, 0, 0, H * 0.52); g.addColorStop(0, '#050a14'); g.addColorStop(0.65, '#14233a'); g.addColorStop(1, '#2b3d52'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(230,238,255,${0.12 + r() * 0.6})`; const s = r() < 0.05 ? 2.4 : 1.2; x.fillRect(r() * W, r() * H * 0.4, s, s); }
    const mx = 1540, my = 300, halo = x.createRadialGradient(mx, my, 10, mx, my, 210); halo.addColorStop(0, 'rgba(215,228,255,.55)'); halo.addColorStop(1, 'rgba(210,225,255,0)'); x.fillStyle = halo; x.fillRect(mx - 210, my - 210, 420, 420);
    x.fillStyle = '#eef2fb'; x.beginPath(); x.arc(mx, my, 22, 0, 7); x.fill();
    for (let i = 0; i < 90; i++) { const a = r() * W, b = 250 + r() * 210, s = 60 + r() * 150, c = x.createRadialGradient(a, b, 4, a, b, s); c.addColorStop(0, `rgba(${70 + r() * 30},${88 + r() * 30},112,.13)`); c.addColorStop(1, 'rgba(70,88,112,0)'); x.fillStyle = c; x.save(); x.translate(0, b * 0.72); x.scale(1, 0.28); x.beginPath(); x.arc(a, b, s, 0, 7); x.fill(); x.restore(); }
    // three.js place le nord (−z) au quart de l'image ; la ville occupe le côté opposé.
    const land = (u) => Math.max(0, Math.cos((u - 0.75) * Math.PI * 2) + 0.35);
    x.fillStyle = '#0b141f'; x.beginPath(); x.moveTo(0, H * 0.5);
    const ridge = (i) => H * 0.5 - land(i / W) * (46 + 62 * noise(i / 150, 3) + 18 * noise(i / 38, 7)); for (let i = 0; i <= W; i += 4) x.lineTo(i, ridge(i)); x.lineTo(W, H * 0.5); x.fill();
    for (let i = 0; i < 1500; i++) { const a = r() * W, k = land(a / W); if (r() > k) continue; const top = ridge(a), b = top + (H * 0.5 - top) * (0.15 + 0.85 * Math.sqrt(r())); x.fillStyle = r() < 0.75 ? `rgba(255,${180 + r() * 50},${90 + r() * 60},${0.35 + r() * 0.6})` : 'rgba(220,235,255,.7)'; const s = r() < 0.1 ? 2.8 : 1.5; x.fillRect(a, b, s, s); }
    for (const m of [1400, 1625, 1290]) { const y = ridge(m) + 6; x.fillStyle = '#0b141f'; x.fillRect(m, y - 74, 17, 80); x.fillRect(m + 5, y - 92, 7, 20); x.fillStyle = '#ffd27e'; x.fillRect(m + 5, y - 66, 7, 8); x.fillStyle = '#7dffa0'; x.fillRect(m + 7, y - 96, 3, 4); }
    x.fillStyle = '#101b29'; x.fillRect(0, H * 0.5, W, H);
  });
  t.mapping = THREE.EquirectangularReflectionMapping; return t;
}

// Couleurs de peinture des conteneurs.
const PAINT = [[0.62, 0.13, 0.08], [0.09, 0.2, 0.42], [0.1, 0.36, 0.3], [0.8, 0.36, 0.07], [0.55, 0.56, 0.55], [0.3, 0.08, 0.1], [0.14, 0.42, 0.55], [0.72, 0.6, 0.2]];

let cache = null;
export function build() { cache ||= make(); return cache; }

async function make() {
  const loader = new THREE.TextureLoader();
  const load = async (f) => { const t = await loader.loadAsync(url(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const [plaster, wood] = await Promise.all(['plaster', 'wood'].map(load));
  const arena = mapArena('port'), rnd = seeded(23), group = new THREE.Group(); arena.near = lampScenes(arena);
  const { add, flush } = binner(8, 8), rep = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  // Panneau texturé : partie [u0, v0, u1, v1] de l'image, tourné de r autour de la verticale.
  const card = (k, w, h, [u0, v0, u1, v1], x, y, h0, r, tint = [1, 1, 1], flat = false) => {
    const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / 1.5), Math.ceil(h / 1.5)), u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u0 + (u1 - u0) * u.getX(i), v0 + (v1 - v0) * u.getY(i));
    if (flat) g.rotateX(-Math.PI / 2); g.rotateY(r); g.translate(x, h0, -y); add(k, bake(arena, g, tint));
  };
  const mark = (n, w, h, x, y, r = 0, tint = [1, 1, 1]) => card('mark', w, h, [(n % 4) / 4, n < 4 ? 0.5 : 0, (n % 4) / 4 + 0.25, n < 4 ? 1 : 0.5], x, y, 0.014, r, tint, true);
  const box = (k, x, y, h0, w, h, d, tint, r = 0) => add(k, bake(arena, k.startsWith('plain') ? boxAt(x, y, h0, w, h, d, r) : planar(boxAt(x, y, h0, w, h, d, r)), tint));
  // Barre entre deux points (x, h, y) : charpentes, garde-corps.
  const bar = (k, a, b, t, tint) => {
    const A = new THREE.Vector3(a[0], a[1], -a[2]), B = new THREE.Vector3(b[0], b[1], -b[2]), g = new THREE.BoxGeometry(t, A.distanceTo(B), t);
    if (k.startsWith('plate')) planar(g); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); g.translate(...A.add(B).multiplyScalar(0.5).toArray()); add(k, bake(arena, g, tint));
  };

  // ---------- Conteneurs ----------
  // Un conteneur [x0, y0, x1, y1] posé à la hauteur h ; on ne dessine que les côtés visibles.
  const container = (x0, y0, x1, y1, h, paint, tall, sides, top) => {
    const steel = tall ? 'steelT' : 'steel', doors = tall ? 'doorsT' : 'doors', frame = tall ? 'plainT' : 'plain', dark = paint.map((v) => v * 0.62), ew = x1 - x0 > y1 - y0;
    for (const [nx, ny] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      if (!sides(nx, ny)) continue;
      const end = ew ? nx !== 0 : ny !== 0, r = Math.atan2(nx, -ny), a = nx ? [nx > 0 ? x1 : x0, y0] : [x0, ny > 0 ? y1 : y0], b = nx ? [nx > 0 ? x1 : x0, y1] : [x1, ny > 0 ? y1 : y0];
      const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]), closed = end && (nx + ny > 0) === (x0 * 7 + y0 * 3 + h > 0);
      if (closed) card(doors, L - 0.1, CH - 0.1, [0, 0, 1, 1], cx + nx * 0.005, cy + ny * 0.005, h + CH / 2, r, paint);
      else {
        add(steel, wallGeo(arena, a[0], a[1], b[0], b[1], h, h + CH, nx, ny, paint, 2.4));
        if (!end && L > 9 && rnd() < 0.62) { const n = Math.floor(rnd() * 4); card(tall ? 'nameT' : 'name', 6.2, 0.78, [0, 1 - (n + 1) / 4, 1, 1 - n / 4], cx + nx * 0.035, cy + ny * 0.035, h + 1.66, r, [0.9, 0.9, 0.9]); }
      }
      // Cadre : longerons et montants d'angle.
      for (const q of [0.07, CH - 0.07]) box(frame, cx + nx * 0.02, cy + ny * 0.02, h + q - 0.07, nx ? 0.1 : L, 0.14, nx ? L : 0.1, dark);
      for (const [px, py] of [a, b]) box(frame, px + nx * 0.012 + (nx ? 0 : px < cx ? 0.07 : -0.07), py + ny * 0.012 + (nx ? (py < cy ? 0.07 : -0.07) : 0), h, 0.14, CH, 0.14, dark);
    }
    if (top) add(steel, bake(arena, planar(boxAt((x0 + x1) / 2, (y0 + y1) / 2, h + CH - 0.03, x1 - x0, 0.04, y1 - y0)), paint));
  };
  const stack = ([x0, y0, x1, y1, , n]) => {
    const ew = x1 - x0 > y1 - y0, wide = Math.max(1, Math.round((ew ? y1 - y0 : x1 - x0) / 2.45));
    for (let l = 0; l < n; l++) for (let i = 0; i < wide; i++) {
      const s = (ew ? y1 - y0 : x1 - x0) / wide, q = (ew ? y0 : x0) + s * i, shift = l ? (rnd() - 0.5) * 0.16 : 0, bx = ew ? [x0 + shift, q, x1 + shift, q + s] : [q, y0 + shift, q + s, y1 + shift];
      container(...bx, l * CH, PAINT[Math.floor(rnd() * PAINT.length)], l > 1, (nx, ny) => { const k = ew ? ny : nx; return !k || (k < 0 ? i === 0 : i === wide - 1); }, l === n - 1);
    }
  };
  M.blocks.filter((b) => b[4] === 'c').forEach(stack);

  // ---------- Bureau de la douane ----------
  const CREAM = [0.92, 0.86, 0.72], GREEN = [0.16, 0.36, 0.26];
  for (const [x0, y0, x1, y1, k, Hh] of M.blocks) if (k === 'o') {
    for (const [a, b, c, d, nx, ny] of [[x0, y0, x1, y0, 0, -1], [x1, y0, x1, y1, 1, 0], [x1, y1, x0, y1, 0, 1], [x0, y1, x0, y0, -1, 0]]) {
      add('plaster', wallGeo(arena, a, b, c, d, 0, 1.1, nx, ny, GREEN, 2.6)); add('plaster', wallGeo(arena, a, b, c, d, 1.1, Hh, nx, ny, CREAM, 2.6));
      const L = Math.hypot(c - a, d - b), r = Math.atan2(nx, -ny);
      for (let s = 1.7; s < L - 1; s += 2.6) { const px = a + (c - a) * s / L, py = b + (d - b) * s / L, door = Math.abs(s - 6.9) < 0.2 && nx === 0; if (door) { card('doors', 1.5, 2.3, [0, 0, 1, 1], px + nx * 0.03, py + ny * 0.03, 1.15, r, [0.4, 0.55, 0.6]); } else { card('office', 1.7, 1.1, [0, 0, 1, 1], px + nx * 0.03, py + ny * 0.03, 1.85, r); box('plain', px + nx * 0.08, py + ny * 0.08, 1.2, nx ? 0.18 : 1.9, 0.08, nx ? 1.9 : 0.18, [0.6, 0.58, 0.52]); } card(rnd() < 0.3 ? 'officeLit' : 'office', 1.7, 1.1, [0, 0, 1, 1], px + nx * 0.03, py + ny * 0.03, 4.15, r); }
      box('plain', (a + c) / 2 + nx * 0.2, (b + d) / 2 + ny * 0.2, Hh - 0.12, nx ? 0.6 : L + 0.8, 0.26, nx ? L + 0.8 : 0.6, [0.62, 0.58, 0.5]); box('plain', (a + c) / 2 + nx * 0.16, (b + d) / 2 + ny * 0.16, 2.95, nx ? 0.4 : L + 0.5, 0.14, nx ? L + 0.5 : 0.4, [0.55, 0.5, 0.42]);
    }
  } else if (k === 't') {
    // Cuve de carburant : le cylindre remplit le carré.
    const R = (x1 - x0) / 2 * 1.08, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, g = new THREE.CylinderGeometry(R, R, Hh, 40, 12, true); g.translate(cx, Hh / 2, -cy); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 7, u.getY(i) * 2.6); add('plaster', bake(arena, g, [0.82, 0.82, 0.78]));
    for (const h of [1.6, 3.2, 4.8, 6.3]) { const t = new THREE.TorusGeometry(R + 0.01, 0.045, 5, 40); t.rotateX(Math.PI / 2); t.translate(cx, h, -cy); add('plain', bake(arena, t, [0.4, 0.4, 0.38])); }
    const top = new THREE.ConeGeometry(R, 0.6, 40); top.translate(cx, Hh + 0.3, -cy); add('plain', bake(arena, top, [0.5, 0.5, 0.48]));
    for (let q = 0; q < 26; q++) { const a = q * 0.075 + 4.4; box('plain', cx + Math.cos(a) * (R + 0.3), cy + Math.sin(a) * (R + 0.3), 0.24 + q * 0.24, 0.62, 0.05, 0.3, [0.75, 0.6, 0.12], a); }
  }

  // ---------- Hangar : tôle, portes ouvertes, charpente ----------
  const T = M.hall, HH = 7, OUT = [0.36, 0.5, 0.56], IN = [0.6, 0.62, 0.6];
  for (const [x0, y0, x1, y1, k] of M.blocks) if (k === 'h') {
    for (const [a, b, c, d, nx, ny] of [[x0, y0, x1, y0, 0, -1], [x1, y0, x1, y1, 1, 0], [x1, y1, x0, y1, 0, 1], [x0, y1, x0, y0, -1, 0]]) {
      const mx = (a + c) / 2 + nx, my = (b + d) / 2 + ny, inside = mx > T.x0 && mx < T.x1 && my > T.y0 && my < T.y1, L = Math.hypot(c - a, d - b);
      add('plaster', wallGeo(arena, a, b, c, d, 0, 1.2, nx, ny, [0.6, 0.58, 0.54], 2.6)); add('steel', wallGeo(arena, a, b, c, d, 1.2, HH, nx, ny, inside ? IN : OUT, 2.4));
      if (L < 1) box('plain', (a + c) / 2 + nx * 0.03, (b + d) / 2 + ny * 0.03, 0, nx ? 0.08 : 0.66, 3.2, nx ? 0.66 : 0.08, [0.85, 0.62, 0.08]);
    }
  }
  // Linteaux au-dessus des quatre ouvertures, avec le rideau à moitié enroulé.
  for (const [x0, y0, x1, y1] of [[12, -28, 17, -27.4], [20, -12.6, 24.5, -12], [8, -22, 8.6, -17.5], [27.4, -19, 28, -15]]) {
    const ew = x1 - x0 > 1; for (const s of [-1, 1]) add('steel', ew ? wallGeo(arena, x0, s < 0 ? y0 : y1, x1, s < 0 ? y0 : y1, 3.6, HH, 0, s, OUT, 2.4) : wallGeo(arena, s < 0 ? x0 : x1, y0, s < 0 ? x0 : x1, y1, 3.6, HH, s, 0, OUT, 2.4));
    box('plain', (x0 + x1) / 2, (y0 + y1) / 2, 3.3, ew ? x1 - x0 : 0.7, 0.34, ew ? 0.7 : y1 - y0, [0.85, 0.62, 0.08]);
  }
  for (let y = T.y0; y < T.y1 - 1; y += 4) { // toit en morceaux, quelques plaques translucides
    for (const s of [0, 1]) { const g = new THREE.BoxGeometry(10.4, 0.07, 4, 10, 1, 4); planar(g); g.rotateZ(s ? -0.13 : 0.13); g.translate(T.x0 + 5 + s * 10, HH + 0.68, -(y + 2)); add('steel', bake(arena, g, [0.42, 0.44, 0.44])); }
    if (y > T.y0) { for (const s of [0, 1]) bar('plain', [T.x0 + s * 20, HH - 0.3, y], [18, HH + 1, y], 0.18, [0.5, 0.2, 0.12]); bar('plain', [T.x0, HH - 0.3, y], [T.x1, HH - 0.3, y], 0.16, [0.5, 0.2, 0.12]); for (let q = 1; q < 6; q++) bar('plain', [T.x0 + q * 3.33, HH - 0.3, y], [T.x0 + q * 3.33, HH - 0.3 + 1.3 * (1 - Math.abs(q - 3) / 3) + 0.05, y], 0.09, [0.5, 0.2, 0.12]); }
  }

  // ---------- Pourtour : mur de la douane au sud, clôtures et conteneurs à l'est et à l'ouest ----------
  const X = M.w / 2, Y = M.d / 2;
  for (const [a, b] of [[-X, -5], [5, X]]) { add('plaster', wallGeo(arena, a, -Y, b, -Y, 0, 3.2, 0, 1, [0.72, 0.68, 0.6], 2.6)); for (let q = 0; q < 3; q++) bar('plain', [a, 3.4 + q * 0.2, -Y], [b, 3.4 + q * 0.2, -Y], 0.025, [0.3, 0.3, 0.3]); for (let s = a; s <= b; s += 3) box('plain', s, -Y, 3.1, 0.08, 0.9, 0.08, [0.3, 0.3, 0.3]); }
  // Portail fermé, avec le nom du port.
  card('fence', 10, 3, [0, 0, 8, 2.4], 0, -Y, 1.5, Math.PI, [0.8, 0.85, 0.9]); for (const q of [-5, 0, 5]) box('plain', q, -Y, 0, 0.3, 4.4, 0.3, [0.75, 0.55, 0.08]); box('plain', 0, -Y, 4.4, 10.6, 1.1, 0.3, [0.06, 0.16, 0.26]); card('sign', 9, 1, [0, 0, 1, 1], 0, -Y + 0.17, 4.95, Math.PI);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const y0 = -Y + 0.4 + i * 10.6, x0 = s > 0 ? X : -X - 2.44, n = 2 + ((i * 3 + (s > 0 ? 1 : 0)) % 2);
    if (i === 4) continue; for (let l = 0; l < n; l++) container(x0, y0, x0 + 2.44, Math.min(Y, y0 + 10.4), l * CH, PAINT[Math.floor(rnd() * 8)], l > 1, (nx, ny) => nx === -s || (ny && l === n - 1), l === n - 1);
  }
  for (const s of [-1, 1]) { card('fence', 21.4, 3, [0, 0, 17, 2.4], s * X, Y - 10.7, 1.5, s * Math.PI / 2, [0.8, 0.85, 0.9]); for (let y = Y - 21.3; y <= Y; y += 3.5) box('plain', s * X, y, 0, 0.1, 3.2, 0.1, [0.5, 0.52, 0.54]); }

  // ---------- Portique ----------
  const C = M.crane, RED = [0.72, 0.16, 0.08], cx = (C.x0 + C.x1) / 2, bigK = 'plateT';
  for (const [x0, y0, x1, y1, k, Hh] of M.blocks) if (k === 'g') { const x = (x0 + x1) / 2, y = (y0 + y1) / 2; box('plate', x, y, 0.7, 0.95, 4.6, 0.95, RED); box(bigK, x, y, 5.3, 0.95, Hh - 5.3, 0.95, RED); box('plain', x, y, 0, 1.2, 0.7, 1.9, [0.12, 0.12, 0.13]); for (let q = 0; q < 6; q++) box('plain', x, y, 0.75 + q * 0.42, 0.97, 0.2, 0.97, q % 2 ? [0.08, 0.08, 0.08] : [0.85, 0.62, 0.08]); }
  for (const x of [C.x0 + 0.6, C.x1 - 0.6]) { bar(bigK, [x, 7, C.y0], [x, 7, C.y1], 0.8, RED); bar(bigK, [x, 7, C.y0], [x, 19, C.y1], 0.4, RED); bar(bigK, [x, 19, C.y0], [x, 19, C.y1], 0.7, RED); bar(bigK, [x, 20, C.y1 - 0.6], [cx, 28, C.y1 - 3], 0.45, RED); }
  for (const y of [C.y0 + 0.6, C.y1 - 0.6]) for (const h of [12, 19.6]) bar(bigK, [C.x0, h, y], [C.x1, h, y], 0.7, RED);
  for (const x of [cx - 1.6, cx + 1.6]) { bar(bigK, [x, 20.4, 6], [x, 20.4, 58], 0.6, RED); bar(bigK, [cx, 28, C.y1 - 3], [x, 20.7, 54], 0.14, [0.3, 0.3, 0.32]); bar(bigK, [cx, 28, C.y1 - 3], [x, 20.7, 8], 0.14, [0.3, 0.3, 0.32]); } for (let y = 7; y < 58; y += 3) bar(bigK, [cx - 1.6, 20.4, y], [cx + 1.6, 20.4, y + 1.5], 0.16, RED);
  box(bigK, cx, 25, 17.6, 2.2, 2.3, 2.4, [0.8, 0.8, 0.76]); box(bigK, cx, 14, 20.8, 5, 3, 6, [0.72, 0.72, 0.68]);
  // Conteneur suspendu au-dessus du quai.
  for (const [a, b] of [[-2.6, -1], [2.6, -1], [-2.6, 1], [2.6, 1]]) bar(bigK, [cx + a, 11.4, 24.4 + b], [cx + a * 0.4, 20, 24.4 + b], 0.05, [0.1, 0.1, 0.1]);
  container(cx - 6.1, 23.2, cx + 6.1, 25.64, 8.6, PAINT[3], true, () => true, true); { const g = new THREE.PlaneGeometry(12.2, 2.44); g.rotateX(Math.PI / 2); g.translate(cx, 8.6, -24.42); add('plainT', bake(arena, g, PAINT[3].map((v) => v * 0.5))); }

  // ---------- Quai : bordure, rails, garde-corps ----------
  box('plain', 0, Y - 0.35, 0, M.w, 0.24, 0.6, [0.8, 0.58, 0.08]); for (const y of [19, 29]) for (const q of [-0.1, 0.1]) box('plain', 0, y + q, 0, M.w, 0.022, 0.05, [0.32, 0.3, 0.3]);
  mark(2, 6, 3, cx, 26.4); mark(2, 6, 3, cx, 21.4);
  for (let y = -30; y < 17; y += 4.4) mark(0, 2.6, 0.7, 1.7, y, Math.PI / 2); for (let x = -29; x < 30; x += 4.6) { mark(0, 2.6, 0.7, x, 16.8); if (x < 6) mark(0, 2.6, 0.7, x, -9.6 + 0.2); }
  mark(1, 4.2, 3, 0, -21.4); mark(3, 2.6, 2.6, -1.3, -26.6); mark(1, 4, 3, 5.6, -19.8, Math.PI / 2);
  for (const [x, y] of [[0.7, -27.6], [-1.8, -18.4], [6.4, -9.6], [-14.2, -4.4], [17.6, 0], [1.2, 9.6], [-13.8, 13], [14.8, -21.4], [22.4, -17.4], [-6, 21.8], [4.8, 27], [24, 23], [-22, 16.6], [30, -14], [-30.2, -20]]) mark(4, 1.8 + rnd(), 1.8 + rnd(), x, y, rnd() * 6);
  for (const [x, y] of [[-3, -28.4], [2.8, -19], [18, -24], [10, -20], [-14, 3], [10.6, -1.6], [1.6, 15.4], [-12, 26], [14, 23]]) mark(5, 2.4, 2.4, x, y, rnd() * 6);
  for (let i = 0; i < 26; i++) mark(6, 1.6 + rnd() * 2.6, 1.6 + rnd() * 2.6, (rnd() - 0.5) * 60, (rnd() - 0.5) * 60, rnd() * 6);
  card('mark', 2.4, 2.4, [0.75, 0, 1, 0.5], 8 - 0.04, -14.8, 2, -Math.PI / 2);

  // ---------- Objets ----------
  const cyl = (k, x, y, h0, r0, r1, h, n, tint, uv) => { const g = new THREE.CylinderGeometry(r1, r0, h, n, 2); if (uv) for (let i = 0, u = g.attributes.uv; i < u.count; i++) u.setXY(i, u.getX(i) * uv, u.getY(i) * h / 2.4); g.translate(x, h0 + h / 2, -y); add(k, bake(arena, g, tint)); };
  const wheel = (x, y, r, w, ew) => { const g = new THREE.CylinderGeometry(r, r, w, 18); if (ew) g.rotateX(Math.PI / 2); else g.rotateZ(Math.PI / 2); g.translate(x, r, -y); add('plain', bake(arena, g, [0.05, 0.05, 0.055])); const h = new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.03, 12); if (ew) h.rotateX(Math.PI / 2); else h.rotateZ(Math.PI / 2); h.translate(x, r, -y); add('plain', bake(arena, h, [0.42, 0.42, 0.44])); };
  M.props.forEach((p, i) => {
    const { x, y, k } = p, ew = p.w >= p.d;
    if (k === 'crate') { box('wood', x, y, 0, p.w, p.h, p.d, [1.3, 1.1, 0.85]); for (const s of [-1, 1]) { box('wood', x + s * (p.w / 2 - 0.05), y, 0, 0.12, p.h + 0.03, p.d + 0.04, [1, 0.8, 0.6]); } }
    else if (k === 'pallet') {
      for (const q of [-0.5, 0, 0.5]) box('wood', x + q, y, 0, 0.1, 0.12, 1.2, [1, 0.8, 0.58]); box('wood', x, y, 0.12, 1.2, 0.04, 1.2, [1.2, 1, 0.75]);
      const c = [[0.62, 0.45, 0.28], [0.75, 0.76, 0.78], [0.5, 0.36, 0.22], [0.24, 0.36, 0.42]][i % 4]; for (let q = 0; q < 8; q++) { const a = q % 2 ? 0.27 : -0.27, b = q % 4 > 1 ? 0.27 : -0.27; if (q === 7 && i % 3 === 0) continue; box('plain', x + a, y + b, 0.16 + Math.floor(q / 4) * 0.48, 0.52, 0.47, 0.52, c.map((v) => v * (0.85 + rnd() * 0.3)), (rnd() - 0.5) * 0.08); } box('plain', x, y, 0.4, 1.09, 0.05, 1.09, [0.12, 0.12, 0.12]);
    } else if (k === 'drum') { const c = [[0.1, 0.26, 0.46], [0.62, 0.12, 0.07], [0.66, 0.5, 0.08]][i % 3]; cyl('steel', x, y, 0, 0.29, 0.29, 0.88, 20, c, 0.2); for (const h of [0.02, 0.3, 0.58, 0.85]) cyl('plain', x, y, h, 0.305, 0.305, 0.035, 20, c.map((v) => v * 0.7)); }
    else if (k === 'reel') { for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.84, 0.84, 0.1, 26); planar(g.rotateZ(Math.PI / 2), 1.6); g.translate(x + s * 0.48, 0.85, -y); add('wood', bake(arena, g, [1.1, 0.88, 0.65])); } const g = new THREE.CylinderGeometry(0.6, 0.6, 0.88, 24, 12); g.rotateZ(Math.PI / 2); g.translate(x, 0.85, -y); add('plain', bake(arena, g, [0.09, 0.09, 0.1])); }
    else if (k === 'jersey') { const s = new THREE.Shape([[-0.27, 0], [0.27, 0], [0.27, 0.1], [0.12, 0.4], [0.09, 0.88], [-0.09, 0.88], [-0.12, 0.4], [-0.27, 0.1]].map(([a, b]) => new THREE.Vector2(a, b))), g = new THREE.ExtrudeGeometry(s, { depth: 2, bevelEnabled: false, steps: 4 }); g.translate(0, 0, -1); if (ew) g.rotateY(Math.PI / 2); g.translate(x, 0, -y); for (let q = 0, u = g.attributes.uv; q < u.count; q++) u.setXY(q, u.getX(q) / 2, u.getY(q) / 2); add('plaster', bake(arena, g, i % 2 ? [0.8, 0.78, 0.74] : [0.86, 0.36, 0.26])); }
    else if (k === 'tires') for (let q = 0; q < 4; q++) { const g = new THREE.TorusGeometry(0.36, 0.13, 8, 20); g.rotateX(Math.PI / 2); g.translate(x + (rnd() - 0.5) * 0.12, 0.13 + q * 0.21, -y + (rnd() - 0.5) * 0.12); add('plain', bake(arena, g, [0.055, 0.055, 0.06])); }
    else if (k === 'bollard') { cyl('plain', x, y, 0, 0.24, 0.17, 0.42, 16, [0.09, 0.09, 0.1]); cyl('plain', x, y, 0.4, 0.27, 0.27, 0.16, 16, [0.7, 0.5, 0.07]); bar('plain', [x, 0.36, y], [x + 1.6, 0.9, Y + 4.4], 0.07, [0.4, 0.34, 0.22]); }
    else if (k === 'mast') { cyl('plaster', x, y, 0, 0.22, 0.2, 0.7, 10, [0.7, 0.66, 0.6], 1); cyl('plain', x, y, 0.7, 0.075, 0.055, 4.4, 8, [0.4, 0.42, 0.44]); bar('plain', [x, 4.6, y], [x, 4.6, y + 0.5], 0.06, [0.4, 0.42, 0.44]); }
    else if (k === 'rubble') for (let q = 0; q < 22; q++) { const a = 0.12 + rnd() * 0.24, g = new THREE.BoxGeometry(a * 1.4, a * 0.8, a); g.rotateX(rnd() * 3); g.rotateY(rnd() * 3); const f = Math.sqrt(rnd()), th = rnd() * 6.3; g.translate(x + Math.cos(th) * f * 0.8, 0.06 + (1 - f) * 0.35, -y + Math.sin(th) * f * 0.6); add('plaster', bake(arena, planar(g), [0.7, 0.67, 0.62])); }
    else if (k === 'fork') {
      const c = [0.85, 0.56, 0.05], d = [0.08, 0.08, 0.09]; box('plain', x, y - 0.35, 0.34, 1.05, 0.5, 1.5, c); box('plain', x, y - 0.95, 0.4, 1.05, 0.85, 0.42, d); box('plain', x, y - 0.35, 0.84, 0.5, 0.14, 0.5, d); box('plain', x, y - 0.62, 0.95, 0.5, 0.5, 0.1, d); box('plain', x, y - 0.35, 2.02, 1.05, 0.06, 1.25, d);
      for (const s of [-1, 1]) { bar('plain', [x + s * 0.48, 0.8, y + 0.32], [x + s * 0.48, 2.02, y + 0.18], 0.07, d); bar('plain', [x + s * 0.48, 1.2, y - 1.05], [x + s * 0.48, 2.02, y - 0.9], 0.07, d); bar('plain', [x + s * 0.3, 0.05, y + 0.5], [x + s * 0.3, 2.1, y + 0.5], 0.1, d); box('plain', x + s * 0.28, y + 0.95, 0.08, 0.12, 0.05, 0.95, [0.3, 0.3, 0.32]); wheel(x + s * 0.5, y + 0.2, 0.3, 0.2); wheel(x + s * 0.48, y - 0.85, 0.24, 0.17); }
      for (const h of [0.35, 0.7]) box('plain', x, y + 0.56, h, 0.85, 0.07, 0.06, d); bar('plain', [x, 0.9, y + 0.3], [x, 1.2, y + 0.05], 0.05, d);
    } else if (k === 'truck') {
      // Tracteur et remorque portant un conteneur, porte ouverte côté chauffeur.
      const c = i % 2 ? [0.7, 0.72, 0.74] : [0.55, 0.1, 0.07], d = [0.07, 0.07, 0.08], f = y + p.d / 2;
      box('plain', x, y, 0.72, 1, 0.24, p.d - 0.4, d); container(x - 1.2, y - p.d / 2 + 0.05, x + 1.2, f - 2.45, 0.96, PAINT[(i * 3) % 8], false, () => true, true);
      box('plain', x, f - 1.1, 0.62, 2.35, 1.25, 2, c); box('plain', x, f - 1.25, 1.87, 2.25, 1, 1.6, c); box('plain', x, f - 1.25, 2.87, 2, 0.2, 1.4, c); box('glass', x, f - 0.42, 1.92, 2, 0.8, 0.06, [1, 1, 1]); for (const s of [-1, 1]) { box('glass', x + s * 1.13, f - 1.05, 1.92, 0.04, 0.66, 0.9, [1, 1, 1]); box('plain', x + s * 1.24, f - 0.5, 1.8, 0.14, 0.45, 0.08, d); box('plain', x + s * 0.85, f - 0.08, 0.78, 0.36, 0.2, 0.06, [1.3, 1.25, 1.05]); for (const q of [f - 0.95, y - 1, y - 2.1, y - 3.2]) wheel(x + s * 0.98, q, 0.5, 0.3); }
      box('plain', x, f - 0.08, 0.4, 2.3, 0.3, 0.14, d); for (let q = 0; q < 4; q++) box('plain', x, f - 0.08, 1.06 + q * 0.16, 1.2, 0.07, 0.05, d);
    } else if (k === 'van') {
      const c = [0.78, 0.78, 0.74], put = (g, m, t) => { if (ew) g.rotateY(-Math.PI / 2); g.translate(x, 0, -y); add(m, bake(arena, g, t)); }, bx = (w, h, d, a, h0, b) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(a, h0 + h / 2, b); return g; };
      const s = new THREE.Shape([[-2.3, 0.35], [2.3, 0.35], [2.32, 1.05], [1.75, 1.22], [1.2, 1.98], [-2.25, 2.02]].map(([a, b]) => new THREE.Vector2(a, b))), g = new THREE.ExtrudeGeometry(s, { depth: 1.8, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); g.translate(0, 0, -0.9); g.rotateY(Math.PI / 2); put(g, 'plain', c);
      for (const q of [-1, 1]) { put(bx(0.03, 0.5, 0.8, q * 0.965, 1.25, -1), 'glass', [1, 1, 1]); put(bx(0.03, 0.12, 3.4, q * 0.965, 0.9, 0.4), 'plain', [0.1, 0.3, 0.6]); put(bx(0.3, 0.16, 0.06, q * 0.7, 0.72, -2.36), 'plain', [1.3, 1.25, 1]); put(bx(0.16, 0.3, 0.06, q * 0.8, 0.9, 2.36), 'plain', [0.7, 0.06, 0.04]); for (const z of [-1.5, 1.45]) { const w = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 18); w.rotateZ(Math.PI / 2); w.translate(q * 0.88, 0.34, z); put(w, 'plain', [0.05, 0.05, 0.055]); } }
      const gl = new THREE.BoxGeometry(1.66, 0.88, 0.04); gl.rotateX(-0.62); gl.translate(0, 1.6, -1.52); put(gl, 'glass', [1, 1, 1]); put(bx(0.9, 0.1, 0.26, 0, 2.05, -0.6), 'plain', [0.1, 0.2, 0.7]);
    }
  });

  // ---------- Lampes : projecteurs sur bras ----------
  const glowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 1, 32, 32, 32); g.addColorStop(0, 'rgba(255,240,205,1)'); g.addColorStop(0.18, 'rgba(255,205,130,.5)'); g.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }), bulbs = [];
  for (const [x, y, nx, ny] of M.lamps) {
    const b = new THREE.BoxGeometry(0.42, 0.06, 0.3); b.translate(x, LAMP_H - 0.02, -y); bulbs.push(b); box('plain', x, y, LAMP_H + 0.02, 0.5, 0.12, 0.38, [0.2, 0.21, 0.22]);
    if (nx || ny) box('plain', x - nx * 0.15, y - ny * 0.15, LAMP_H + 0.1, Math.abs(nx) * 0.36 + 0.05, 0.05, Math.abs(ny) * 0.36 + 0.05, [0.2, 0.21, 0.22]); else if (x > T.x0 && x < T.x1 && y < T.y1) bar('plain', [x, LAMP_H, y], [x, HH, y], 0.03, [0.15, 0.15, 0.15]);
    const s = new THREE.Sprite(glowMat); s.position.set(x, LAMP_H - 0.08, -y); s.scale.setScalar(2.4); group.add(s);
  }
  group.add(new THREE.Mesh(mergeGeometries(bulbs), new THREE.MeshBasicMaterial({ color: 0xffedc4, fog: false })));

  // ---------- Assemblage ----------
  const steel = litMaterial({ map: rep(steelTex(34, 10)), side: THREE.DoubleSide }), doors = litMaterial({ map: doorsTex() }), plain = litMaterial({ side: THREE.DoubleSide }), decal = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const plates = litMaterial({ map: rep(plateTex()) }), names = litMaterial({ map: nameTex(), ...decal }), office = officeTex();
  const sign = canvasTex(1024, 114, (x, W, H) => { x.fillStyle = '#0f2942'; x.fillRect(0, 0, W, H); x.fillStyle = '#efe9d6'; x.font = '900 74px Arial'; x.textAlign = 'center'; x.fillText('PORT DE TANGER  ·  ميناء طنجة', W / 2, 84, W - 40); });
  flush(group, { steel, steelT: steel, doors, doorsT: doors, plain, plainT: plain, plate: plates, plateT: plates, name: names, nameT: names, plaster: litMaterial({ map: plaster, side: THREE.DoubleSide }), wood: litMaterial({ map: wood }), mark: litMaterial({ map: markTex(), ...decal }), sign: litMaterial({ map: sign }),
    office: litMaterial({ map: office }), officeLit: new THREE.MeshBasicMaterial({ map: office, color: 0xffd9a0 }), glass: litMaterial({ color: 0x1c2a34 }), fence: litMaterial({ map: rep(fenceTex()), alphaTest: 0.4, side: THREE.DoubleSide }) },
  (k, mesh) => { if (/T$/.test(k)) mesh.userData.tall = true; if (k === 'mark' || k.startsWith('name')) mesh.renderOrder = 1; });
  const ground = litMaterial({ map: plaster });
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) group.add(new THREE.Mesh(floorGeo(arena, -32 + 16 * i, -32 + 16 * j, -16 + 16 * i, -16 + 16 * j, [0.52, 0.53, 0.55], [0.42, 0.42, 0.44], 5.2), ground));

  // ---------- Mer et cargo ----------
  const water = rep(seaTex()); water.repeat.set(16, 9);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(260, 130).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: water })); sea.position.set(0, -1.7, -(Y + 65)); sea.userData.tall = true; sea.onBeforeRender = () => { water.offset.y = (performance.now() / 60000) % 1; }; group.add(sea);
  const moonlit = (g, t) => { const n = g.attributes.normal, p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const l = (0.3 + 0.3 * Math.max(0, n.getZ(i) * 0.5 + n.getY(i) * 0.7) + 0.35 * Math.max(0, 1 - p.getY(i) / 9) * Math.max(0, n.getZ(i))) * patina(p.getX(i) + p.getZ(i), p.getY(i)); c.set([l * t[0], l * t[1], l * t[2] * 1.15], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('normal'); return g.index ? g.toNonIndexed() : g; };
  const ship = [], slab = (x, y, h0, w, h, d, t) => { const g = planar(new THREE.BoxGeometry(w, h, d, Math.ceil(w / 3), Math.ceil(h / 2), 1), 5); g.translate(x, h0 + h / 2, -y); ship.push(moonlit(g, t)); };
  const hull = (h0, h1, grow, t) => { const s = new THREE.Shape([[-46, -6.5], [28, -6.5], [38 + grow, -3], [43 + grow, 0], [38 + grow, 3], [28, 6.5], [-46, 6.5]].map(([a, b]) => new THREE.Vector2(a, b))), g = new THREE.ExtrudeGeometry(s, { depth: h1 - h0, bevelEnabled: false, steps: 3 }); for (let i = 0, u = g.attributes.uv, q = g.attributes.position; i < u.count; i++) u.setXY(i, (q.getX(i) + q.getY(i)) / 5, q.getZ(i) / 5); g.rotateX(-Math.PI / 2); g.translate(-4, h0, -(Y + 9.4)); ship.push(moonlit(g, t)); };
  hull(-1.8, 0.6, 0, [0.5, 0.1, 0.08]); hull(0.6, 7.4, 0.9, [0.1, 0.14, 0.2]); hull(7.4, 7.7, 1, [0.7, 0.7, 0.68]);
  for (let q = 0; q < 6; q++) { const n = 2 + ((q * 5) % 3); if (q === 2) continue; for (let l = 0; l < n; l++) for (let w = 0; w < 4; w++) slab(-22 + q * 9.2, Y + 5 + w * 2.6, 7.7 + l * 2.6, 8.8, 2.5, 2.5, PAINT[(q * 3 + l * 5 + w * 2) % 8].map((v) => v * 1.4)); }
  slab(-40, Y + 9.4, 7.7, 9, 12, 11, [0.85, 0.85, 0.82]); slab(-39.6, Y + 9.4, 19.7, 8, 2.6, 13, [0.8, 0.8, 0.78]); slab(-44, Y + 9.4, 19.7, 3, 5, 3.4, [0.55, 0.12, 0.08]);
  const shipMesh = new THREE.Mesh(mergeGeometries(ship), new THREE.MeshBasicMaterial({ map: plates.map, vertexColors: true })); shipMesh.userData.tall = true; group.add(shipMesh);
  const title = new THREE.Mesh(new THREE.PlaneGeometry(26, 2.6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.62, map: canvasTex(1024, 102, (x, W) => { x.fillStyle = '#e9e6da'; x.font = '900 92px Arial'; x.textAlign = 'center'; x.fillText('DÉTROIT EXPRESS', W / 2, 84, W - 20); }) })); title.position.set(8, 4.7, -(Y + 2.86)); title.userData.tall = true; group.add(title);
  const lights = []; for (let f = 0; f < 4; f++) for (let q = 0; q < 5; q++) if (rnd() < 0.6) { const g = new THREE.PlaneGeometry(0.7, 0.8); g.translate(-43.4 + q * 1.7, 9.6 + f * 2.7, -(Y + 3.88)); lights.push(g); }
  for (const [x, h, y] of [[-39, 24, Y + 9.4], [34, 13, Y + 9.4], [cx, 29, C.y1 - 3], [cx, 21.4, 57]]) { const g = new THREE.SphereGeometry(0.2, 8, 6).toNonIndexed(); g.translate(x, h, -y); lights.push(g); }
  const lit = new THREE.Mesh(mergeGeometries(lights.map((g) => (g.index ? g.toNonIndexed() : g))), new THREE.MeshBasicMaterial({ color: 0xffcf8a, fog: false })); lit.userData.tall = true; group.add(lit);

  return { cull: culler(group), group, sky: skyTexture(), fog: new THREE.FogExp2(FOG, 0.026), lamps: M.lamps.map(([x, y]) => ({ x, y, h: LAMP_H })), torch };
}
