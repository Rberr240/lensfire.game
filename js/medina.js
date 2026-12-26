// Décor de la médina, de nuit : murs à la chaux, zelliges, lanternes, fontaine, souk, cuves, minaret.
// L'éclairage des lanternes (ombres comprises) est calculé une fois au chargement et rangé dans
// les couleurs des sommets : à l'écran, il ne coûte rien. Seule la lampe torche est dynamique.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';
import { MEDINA as M, medinaArena } from './maps.js';
import { wallBetween } from './arena.js';

const FOG = 0x0c1420;
const LAMP_H = 2.7, LAMP = [3.2, 1.75, 0.72];     // hauteur et couleur des lanternes
const AMBIENT = [0.2, 0.25, 0.38];                // clair de lune
const url = (f) => new URL(`../assets/maps/medina/${f}.jpg`, import.meta.url).href;

function seeded(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

// Lampe torche dans le shader : cône devant la caméra, avec un léger relief tiré de la texture.
const torch = { value: 1 };
function litMaterial(opts) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTorch = torch;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTint; varying vec3 vP; varying vec3 vTint;').replace('#include <project_vertex>', '#include <project_vertex>\nvP = mvPosition.xyz; vTint = aTint;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vTint; uniform float uTorch;')
      .replace('#include <color_fragment>', `
        vec3 albedo = diffuseColor.rgb;
        #include <color_fragment>
        vec3 dir = normalize(vP); float dist = length(vP);
        vec3 nn = normalize(cross(dFdx(vP), dFdy(vP)));
        float lum = dot(albedo, vec3(.33));
        nn = normalize(nn - (dFdx(lum) * normalize(dFdx(vP)) + dFdy(lum) * normalize(dFdy(vP))) * 1.05);
        float cone = smoothstep(.86, .985, -dir.z);
        diffuseColor.rgb += albedo * vTint * vec3(1., .95, .84) * uTorch * cone * max(dot(nn, -dir), 0.) * 2.4 / (1. + dist * dist * .035);`);
  };
  m.customProgramCacheKey = () => 'medina-lit';
  return m;
}

// Obstacles hauts autour de chaque lanterne (le calcul des ombres ne regarde que ceux-là).
const REACH = 11.4;
function lampScenes(arena) {
  return M.lamps.map(([x, y]) => ({ ...arena, obs: arena.obs.filter((o) => o.h >= 1.2 && Math.max(Math.abs(o.x - x) - o.w / 2, Math.abs(o.y - y) - o.d / 2) < REACH) }));
}
// Bruit doux (0..1) : salissures et patine qui cassent la répétition des textures.
const hash = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
const patina = (x, y) => 0.68 + 0.42 * noise(x * 0.45, y * 0.45) + 0.2 * noise(x * 1.7 + 9, y * 1.7);

// Éclairage en un point : lune + lanternes visibles.
function lightAt(arena, x, y, h, nx, ny, nh, soft = 1) {
  const c = [...AMBIENT];
  const moon = Math.max(0, nx * -0.4 + ny * -0.3 + nh * 0.86) * 0.16;
  c[0] += moon * 0.6; c[1] += moon * 0.8; c[2] += moon * 1.2;
  const p = { x: x + nx * 0.06, y: y + ny * 0.06 };
  for (let n = 0; n < M.lamps.length; n++) {
    const [lx, ly] = M.lamps[n], dx = lx - p.x, dy = ly - p.y, dh = LAMP_H - h, d2 = dx * dx + dy * dy + dh * dh;
    if (d2 > REACH * REACH) continue;
    const d = Math.sqrt(d2), nl = Math.max(0.12, (nx * dx + ny * dy + nh * dh) / d);
    if (wallBetween(arena.near[n], { x: lx, y: ly }, p) !== null) continue;
    const e = nl * soft / (0.55 + d2 * 0.42);
    for (let i = 0; i < 3; i++) c[i] += LAMP[i] * e;
  }
  return c;
}

// Panneau vertical subdivisé de (x0,y0) à (x1,y1), hauteurs h0..h1, normale (nx, ny).
function wallGeo(arena, x0, y0, x1, y1, h0, h1, nx, ny, tint, scale) {
  const L = Math.hypot(x1 - x0, y1 - y0), nu = Math.max(1, Math.ceil(L / 0.5)), nv = Math.max(1, Math.ceil((h1 - h0) / 0.5));
  const pos = [], uv = [], col = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, h = h0 + (h1 - h0) * (j / nv), x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
    pos.push(x, h, -y); uv.push((u * L + x0 + y0) / scale, h / scale);
    // Coins et bas de mur un peu plus sombres ; on échantillonne légèrement à l'intérieur du panneau.
    const k = Math.max(0.01, Math.min(0.99, u)), l = lightAt(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, h, nx, ny, 0);
    const ao = (0.5 + 0.5 * Math.min(1, h / 0.8)) * patina(x + y, h + (x - y) * 0.3);
    col.push(l[0] * tint[0] * ao, l[1] * tint[1] * ao, l[2] * tint[2] * ao);
  }
  // Sens des triangles : la face visible regarde vers la normale.
  const flip = (y1 - y0) * nx - (x1 - x0) * ny < 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return tinted(g, tint);
}

function floorGeo(arena, x0, y0, x1, y1) {
  const s = 0.5, nx = Math.round((x1 - x0) / s), ny = Math.round((y1 - y0) / s), pos = [], uv = [], col = [], idx = [];
  const inside = (x, y, m) => M.blocks.some(([a, b, c, d]) => x > a - m && x < c + m && y > b - m && y < d + m);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * s, y = y0 + j * s;
    pos.push(x, 0, -y); uv.push(x / 2.6, y / 2.6);
    const deep = inside(x, y, -0.6), l = deep ? [0, 0, 0] : lightAt(arena, x, y, 0, 0, 0, 1);
    const near = inside(x, y, 0.45) || Math.abs(x) > M.w / 2 - 0.45 || Math.abs(y) > M.d / 2 - 0.45;
    const under = M.props.some((p) => Math.abs(x - p.x) < p.w / 2 + 0.28 && Math.abs(y - p.y) < p.d / 2 + 0.28);
    const ao = (near || under ? 0.45 : 1) * patina(x + 40, y);
    col.push(l[0] * ao, l[1] * ao, l[2] * ao);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (inside(x0 + (i + 0.5) * s, y0 + (j + 0.5) * s, -0.6)) continue; // sous les maisons
    const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return tinted(g, [0.8, 0.78, 0.76]);
}

// Colore une géométrie quelconque (déjà placée) avec l'éclairage du lieu.
function bake(arena, g, tint = [1, 1, 1]) {
  const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const l = lightAt(arena, p.getX(i), -p.getZ(i), p.getY(i), n.getX(i), -n.getZ(i), n.getY(i));
    for (let k = 0; k < 3; k++) col[i * 3 + k] = l[k] * tint[k];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('normal'); tinted(g, tint);
  return g.index ? g.toNonIndexed() : g;
}
// Texture à l'échelle réelle sur une boîte (sinon elle s'étire).
function planar(g, k = 2.4) {
  const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); u.setXY(i, (x > z && x > y ? p.getZ(i) : p.getX(i)) / k, (y > x && y > z ? p.getZ(i) : p.getY(i)) / k); }
  return g;
}
function boxAt(x, y, h0, w, h, d, r = 0) {
  const g = new THREE.BoxGeometry(w, h, d); g.rotateY(r); g.translate(x, h0 + h / 2, -y); return g;
}

// Couleur propre de la matière sous la lampe torche (la couleur des sommets contient déjà l'éclairage).
function tinted(g, t) { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i++) a[i] = t[i % 3]; g.setAttribute('aTint', new THREE.BufferAttribute(a, 3)); return g; }

const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};

// Arc outrepassé (fer à cheval), centré en cx, de largeur w, du bas y1 au sommet y0.
function horseshoe(x, cx, y0, y1, w) {
  const r = w / 2 * 1.08, cy = y0 + r;
  x.beginPath(); x.moveTo(cx - w / 2, y1); x.lineTo(cx - w / 2, cy + r * 0.38);
  x.arc(cx, cy, r, Math.PI * 0.88, Math.PI * 0.12); x.lineTo(cx + w / 2, y1); x.closePath();
}
// Porte cloutée dans un cadre de zelliges.
const doorTex = (wood, hue) => canvasTex(256, 384, (x, W, H) => {
  const pal = [`hsl(${hue} 55% 32%)`, '#e9e0c8', '#1c5c52', '#b98a34'];
  x.fillStyle = '#d9cfb8'; x.fillRect(0, 0, W, H);
  for (let j = 0; j < H / 16; j++) for (let i = 0; i < W / 16; i++) {
    x.save(); x.translate(i * 16 + 8, j * 16 + 8); x.fillStyle = pal[(i + j * 3) % 4];
    x.fillRect(-5, -5, 10, 10); x.rotate(Math.PI / 4); x.fillRect(-5, -5, 10, 10); x.restore();
  }
  horseshoe(x, W / 2, 26, H, 184); x.fillStyle = '#cbbf9f'; x.fill();
  horseshoe(x, W / 2, 40, H, 160); x.save(); x.clip();
  x.drawImage(wood, 0, 0, W, H); x.fillStyle = `hsla(${hue} 60% 24% / .62)`; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(W / 2 - 2, 0, 4, H);
  for (let j = 0; j < 9; j++) for (let i = 0; i < 8; i++) {
    const px = 60 + i * 19.5, py = 80 + j * 34;
    x.fillStyle = 'rgba(0,0,0,.5)'; x.beginPath(); x.arc(px + 1.5, py + 2, 4, 0, 7); x.fill();
    x.fillStyle = '#c9a25a'; x.beginPath(); x.arc(px, py, 3.4, 0, 7); x.fill();
  }
  x.strokeStyle = '#d8b46a'; x.lineWidth = 4; x.beginPath(); x.arc(W / 2 + 20, 240, 11, 0, 7); x.stroke();
  x.restore();
});
// Fenêtre à moucharabieh, éclairée de l'intérieur ou non.
const windowTex = (lit) => canvasTex(128, 192, (x, W, H) => {
  x.fillStyle = '#4a3320'; x.fillRect(0, 0, W, H);
  horseshoe(x, W / 2, 12, H - 10, 88); x.save(); x.clip();
  if (lit) { const g = x.createRadialGradient(64, 110, 6, 64, 110, 100); g.addColorStop(0, '#ffd98a'); g.addColorStop(1, '#a8521a'); x.fillStyle = g; } else x.fillStyle = '#0c1118';
  x.fillRect(0, 0, W, H);
  x.strokeStyle = '#2b1c10'; x.lineWidth = 3.4;
  for (let i = -H; i < W + H; i += 15) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.moveTo(i, 0); x.lineTo(i - H, H); x.stroke(); }
  x.restore();
});

// Boutique ouverte (étagères de babouches, lampes, poteries) et rideau de fer baissé.
const shopTex = (seed) => canvasTex(256, 256, (x, W, H) => {
  const r = seeded(seed), g = x.createRadialGradient(W / 2, 70, 10, W / 2, 110, 190); g.addColorStop(0, '#8a5526'); g.addColorStop(0.5, '#3d2210'); g.addColorStop(1, '#0d0704');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // Fond en perspective : côtés sombres, étagères au fond, comptoir devant.
  for (let s = 0; s < 3; s++) {
    const y = 92 + s * 42; x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(44, y - 34, W - 88, 34);
    for (let i = 48; i < W - 56;) {
      const w = 8 + r() * 13, h = 11 + r() * 18, c = [[18, 45, 30], [32, 40, 38], [40, 30, 48], [172, 22, 30], [208, 25, 32], [6, 42, 28]][Math.floor(r() * 6)];
      const q = x.createLinearGradient(i, 0, i + w, 0); q.addColorStop(0, `hsl(${c[0]} ${c[1]}% ${c[2]}%)`); q.addColorStop(0.35, `hsl(${c[0]} ${c[1]}% ${c[2] * 1.3}%)`); q.addColorStop(1, `hsl(${c[0]} ${c[1]}% ${c[2] * 0.45}%)`); x.fillStyle = q;
      x.beginPath(); if (r() < 0.5) { x.ellipse(i + w / 2, y - h * 0.4, w / 2, h * 0.4, 0, 0, 7); x.fill(); x.fillRect(i + w * 0.36, y - h, w * 0.28, h * 0.4); } else x.fillRect(i, y - h, w, h); x.fill(); i += w + 1 + r() * 9;
    }
    x.fillStyle = '#5b381b'; x.fillRect(40, y, W - 80, 4);
  }
  // Lampes de cuivre et étoffes suspendues.
  for (let i = 0; i < 5; i++) { const px = 34 + i * 47 + r() * 12, l = 20 + r() * 34; x.strokeStyle = '#1a100a'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, l); x.stroke(); const q = x.createRadialGradient(px - 3, l + 8, 1, px, l + 10, 15); q.addColorStop(0, '#f1c274'); q.addColorStop(0.5, '#96602a'); q.addColorStop(1, '#2d1a0c'); x.fillStyle = q; x.beginPath(); x.ellipse(px, l + 11, 8, 12, 0, 0, 7); x.fill(); }
  for (const [px, c] of [[6, '#5e2620'], [222, '#2b3f50']]) { for (let k = 0; k < 4; k++) { x.fillStyle = c; x.globalAlpha = 0.55 + 0.4 * (k % 2); x.fillRect(px + k * 7, 34 + r() * 8, 7, 120 + r() * 26); } x.globalAlpha = 1; }
  x.fillStyle = '#4a2e18'; x.fillRect(0, 206, W, 50); x.fillStyle = '#6d4625'; x.fillRect(0, 202, W, 8);
  for (let i = 8; i < W; i += 31) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(i, 212, 2, 44); x.fillStyle = ['#a35a1c', '#8a2f18', '#8d7a3a', '#6b4a2a'][Math.floor(r() * 4)]; x.beginPath(); x.moveTo(i - 1, 203); x.lineTo(i + 11, 186); x.lineTo(i + 23, 203); x.fill(); }
});
const shutterTex = canvasTexLazy(() => canvasTex(256, 256, (x, W, H) => {
  const r = seeded(31); x.fillStyle = '#5d6f78'; x.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 11) { const g = x.createLinearGradient(0, y, 0, y + 11); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = g; x.fillRect(0, y, W, 11); }
  for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(${110 + r() * 40},${50 + r() * 20},20,${r() * 0.35})`; x.beginPath(); x.ellipse(r() * W, H - Math.pow(r(), 2) * H, 4 + r() * 16, 8 + r() * 34, 0, 0, 7); x.fill(); }
  x.fillStyle = '#23282b'; x.fillRect(W / 2 - 18, H - 20, 36, 9); x.strokeStyle = '#2b3135'; x.lineWidth = 12; x.strokeRect(0, 0, W, H);
}));
function canvasTexLazy(f) { let t = null; return () => (t ||= f()); }
// Tapis berbères (2 × 2 motifs dans une texture).
const rugTex = canvasTexLazy(() => canvasTex(256, 256, (x) => {
  const r = seeded(12), pals = [['#7d1f1a', '#d9b27a', '#1f2f4a'], ['#e3d6b8', '#31261d', '#a5412a'], ['#1f3b5a', '#d8a13b', '#e6dcc4'], ['#a8571f', '#2b1a12', '#e2c790']];
  pals.forEach((p, n) => {
    x.save(); x.translate((n % 2) * 128, Math.floor(n / 2) * 128); x.beginPath(); x.rect(0, 0, 128, 128); x.clip();
    x.fillStyle = p[0]; x.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) for (let i = 0; i < 8; i++) { x.fillStyle = p[1 + ((i + y / 16) % 2)]; x.globalAlpha = 0.55 + r() * 0.45; x.beginPath(); x.moveTo(i * 16 + 8, y + 1); x.lineTo(i * 16 + 15, y + 8); x.lineTo(i * 16 + 8, y + 15); x.lineTo(i * 16 + 1, y + 8); x.fill(); }
    x.globalAlpha = 1; x.strokeStyle = p[1]; x.lineWidth = 9; x.strokeRect(5, 5, 118, 118); x.restore();
  });
}));
// Feuillage (haut) et fleurs de bougainvillier (bas), palme (droite) : planches découpées.
const leafTex = canvasTexLazy(() => canvasTex(256, 256, (x) => {
  const r = seeded(8);
  const blob = (ox, oy, cols, n) => { for (let i = 0; i < n; i++) { x.fillStyle = cols[Math.floor(r() * cols.length)]; const a = r() * 7, d = Math.sqrt(r()) * 50; x.beginPath(); x.ellipse(ox + 64 + Math.cos(a) * d, oy + 64 + Math.sin(a) * d, 11, 5.5, r() * 7, 0, 7); x.fill(); } };
  blob(0, 0, ['#2f5a2a', '#3f7434', '#24481f'], 90); blob(0, 128, ['#8f2059', '#a8336f', '#6d1746', '#2f5226', '#3b5f2c'], 95);
  x.save(); x.translate(192, 0); x.strokeStyle = '#3d6a2c'; x.lineCap = 'round'; x.lineWidth = 6; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 252); x.stroke(); x.lineWidth = 7;
  for (let y = 14; y < 250; y += 9) { const w = 60 * Math.sin(Math.min(1, y / 90) * 1.57) * (1 - Math.max(0, y - 150) / 160); x.strokeStyle = y % 2 ? '#467a33' : '#315a26'; for (const k of [-1, 1]) { x.beginPath(); x.moveTo(0, y); x.lineTo(k * w, Math.max(2, y - 26)); x.stroke(); } }
  x.restore();
}));
// Traces au sol : sang (gauche), papiers (droite).
const decalTex = canvasTexLazy(() => canvasTex(256, 128, (x) => {
  const r = seeded(4);
  for (let i = 0; i < 46; i++) { const a = r() * 7, d = r() * r() * 58; x.fillStyle = `rgba(${56 + r() * 30},4,4,.62)`; x.beginPath(); x.ellipse(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + r() * 13, 2 + r() * 9, r() * 7, 0, 7); x.fill(); }
  for (let i = 0; i < 9; i++) { x.save(); x.translate(150 + r() * 84, 20 + r() * 88); x.rotate(r() * 7); x.fillStyle = '#cfc6ac'; x.fillRect(-9, -12, 18, 24); x.fillStyle = 'rgba(40,40,40,.5)'; for (let k = -8; k < 9; k += 4) x.fillRect(-6, k, 12, 1.4); x.restore(); }
}));

// Ciel : dégradé, étoiles, lune, silhouette de minarets et de toits.
function skyTexture() {
  const rnd = seeded(77);
  const t = canvasTex(2048, 1024, (x, W, H) => {
    const g = x.createLinearGradient(0, 0, 0, H * 0.52);
    g.addColorStop(0, '#04070f'); g.addColorStop(0.7, '#101c30'); g.addColorStop(1, '#1b2a3d');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(230,238,255,${0.15 + rnd() * 0.7})`; const s = rnd() < 0.05 ? 2.4 : 1.2; x.fillRect(rnd() * W, rnd() * H * 0.44, s, s); }
    const mx = 860, my = 250, halo = x.createRadialGradient(mx, my, 10, mx, my, 150);
    halo.addColorStop(0, 'rgba(210,225,255,.5)'); halo.addColorStop(1, 'rgba(210,225,255,0)');
    x.fillStyle = halo; x.fillRect(mx - 150, my - 150, 300, 300);
    x.fillStyle = '#eef2fb'; x.beginPath(); x.arc(mx, my, 24, 0, 7); x.fill();
    x.fillStyle = 'rgba(150,165,190,.35)'; for (const [a, b, r] of [[-8, -6, 6], [7, 3, 8], [-3, 10, 4]]) { x.beginPath(); x.arc(mx + a, my + b, r, 0, 7); x.fill(); }
    x.fillStyle = '#080d15';
    for (let i = 0; i < W;) { const w = 24 + rnd() * 60, h = 20 + rnd() * 60; x.fillRect(i, H * 0.5 - h, w, h + 40); i += w; }
    for (const m of [1130, 330, 1780]) { x.fillRect(m, H * 0.5 - 190, 42, 200); x.fillRect(m + 11, H * 0.5 - 226, 20, 40); x.beginPath(); x.arc(m + 21, H * 0.5 - 226, 12, 0, 7); x.fill(); x.fillRect(m + 20, H * 0.5 - 256, 2, 30); x.fillStyle = '#ffce7a'; x.fillRect(m + 17, H * 0.5 - 178, 8, 14); x.fillStyle = '#080d15'; }
    x.fillStyle = '#0c1420'; x.fillRect(0, H * 0.5, W, H);
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

const CLOTHS = [[0.46, 0.09, 0.07], [0.55, 0.36, 0.09], [0.08, 0.26, 0.22], [0.11, 0.17, 0.36]];
const TINT = {
  white: { low: [0.36, 0.55, 0.78], high: [0.92, 0.92, 0.9], map: 'plaster' },
  blue: { low: [0.2, 0.42, 0.72], high: [0.46, 0.66, 0.86], map: 'plaster' },
  ochre: { low: [0.75, 0.62, 0.5], high: [1.25, 1.12, 0.92], map: 'ochre' },
};

// Carte de ce qui est visible depuis un point : rayons dans le plan, arrêtés par les maisons.
export function viewer() {
  const w = M.w * 2, d = M.d * 2, solid = new Uint8Array(w * d), seen = new Uint8Array(M.w * M.d); // cases de 0,5 m et de 1 m
  for (const [x0, y0, x1, y1] of M.blocks) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const x = (i + 0.5) / 2 - M.w / 2, y = (j + 0.5) / 2 - M.d / 2; if (x > x0 && x < x1 && y > y0 && y < y1) solid[j * w + i] = 1; }
  const N = 240;
  return {
    look(px, py, far) {
      seen.fill(0);
      // Un peu autour du joueur aussi : rien n'apparaît d'un coup à l'angle d'une rue.
      for (const [ox, oy] of [[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) {
        const sx = px + ox + M.w / 2, sy = py + oy + M.d / 2; if (sx < 0 || sy < 0 || sx >= M.w || sy >= M.d || solid[Math.floor(sy * 2) * w + Math.floor(sx * 2)]) continue;
        for (let n = 0; n < N; n++) {
          const a = n / N * Math.PI * 2, cx = Math.cos(a) * 0.4, cy = Math.sin(a) * 0.4;
          for (let t = 0, x = sx, y = sy; t < far; t += 0.4, x += cx, y += cy) {
            if (x < 0 || y < 0 || x >= M.w || y >= M.d) break;
            seen[Math.floor(y) * M.w + Math.floor(x)] = 1;
            if (solid[Math.floor(y * 2) * w + Math.floor(x * 2)]) break;
          }
        }
      }
    },
    any(x0, y0, x1, y1) {
      const m = 0.7, a = Math.max(0, Math.floor(x0 + M.w / 2 - m)), b = Math.min(M.w - 1, Math.floor(x1 + M.w / 2 + m)), c = Math.max(0, Math.floor(y0 + M.d / 2 - m)), e = Math.min(M.d - 1, Math.floor(y1 + M.d / 2 + m));
      for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) if (seen[j * M.w + i]) return true;
      return false;
    },
  };
}

let cache = null;
export function build() { cache ||= make(); return cache; }

async function make() {
  const loader = new THREE.TextureLoader();
  const load = async (f) => { const t = await loader.loadAsync(url(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const [plaster, ochre, cobble, wood, tiles] = await Promise.all(['plaster', 'ochre', 'cobble', 'wood', 'tiles'].map(load));
  const arena = medinaArena(), rnd = seeded(5), group = new THREE.Group();
  arena.near = lampScenes(arena);
  // Tout est rangé par matière et par morceau de carte : ce qui est derrière le joueur n'est pas dessiné.
  const NX = 6, NY = 8, CX = M.w / NX, CY = M.d / NY, bins = {};
  const add = (k, g) => {
    g.computeBoundingBox(); const c = g.boundingBox, i = Math.max(0, Math.min(NX - 1, Math.floor(((c.min.x + c.max.x) / 2 + M.w / 2) / CX))), j = Math.max(0, Math.min(NY - 1, Math.floor((M.d / 2 - (c.min.z + c.max.z) / 2) / CY)));
    ((bins[k] ||= [])[j * NX + i] ||= []).push(g.index ? g.toNonIndexed() : g);
  };
  // Plan texturé (partie [u0, v0, u1, v1] de l'image), posé dans le décor.
  const card = (k, w, h, uvBox, place, tint = [1, 1, 1], flat = false) => {
    const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv;
    for (let i = 0; i < 4; i++) u.setXY(i, uvBox[0] + (uvBox[2] - uvBox[0]) * u.getX(i), uvBox[1] + (uvBox[3] - uvBox[1]) * u.getY(i));
    if (flat) g.rotateX(-Math.PI / 2); place(g); add(k, bake(arena, g, tint)); return g;
  };

  // ---------- Murs ----------
  const inSouk = (x, y) => Math.abs(x) < 3 && y > M.souk.y0 - 1 && y < M.souk.y1 + 1;
  const facade = (x0, y0, x1, y1, nx, ny, hue, H, bare = false) => {
    const T = TINT[hue];
    add(T.map, wallGeo(arena, x0, y0, x1, y1, 0, 1.3, nx, ny, T.low, 2.4));
    add(T.map, wallGeo(arena, x0, y0, x1, y1, 1.3, H, nx, ny, T.high, 2.4));
    const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, r = Math.atan2(nx, -ny);
    // Boîte collée au mur : s le long de la façade, saillie p, de la hauteur h0 à h0 + h.
    const stick = (k, s, p, h0, w, h, d, tint, tilt = 0) => {
      const g = new THREE.BoxGeometry(w, h, d); if (k !== 'wood' && k !== 'plain') planar(g); if (tilt) g.rotateX(tilt); g.rotateY(r); g.translate(x0 + ux * s + nx * p, h0 + h / 2, -(y0 + uy * s + ny * p)); add(k, bake(arena, g, tint));
    };
    const panel = (k, s, h, w, hh, tint, off = 0.03, box = [0, 0, 1, 1]) => card(k, w, hh, box, (g) => { g.rotateY(r); g.translate(x0 + ux * s + nx * off, h, -(y0 + uy * s + ny * off)); }, tint);
    // Génoise de tuiles, puis acrotère de la terrasse.
    const eave = new THREE.BoxGeometry(L + 0.3, 0.12, 0.55, Math.ceil(L), 1, 1); eave.rotateX(0.35); eave.rotateY(r); eave.translate((x0 + x1) / 2 + nx * 0.16, H - 0.05, -((y0 + y1) / 2 + ny * 0.16));
    add('tiles', bake(arena, eave));
    if (H > 6) for (let s = 0.5; s < L; s += 1.1) stick(T.map, s, -0.12, H + 0.05, 0.55, 0.5, 0.24, T.high);
    // Soubassement usé.
    stick(T.map, L / 2, 0.03, 0, L, 0.32, 0.1, T.low.map((v) => v * 0.7));
    if (bare) return;
    for (let s = 1.5; s < L - 1.1; s += 2.6 + rnd()) {
      const px = x0 + ux * s, py = y0 + uy * s, souk = inSouk(px, py);
      if (Math.abs(px + nx) > M.w / 2 || Math.abs(py + ny) > M.d / 2) continue;
      const lampNear = M.lamps.some(([lx, ly]) => Math.hypot(lx - px, ly - py) < 1.1), propNear = M.props.some((q) => q.k !== 'barricade' && Math.hypot(q.x - px, q.y - py) < 1.3), roll = rnd();
      if (souk || (roll > 0.8 && !lampNear)) {
        // Boutique : ouverte ou rideau baissé, encadrement de bois, auvent rayé.
        const open = rnd() < 0.6;
        panel(open ? `shop${rnd() < 0.5 ? 0 : 1}` : 'shutter', s, 1.2, 2, 2.1, open ? [1.8, 1.6, 1.4] : [0.8, 0.8, 0.8], 0.04);
        for (const q of [-1.06, 1.06]) stick('wood', s + q, 0.07, 0, 0.13, 2.35, 0.14, [1.2, 0.95, 0.7]);
        stick('wood', s, 0.07, 2.26, 2.3, 0.18, 0.16, [1.2, 0.95, 0.7]);
        if (!lampNear) { const c = CLOTHS[Math.floor(rnd() * 4)]; for (let q = 0; q < 6; q++) stick('plain', s - 0.95 + q * 0.38, 0.5, 2.5, 0.38, 0.03, 1, q % 2 ? [0.82, 0.77, 0.65] : c, 0.38); }
      } else if (!lampNear && !propNear && roll < 0.5) {
        // Porte cloutée en retrait : jambages, linteau et marche de pierre.
        panel(roll < 0.25 ? 'door0' : 'door1', s, 1.2, 1.5, 2.25, [1, 1, 1], 0.03);
        for (const q of [-0.84, 0.84]) stick('stone', s + q, 0.07, 0, 0.2, 2.4, 0.18, [0.8, 0.74, 0.64]);
        stick('stone', s, 0.08, 2.34, 1.9, 0.24, 0.2, [0.85, 0.78, 0.66]); stick('stone', s, 0.2, 0, 1.6, 0.09, 0.4, [0.62, 0.58, 0.52]);
      } else if (!lampNear && !propNear && roll < 0.62) {
        const n = Math.floor(rnd() * 4), u = (n % 2) / 2, v = n < 2 ? 0.5 : 0; panel('rug', s, 1.75, 1.15, 1.9, [1, 1, 1], 0.05, [u, v, u + 0.5, v + 0.5]);
        stick('wood', s, 0.06, 2.7, 1.35, 0.05, 0.05, [0.9, 0.7, 0.5]);
      } else if (roll < 0.7 && H > 5.3) {
        // Bougainvillier qui déborde de la terrasse.
        const l = lightAt(arena, px + nx * 0.4, py + ny * 0.4, 3.6, nx, ny, 0.3), w = 0.8 + rnd() * 0.6;
        for (let q = 0; q < 46; q++) {
          const h = 2 + rnd() * (H - 2.1), sp = w * (0.35 + 0.65 * (h - 1.6) / (H - 1.6)), flower = rnd() < 0.62 ? 0 : 0.5, g = new THREE.PlaneGeometry(0.62, 0.62);
          const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) / 2, flower + uv.getY(i) / 2);
          g.rotateZ(rnd() * 6); g.rotateX((rnd() - 0.5) * 1.3); g.rotateY(r + (rnd() - 0.5) * 1.5);
          g.translate(px + ux * (rnd() - 0.5) * 2 * sp + nx * (0.12 + rnd() * 0.28), h, -(py + uy * (rnd() - 0.5) * 2 * sp + ny * (0.12 + rnd() * 0.28)));
          const k = 0.75 + rnd() * 0.5; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).map((_, i) => l[i % 3] * k), 3)); g.deleteAttribute('normal'); add('leaf', tinted(g, [0.6, 0.6, 0.6]));
        }
      }
      if (rnd() < 0.62) {
        const lit = rnd() < 0.3, hw = 3.55 + (H > 6.5 ? rnd() * 0.8 : 0);
        if (rnd() < 0.24 && !souk) {
          // Moucharabieh : balcon de bois fermé.
          stick('wood', s, 0.35, hw - 0.75, 1.25, 1.6, 0.7, [0.95, 0.72, 0.5]); panel(lit ? 'winLit' : 'win', s, hw + 0.05, 1, 1.3, [1, 1, 1], 0.72);
          stick('wood', s, 0.36, hw + 0.85, 1.4, 0.08, 0.86, [0.8, 0.6, 0.42]); for (const q of [-0.45, 0.45]) stick('wood', s + q, 0.25, hw - 1.05, 0.1, 0.32, 0.5, [0.8, 0.6, 0.42], 0.5);
        } else {
          panel(lit ? 'winLit' : 'win', s, hw, 0.8, 1.2, [1, 1, 1]); stick('stone', s, 0.09, hw - 0.7, 1.05, 0.09, 0.2, [0.7, 0.65, 0.58]);
          for (const q of [-0.62, 0.62]) if (rnd() < 0.7) stick('wood', s + q, 0.05, hw - 0.6, 0.42, 1.2, 0.05, hue === 'blue' ? [0.35, 0.6, 1] : [0.45, 0.75, 0.55]);
        }
      }
    }
  };
  M.blocks.forEach(([x0, y0, x1, y1, hue, H]) => {
    facade(x0, y0, x1, y0, 0, -1, hue, H); facade(x1, y0, x1, y1, 1, 0, hue, H);
    facade(x1, y1, x0, y1, 0, 1, hue, H); facade(x0, y1, x0, y0, -1, 0, hue, H);
  });
  // Pourtour : maisons mitoyennes de hauteurs différentes, remparts ocres au nord.
  const X = M.w / 2, Y = M.d / 2, hues = ['white', 'ochre', 'blue'];
  for (let i = 0; i < 5; i++) {
    const a = -X + (M.w / 5) * i, b = a + M.w / 5; facade(a, -Y, b, -Y, 0, 1, hues[i % 3], 5 + (i * 7 % 5) * 0.5); facade(b, Y, a, Y, 0, -1, 'ochre', i === 2 ? 8.2 : 6.6, i === 2);
  }
  for (let i = 0; i < 6; i++) {
    const a = -Y + (M.d / 6) * i, b = a + M.d / 6; facade(X, a, X, b, -1, 0, i > 2 ? 'white' : 'ochre', 4.9 + (i * 5 % 7) * 0.4); facade(-X, b, -X, a, 1, 0, i % 3 ? 'blue' : 'white', 4.9 + (i * 3 % 7) * 0.4);
  }

  // ---------- Grande porte du nord (fermée) ----------
  card('door1', 4.4, 5.4, [0, 0, 1, 1], (g) => { g.rotateY(0); g.translate(0, 2.7, -(Y - 0.12)); }, [1.25, 1.1, 0.95]);
  for (const q of [-2.7, 2.7]) add('ochre', bake(arena, planar(boxAt(q, Y - 0.35, 0, 1, 8.6, 0.8)), TINT.ochre.high)); add('ochre', bake(arena, planar(boxAt(0, Y - 0.3, 5.4, 4.6, 0.7, 0.7)), TINT.ochre.high));

  // ---------- Passages couverts au-dessus des ruelles (sabats) ----------
  for (const [x, y, w, d, ew] of M.arches) {
    const s = new THREE.Shape(), hw = w / 2, top = 2.3 + hw * 0.98 + 0.45;
    s.moveTo(-hw, 2.3); s.lineTo(-hw, top); s.lineTo(hw, top); s.lineTo(hw, 2.3); s.absarc(0, 2.3, hw * 0.98, 0, Math.PI, false);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 18 });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.4, uv.getY(i) / 2.4);
    g.translate(0, 0, -d / 2); if (ew) g.rotateY(Math.PI / 2); g.translate(x, 0, -y); add('plaster', bake(arena, g, [0.92, 0.9, 0.86]));
    add('tiles', bake(arena, ew ? boxAt(x, y, top - 0.02, d + 0.4, 0.14, w) : boxAt(x, y, top - 0.02, w, 0.14, d + 0.4)));
  }

  // ---------- Souk : toit de roseaux, poutres ----------
  const K = M.souk;
  for (let y = K.y0; y < K.y1; y += 0.3) { if (rnd() < 0.12) continue; const g = new THREE.BoxGeometry(K.x1 - K.x0 + 0.1, 0.03, 0.12 + rnd() * 0.1); g.rotateY((rnd() - 0.5) * 0.09); g.translate(0, 4 + rnd() * 0.05, -y); add('wood', bake(arena, g, [1.25, 1.1, 0.75])); }
  for (let y = K.y0 + 1; y < K.y1; y += 2.6) add('wood', bake(arena, boxAt(0, y, 3.82, K.x1 - K.x0 + 0.1, 0.16, 0.16), [0.8, 0.6, 0.42]));

  // ---------- Câbles et linge entre les maisons ----------
  const span = (x0, y0, x1, y1, h, sag, linen) => {
    const n = 8, L = Math.hypot(x1 - x0, y1 - y0), r = Math.atan2(y1 - y0, x1 - x0), at = (t) => h - sag * 4 * t * (1 - t);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, g = new THREE.BoxGeometry(L / n + 0.02, 0.018, 0.018); g.rotateZ(Math.atan2(at((i + 1) / n) - at(i / n), L / n)); g.rotateY(r); g.translate(x0 + (x1 - x0) * t, at(t), -(y0 + (y1 - y0) * t)); add('plain', bake(arena, g, [0.06, 0.06, 0.07])); }
    if (linen) for (let t = 0.2; t < 0.85; t += 0.21) { const w = 0.4 + rnd() * 0.18, hh = 0.55 + rnd() * 0.35, g = new THREE.PlaneGeometry(w, hh, 2, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9 + t * 20) * 0.05); g.rotateY(r); g.translate(x0 + (x1 - x0) * t, at(t) - hh / 2, -(y0 + (y1 - y0) * t)); add('plain', bake(arena, g, [[0.85, 0.85, 0.82], [0.35, 0.5, 0.72], [0.75, 0.4, 0.3], [0.8, 0.7, 0.45]][Math.floor(rnd() * 4)])); }
  };
  for (const [x0, y0, x1, y1, l] of [[-1.7, -19, 1.7, -17.6, 1], [-1.7, -30, 1.7, -29.4], [-14.5, -26, -11.5, -25.4, 1], [-14.5, -19, -11.5, -18.4, 1], [-17, -2, -13.8, -1.4, 1], [15, -3.5, 18.2, -3, 1], [15, 9, 18.2, 8.4], [13, 21, 16.2, 21.6, 1], [-12, 7, -8.8, 7.5, 1], [-22, 11.5, -21.4, 14.7, 1], [10.5, -30.5, 13.7, -31], [-8.6, -5, 1.7, -10.2], [8.6, -6, 1.8, -10.2], [-8.8, 8, 2.1, 7.6], [25, -12, 28, -11.4, 1], [-28, 3, -25, 2.4, 1]]) span(x0, y0, x1, y1, 4.3 + rnd() * 0.5, 0.25 + rnd() * 0.25, l);

  // ---------- Minaret : repère visible de partout ----------
  {
    const x = -5.4, y = 22.6, band = (h0, w, h, k, t) => { const g = boxAt(x, y, h0, w, h, w).toNonIndexed(), n = g.attributes.normal, p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const l = (0.3 + 0.32 * Math.max(0, n.getX(i) * -0.4 + n.getZ(i) * 0.3 + n.getY(i) * 0.8)) * patina(p.getX(i) + p.getZ(i), p.getY(i)); c.set([l * t[0] * 0.8, l * t[1] * 0.92, l * t[2] * 1.25], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('normal'); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / 2.4, u.getY(i) * h / 2.4); far[k].push(g); };
    const far = { ochre: [], far: [] };
    band(6.8, 3.4, 12.2, 'ochre', [1.25, 1.05, 0.85]); band(17.2, 3.5, 1.1, 'far', [0.3, 0.9, 0.75]); band(19, 3.8, 0.35, 'ochre', [1.3, 1.1, 0.9]); band(19.35, 1.7, 3, 'ochre', [1.25, 1.05, 0.85]); band(22.3, 2, 0.2, 'far', [0.3, 0.9, 0.75]);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [1, 0], [-1, 0]]) { const g = boxAt(x + a * 1.65, y + b * 1.65, 19.35, 0.5, 0.6, 0.5).toNonIndexed(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.3), 3)); g.deleteAttribute('normal'); far.ochre.push(g); }
    group.add(new THREE.Mesh(mergeGeometries(far.ochre), new THREE.MeshBasicMaterial({ map: ochre, vertexColors: true, fog: false }))); group.add(new THREE.Mesh(mergeGeometries(far.far), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 10, 0, 7, 0, 1.7), new THREE.MeshBasicMaterial({ color: 0x33423f, fog: false })); dome.position.set(x, 22.6, -y); group.add(dome);
    const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.42, 0.95), new THREE.MeshBasicMaterial({ color: 0xffbd62, fog: false, side: THREE.DoubleSide }), 12), m = new THREE.Matrix4();
    [0, 1, 2, 3].forEach((q) => [9.5, 13, 20.6].forEach((h, i) => { const a = q * Math.PI / 2, d = i === 2 ? 0.87 : 1.72; glow.setMatrixAt(q * 3 + i, m.makeRotationY(a).setPosition(x + Math.sin(a) * d, h, -y + Math.cos(a) * d)); })); glow.computeBoundingSphere(); group.add(glow);
  }

  // ---------- Objets ----------
  M.props.forEach((p, i) => {
    if (p.k === 'crate') { add('wood', bake(arena, boxAt(p.x, p.y, 0, p.w, p.h, p.d), [1.3, 1.1, 0.85])); }
    else if (p.k === 'barrel') {
      const prof = [[0, 0], [0.24, 0], [0.31, 0.3], [0.32, 0.48], [0.31, 0.66], [0.24, 0.95], [0, 0.95]].map(([a, b]) => new THREE.Vector2(a, b));
      const g = new THREE.LatheGeometry(prof, 14); g.translate(p.x, 0, -p.y); add('wood', bake(arena, g, [1.1, 0.85, 0.6]));
      for (const h of [0.22, 0.7]) { const b = new THREE.CylinderGeometry(0.325, 0.325, 0.05, 14, 1, true); b.translate(p.x, h, -p.y); add('plain', bake(arena, b, [0.1, 0.09, 0.085])); }
    } else if (p.k === 'jar') {
      const prof = [[0, 0], [0.13, 0], [0.25, 0.28], [0.22, 0.5], [0.1, 0.62], [0.14, 0.75]].map(([a, b]) => new THREE.Vector2(a, b));
      const g = new THREE.LatheGeometry(prof, 16); g.translate(p.x, 0, -p.y); add('plain', bake(arena, g, i % 2 ? [0.72, 0.36, 0.2] : [0.25, 0.42, 0.5]));
    } else if (p.k === 'sack') {
      const g = new THREE.LatheGeometry([[0, 0], [0.27, 0.02], [0.3, 0.25], [0.24, 0.48], [0.27, 0.56], [0.2, 0.54]].map(([a, b]) => new THREE.Vector2(a, b)), 12); g.translate(p.x, 0, -p.y); add('plain', bake(arena, g, [0.62, 0.5, 0.33]));
      const c = new THREE.ConeGeometry(0.22, 0.2, 12); c.translate(p.x, 0.62, -p.y); add('plain', bake(arena, c, [[0.95, 0.5, 0.08], [0.7, 0.12, 0.05], [0.5, 0.42, 0.1]][i % 3]));
    } else if (p.k === 'pot' || p.k === 'palm') {
      const big = p.k === 'palm', l = lightAt(arena, p.x, p.y, 1.4, 0, 0, 1, 0.8), leaf = (g, k) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, q) => l[q % 3] * k), 3)); g.deleteAttribute('normal'); add('leaf', tinted(g, [0.6, 0.6, 0.6])); };
      if (big) {
        for (let q = 0; q < 9; q++) { const g = new THREE.CylinderGeometry(0.15 - q * 0.004, 0.19 - q * 0.004, 0.52, 9); g.rotateY(q); g.translate(p.x + q * q * 0.006, 0.25 + q * 0.5, -p.y); add('wood', bake(arena, g, [0.72, 0.62, 0.5])); }
        for (let q = 0; q < 13; q++) { const g = new THREE.PlaneGeometry(1, 2.7, 1, 5), u = g.attributes.uv, v = g.attributes.position; for (let n = 0; n < u.count; n++) { const t = u.getY(n); v.setXYZ(n, v.getX(n), Math.sin(t * 1.9) * 0.9 - t * t * 1.4, t * 2.4); u.setXY(n, 0.5 + u.getX(n) / 2, 1 - t); } g.rotateY(q * 0.4833 + 0.2); g.translate(p.x + 0.4, 4.65 + (q % 3) * 0.12, -p.y); leaf(g, 0.8 + (q % 4) * 0.12); }
      } else {
        const g = new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.28, 0.4], [0.31, 0.46], [0.24, 0.44]].map(([a, b]) => new THREE.Vector2(a, b)), 14); g.translate(p.x, 0, -p.y); add('plain', bake(arena, g, i % 2 ? [0.72, 0.34, 0.18] : [0.2, 0.36, 0.62]));
        for (let q = 0; q < 12; q++) { const c = new THREE.PlaneGeometry(0.62, 0.62), u = c.attributes.uv, f = i % 3 ? 0.5 : 0; for (let n = 0; n < 4; n++) u.setXY(n, u.getX(n) / 2, f + u.getY(n) / 2); c.rotateX((rnd() - 0.5) * 1.4); c.rotateY(rnd() * 6); c.translate(p.x + (rnd() - 0.5) * 0.35, 0.65 + rnd() * 0.45, -p.y + (rnd() - 0.5) * 0.35); leaf(c, 0.8 + rnd() * 0.5); }
      }
    } else if (p.k === 'vat') {
      const g = new THREE.CylinderGeometry(0.82, 0.85, 0.6, 20, 1, true), rim = new THREE.RingGeometry(0.66, 0.84, 20); for (let n = 0, u = g.attributes.uv; n < u.count; n++) u.setXY(n, u.getX(n) * 2, u.getY(n) * 0.25); g.translate(p.x, 0.3, -p.y); rim.rotateX(-Math.PI / 2); rim.translate(p.x, 0.6, -p.y); add('plaster', bake(arena, g, [0.8, 0.74, 0.64])); add('plaster', bake(arena, rim, [0.9, 0.84, 0.74]));
      const c = new THREE.CircleGeometry(0.68, 20); c.rotateX(-Math.PI / 2); c.translate(p.x, 0.5, -p.y); add('plain', bake(arena, c, [[0.34, 0.1, 0.03], [0.4, 0.27, 0.04], [0.2, 0.03, 0.03], [0.34, 0.3, 0.24], [0.06, 0.09, 0.18]][i % 5]));
    } else if (p.k === 'cart') {
      const long = p.w >= p.d, r = long ? 0 : Math.PI / 2, put2 = (g, k, t) => { g.rotateY(r); g.translate(p.x, 0, -p.y); add(k, bake(arena, g, t)); }, bx = (w, h, d, x, y, z, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; };
      put2(bx(1.5, 0.07, 0.86, 0, 0.62, 0, 0.12), 'wood', [1.25, 1, 0.75]); for (const z of [-0.42, 0.42]) { put2(bx(1.5, 0.26, 0.05, 0, 0.78, z, 0.12), 'wood', [1.1, 0.85, 0.6]); put2(bx(1, 0.06, 0.06, -1, 0.42, z * 0.8, 0.12), 'wood', [1, 0.8, 0.55]); const t = new THREE.TorusGeometry(0.42, 0.045, 6, 18); t.translate(0.25, 0.45, z * 1.15); put2(t, 'plain', [0.12, 0.1, 0.09]); for (let q = 0; q < 3; q++) put2(bx(0.8, 0.04, 0.04, 0, 0, 0, q * 1.05).translate(0.25, 0.45, z * 1.15), 'wood', [0.8, 0.6, 0.4]); }
      for (let q = 0; q < 9; q++) { const g = new THREE.SphereGeometry(0.095, 8, 6); g.translate((q % 5) * 0.24 - 0.45, 0.78 + (q > 4 ? 0.12 : 0), (q % 3) * 0.2 - 0.2); put2(g, 'plain', [0.95, 0.45, 0.07]); }
      for (let q = 0; q < 6; q++) { const g = new THREE.SphereGeometry(0.095, 8, 6); g.translate(p.x + (rnd() - 0.5) * 2.2, 0.09, -p.y + (rnd() - 0.5) * 1.8); add('plain', bake(arena, g, [0.95, 0.45, 0.07])); }
    } else if (p.k === 'moto') {
      const r = p.w >= p.d ? 0 : Math.PI / 2, col = [[0.7, 0.1, 0.08], [0.1, 0.25, 0.5], [0.15, 0.4, 0.3]][i % 3], dark = [0.09, 0.09, 0.1], part = (g, t) => { g.rotateX(0.16); g.rotateY(r); g.translate(p.x, 0, -p.y); add('plain', bake(arena, g, t)); }, bx = (w, h, d, x, y, z, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; };
      for (const x of [-0.62, 0.62]) { const t = new THREE.TorusGeometry(0.25, 0.06, 8, 18); t.translate(x, 0.3, 0); part(t, dark); part(bx(0.12, 0.12, 0.1, x, 0.3, 0), [0.4, 0.4, 0.42]); }
      part(bx(0.62, 0.34, 0.24, -0.38, 0.6, 0), col); part(bx(0.62, 0.12, 0.26, -0.34, 0.82, 0), dark); part(bx(0.5, 0.1, 0.28, 0.12, 0.36, 0), dark); part(bx(0.1, 0.62, 0.34, 0.46, 0.68, 0, 0.3), col); part(bx(0.06, 0.05, 0.62, 0.36, 1.02, 0), dark); part(bx(0.1, 0.14, 0.16, 0.45, 0.92, 0), [0.9, 0.88, 0.75]); part(bx(0.4, 0.08, 0.16, 0.62, 0.6, 0), col);
    } else if (p.k === 'rubble') {
      for (let q = 0; q < 26; q++) { const a = 0.12 + rnd() * 0.26, g = new THREE.BoxGeometry(a * 1.4, a * 0.8, a); g.rotateX(rnd() * 3); g.rotateY(rnd() * 3); const f = Math.sqrt(rnd()), th = rnd() * 6.3; g.translate(p.x + Math.cos(th) * f * 0.8, 0.06 + (1 - f) * 0.4, -p.y + Math.sin(th) * f * 0.6); add('stone', bake(arena, g, q % 4 ? [0.75, 0.68, 0.58] : [0.7, 0.36, 0.24])); }
    } else if (p.k === 'barricade') {
      for (let q = 0; q < 5; q++) { const g = new THREE.BoxGeometry(2.1, 0.17, 0.05); g.rotateZ((rnd() - 0.5) * 0.35); g.translate(p.x + (rnd() - 0.5) * 0.1, 0.2 + q * 0.21, -p.y + (q % 2 ? 0.1 : -0.1)); add('wood', bake(arena, g, [1.2, 0.95, 0.7])); }
      for (const q of [-0.8, 0.8]) add('wood', bake(arena, boxAt(p.x + q, p.y, 0, 0.12, 1.2, 0.12), [0.9, 0.7, 0.5])); add('plain', bake(arena, boxAt(p.x + 0.3, p.y + 0.3, 0, 0.55, 0.42, 0.2), [0.35, 0.16, 0.1]));
    } else {
      const long = p.w >= p.d, tint = CLOTHS[i % 4];
      add('wood', bake(arena, boxAt(p.x, p.y, 0.78, p.w, 0.08, p.d), [1.4, 1.15, 0.9]));
      add('plain', bake(arena, boxAt(p.x, p.y, 0.1, p.w - 0.1, 0.68, p.d - 0.1), tint));
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add('wood', bake(arena, boxAt(p.x + a * (p.w / 2 - 0.05), p.y + b * (p.d / 2 - 0.05), 0, 0.07, 2.25, 0.07)));
      // Toile rayée.
      const n = 8, len = (long ? p.w : p.d) + 0.4;
      for (let k = 0; k < n; k++) {
        const o = -len / 2 + (k + 0.5) * len / n, g = new THREE.BoxGeometry(long ? len / n : p.w + 0.5, 0.03, long ? p.d + 0.5 : len / n);
        g.translate(p.x + (long ? o : 0), 2.26, -(p.y + (long ? 0 : o))); add('plain', bake(arena, g, k % 2 ? [0.85, 0.8, 0.68] : tint));
      }
      // Épices en cônes et oranges.
      for (let k = 0; k < 5; k++) {
        const o = (k - 2) * (Math.max(p.w, p.d) / 5.4), g = k % 2 ? new THREE.SphereGeometry(0.14, 10, 8) : new THREE.ConeGeometry(0.17, 0.26, 14);
        g.translate(p.x + (long ? o : 0), k % 2 ? 0.96 : 1, -(p.y + (long ? 0 : o)));
        add('plain', bake(arena, g, [[0.95, 0.55, 0.08], [0.9, 0.4, 0.05], [0.7, 0.14, 0.06], [0.95, 0.5, 0.1], [0.5, 0.55, 0.12]][k]));
      }
    }
  });
  // ---------- Traces de la fuite : sang, papiers, flaques ----------
  for (const [x, y, k] of [[0.4, -26, 1], [-0.6, -21.5, 0], [0.5, -15, 1], [-2.6, -4, 0], [3.4, 3.2, 0], [1.8, -3.4, 1], [-5.8, -1.2, 1], [0.6, 12.6, 1], [-0.7, 16.8, 0], [0.3, 21, 1], [-1.8, 32, 0], [2.6, 32.6, 1], [12.2, -18, 0], [19.8, -21, 1], [16.4, -8.8, 1], [-13, -22, 1], [-15.6, 0, 0], [-19, 3, 1], [-10.4, 13.4, 0], [16.8, 5, 0], [14.6, 26.6, 1], [26.4, 14, 0], [-26.4, 14, 1], [-26.4, -10, 0], [26.6, -16, 1]]) {
    const w = 1.3 + rnd() * 0.8; card('decal', w, w, [k ? 0.5 : 0, 0, k ? 1 : 0.5, 1], (g) => { g.rotateY(rnd() * 6); g.translate(x, 0.013, -y); }, [1, 1, 1], true);
  }
  const puddle = []; for (const [x, y, r] of [[0.7, -22, 0.7], [-0.5, -12.2, 0.55], [2.6, 0.6, 0.8], [-2.4, 2.1, 0.9], [12, -19.4, 0.9], [19.6, -18.4, 0.7], [-12.9, -23, 0.7], [16.8, -9, 0.8], [-26.5, 6, 0.7], [0.4, 26.8, 0.9]]) { const g = new THREE.CircleGeometry(r, 18), p = g.attributes.position; for (let i = 1; i < p.count; i++) { const k = 0.7 + 0.5 * noise(i * 0.7 % 17, x); p.setXY(i, p.getX(i) * k, p.getY(i) * k * 0.7); } g.rotateX(-Math.PI / 2); g.translate(x, 0.01, -y); puddle.push(g); }
  group.add(new THREE.Mesh(mergeGeometries(puddle), new THREE.MeshBasicMaterial({ color: 0x23344c, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));

  // ---------- Fontaine ----------
  const F = M.fountain, zellige = canvasTex(256, 128, (x, W, H) => {
    const pal = ['#1f5fa8', '#e9e0c8', '#1c6b5c', '#c79a3a'];
    x.fillStyle = '#efe7d2'; x.fillRect(0, 0, W, H);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { x.save(); x.translate(i * 32 + 16, j * 32 + 16); x.fillStyle = pal[(i + 2 * j) % 4]; x.fillRect(-10, -10, 20, 20); x.rotate(Math.PI / 4); x.fillRect(-10, -10, 20, 20); x.fillStyle = '#efe7d2'; x.fillRect(-3, -3, 6, 6); x.restore(); }
  });
  zellige.wrapS = zellige.wrapT = THREE.RepeatWrapping; zellige.repeat.set(4, 1);
  const basin = new THREE.CylinderGeometry(F.r, F.r, F.h, 8, 2, true); basin.translate(F.x, F.h / 2, -F.y);
  group.add(new THREE.Mesh(bake(arena, basin), litMaterial({ map: zellige })));
  const rim = new THREE.RingGeometry(F.r - 0.22, F.r + 0.06, 8, 1); rim.rotateX(-Math.PI / 2); rim.rotateY(Math.PI / 2); rim.translate(F.x, F.h, -F.y); add('plaster', bake(arena, rim));
  const pillar = new THREE.LatheGeometry([[0.2, 0], [0.14, 0.3], [0.12, 1], [0.42, 1.2], [0.44, 1.26], [0.1, 1.24], [0.06, 1.6], [0, 1.62]].map(([a, b]) => new THREE.Vector2(a, b)), 16); pillar.translate(F.x, 0, -F.y); add('plaster', bake(arena, pillar));
  const water = new THREE.Mesh(new THREE.CircleGeometry(F.r - 0.1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a5566, transparent: true, opacity: 0.85 }));
  water.position.set(F.x, F.h - 0.14, -F.y); group.add(water);

  // ---------- Lanternes ----------
  const glowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 1, 32, 32, 32); g.addColorStop(0, 'rgba(255,226,160,1)'); g.addColorStop(0.2, 'rgba(255,170,70,.55)'); g.addColorStop(1, 'rgba(255,130,40,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  const bulbs = [];
  for (const [x, y, nx, ny] of M.lamps) {
    const b = new THREE.OctahedronGeometry(0.13); b.scale(1, 1.5, 1); b.translate(x, LAMP_H, -y); bulbs.push(b);
    add('plain', bake(arena, boxAt(x - nx * 0.15, y - ny * 0.15, LAMP_H + 0.24, Math.abs(nx) * 0.34 + 0.04, 0.04, Math.abs(ny) * 0.34 + 0.04), [0.3, 0.24, 0.18]));
    const s = new THREE.Sprite(glowMat); s.position.set(x, LAMP_H, -y); s.scale.setScalar(1.7); group.add(s);
  }
  group.add(new THREE.Mesh(mergeGeometries(bulbs), new THREE.MeshBasicMaterial({ color: 0xffd48a, fog: false })));

  // ---------- Assemblage : un maillage par matière et par morceau de carte ----------
  const plain = litMaterial({ side: THREE.DoubleSide }), decal = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const mats = {
    plaster: litMaterial({ map: plaster, side: THREE.DoubleSide }), stone: litMaterial({ map: plaster }), ochre: litMaterial({ map: ochre }), wood: litMaterial({ map: wood }), tiles: litMaterial({ map: tiles, color: 0x9fbf9a }), plain,
    door0: litMaterial({ map: doorTex(wood.image, 205) }), door1: litMaterial({ map: doorTex(wood.image, 150) }), win: litMaterial({ map: windowTex(false) }), winLit: new THREE.MeshBasicMaterial({ map: windowTex(true), color: 0xffe2c0 }),
    shop0: litMaterial({ map: shopTex(3) }), shop1: litMaterial({ map: shopTex(19) }), shutter: litMaterial({ map: shutterTex() }), rug: litMaterial({ map: rugTex() }), leaf: litMaterial({ map: leafTex(), alphaTest: 0.5, side: THREE.DoubleSide }), decal: litMaterial({ map: decalTex(), ...decal }),
  };
  for (const [k, chunks] of Object.entries(bins)) for (const list of chunks) {
    if (!list) continue;
    for (const g of list) { g.deleteAttribute('normal'); g.boundingBox = null; }
    const mesh = new THREE.Mesh(mergeGeometries(list), mats[k]); if (k === 'decal') mesh.renderOrder = 1; group.add(mesh); list.forEach((g) => g.dispose());
  }
  const floor = litMaterial({ map: cobble });
  for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) group.add(new THREE.Mesh(floorGeo(arena, -M.w / 2 + 14 * i, -M.d / 2 + 12 * j, -M.w / 2 + 14 * (i + 1), -M.d / 2 + 12 * (j + 1)), floor));

  // Ce que le joueur ne peut pas voir (rues cachées par les maisons, brume) n'est pas dessiné.
  for (const o of group.children) if (o.isMesh && !o.isInstancedMesh && o.position.lengthSq() === 0) { o.geometry.computeBoundingBox(); const c = o.geometry.boundingBox.getCenter(new THREE.Vector3()); o.geometry.translate(-c.x, -c.y, -c.z); o.position.copy(c); }
  const parts = [], see = viewer();
  for (const o of group.children) if (o.isMesh && !o.isInstancedMesh && o.material.fog !== false) { const p = o.position; o.geometry.computeBoundingBox(); const q = o.geometry.boundingBox; parts.push([o, q.min.x + p.x, -(q.max.z + p.z), q.max.x + p.x, -(q.min.z + p.z)]); }
  const at = { x: Infinity, y: 0, far: 0 };
  const cull = (x, y, far = 46) => {
    if (far === at.far && Math.hypot(x - at.x, y - at.y) < 0.35) return;
    Object.assign(at, { x, y, far }); see.look(x, y, far);
    for (const [o, x0, y0, x1, y1] of parts) o.visible = see.any(x0, y0, x1, y1);
  };

  return { cull, group, sky: skyTexture(), fog: new THREE.FogExp2(FOG, 0.045), lamps: M.lamps.map(([x, y]) => ({ x, y, h: LAMP_H })), torch };
}
