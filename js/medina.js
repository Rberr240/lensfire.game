// Décor de la ruelle de médina, de nuit : murs à la chaux, zelliges, lanternes, fontaine.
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
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <project_vertex>', '#include <project_vertex>\nvP = mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform float uTorch;')
      .replace('#include <color_fragment>', `
        vec3 albedo = diffuseColor.rgb;
        #include <color_fragment>
        vec3 dir = normalize(vP); float dist = length(vP);
        vec3 nn = normalize(cross(dFdx(vP), dFdy(vP)));
        float lum = dot(albedo, vec3(.33));
        nn = normalize(nn - (dFdx(lum) * normalize(dFdx(vP)) + dFdy(lum) * normalize(dFdy(vP))) * 1.6);
        float cone = smoothstep(.86, .985, -dir.z);
        diffuseColor.rgb += albedo * vec3(1., .95, .84) * uTorch * cone * max(dot(nn, -dir), 0.) * 2.4 / (1. + dist * dist * .035);`);
  };
  m.customProgramCacheKey = () => 'medina-lit';
  return m;
}

// Éclairage en un point : lune + lanternes visibles.
function lightAt(arena, x, y, h, nx, ny, nh, soft = 1) {
  const c = [...AMBIENT];
  const moon = Math.max(0, nx * -0.4 + ny * -0.3 + nh * 0.86) * 0.16;
  c[0] += moon * 0.6; c[1] += moon * 0.8; c[2] += moon * 1.2;
  const p = { x: x + nx * 0.06, y: y + ny * 0.06 };
  for (const [lx, ly] of M.lamps) {
    const dx = lx - p.x, dy = ly - p.y, dh = LAMP_H - h, d2 = dx * dx + dy * dy + dh * dh;
    if (d2 > 130) continue;
    const d = Math.sqrt(d2), nl = Math.max(0.12, (nx * dx + ny * dy + nh * dh) / d);
    if (wallBetween(arena, { x: lx, y: ly }, p) !== null) continue;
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
    const ao = 0.55 + 0.45 * Math.min(1, h / 0.7);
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
  return g;
}

function floorGeo(arena) {
  const s = 0.5, nx = M.w / s, ny = M.d / s, pos = [], uv = [], col = [], idx = [];
  const inside = (x, y, m) => M.blocks.some(([a, b, c, d]) => x > a - m && x < c + m && y > b - m && y < d + m);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = -M.w / 2 + i * s, y = -M.d / 2 + j * s;
    pos.push(x, 0, -y); uv.push(x / 2.6, y / 2.6);
    const l = lightAt(arena, x, y, 0, 0, 0, 1);
    const near = inside(x, y, 0.45) || Math.abs(x) > M.w / 2 - 0.45 || Math.abs(y) > M.d / 2 - 0.45;
    const ao = near ? 0.6 : 1;
    col.push(l[0] * ao, l[1] * ao, l[2] * ao);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}

// Colore une géométrie quelconque (déjà placée) avec l'éclairage du lieu.
function bake(arena, g, tint = [1, 1, 1]) {
  const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const l = lightAt(arena, p.getX(i), -p.getZ(i), p.getY(i), n.getX(i), -n.getZ(i), n.getY(i));
    for (let k = 0; k < 3; k++) col[i * 3 + k] = l[k] * tint[k];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('normal');
  return g.index ? g.toNonIndexed() : g;
}
function boxAt(x, y, h0, w, h, d, r = 0) {
  const g = new THREE.BoxGeometry(w, h, d); g.rotateY(r); g.translate(x, h0 + h / 2, -y); return g;
}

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

const TINT = {
  white: { low: [0.36, 0.55, 0.78], high: [0.92, 0.92, 0.9], map: 'plaster' },
  blue: { low: [0.2, 0.42, 0.72], high: [0.46, 0.66, 0.86], map: 'plaster' },
  ochre: { low: [0.75, 0.62, 0.5], high: [1.25, 1.12, 0.92], map: 'ochre' },
};

let cache = null;
export function build() { cache ||= make(); return cache; }

async function make() {
  const loader = new THREE.TextureLoader();
  const load = async (f) => { const t = await loader.loadAsync(url(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const [plaster, ochre, cobble, wood, tiles] = await Promise.all(['plaster', 'ochre', 'cobble', 'wood', 'tiles'].map(load));
  const arena = medinaArena(), rnd = seeded(5), group = new THREE.Group();
  const bins = { plaster: [], ochre: [], wood: [], tiles: [], cloth: [], metal: [], clay: [] };
  const add = (k, g) => bins[k].push(g.index ? g.toNonIndexed() : g);

  // ---------- Murs ----------
  const doors = [], windows = [[], []];
  const facade = (x0, y0, x1, y1, nx, ny, hue, H) => {
    const T = TINT[hue];
    add(T.map, wallGeo(arena, x0, y0, x1, y1, 0, 1.3, nx, ny, T.low, 2.4));
    add(T.map, wallGeo(arena, x0, y0, x1, y1, 1.3, H, nx, ny, T.high, 2.4));
    const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, r = Math.atan2(nx, -ny);
    // Génoise de tuiles en haut du mur.
    const mx = (x0 + x1) / 2 + nx * 0.16, my = (y0 + y1) / 2 + ny * 0.16;
    const eave = new THREE.BoxGeometry(L + 0.3, 0.12, 0.55, Math.ceil(L), 1, 1); eave.rotateX(0.35); eave.rotateY(r); eave.translate(mx, H - 0.05, -my);
    add('tiles', bake(arena, eave));
    for (let s = 1.6; s < L - 1.2; s += 2.7 + rnd()) {
      const px = x0 + ux * s + nx * 0.03, py = y0 + uy * s + ny * 0.03;
      const blocked = M.lamps.some(([lx, ly]) => Math.hypot(lx - px, ly - py) < 1.1) || M.props.some((q) => Math.hypot(q.x - px, q.y - py) < 1.3);
      if (!blocked && rnd() < 0.45) { const g = new THREE.PlaneGeometry(1.5, 2.25, 2, 3); g.rotateY(r); g.translate(px, 1.125, -py); doors.push(bake(arena, g)); }
      if (rnd() < 0.6) {
        const lit = rnd() < 0.35, g = new THREE.PlaneGeometry(0.8, 1.2); g.rotateY(r); g.translate(px, 3.6, -py);
        const b = bake(arena, g); if (lit) b.attributes.color.array.fill(1.25); windows[lit ? 1 : 0].push(b);
      }
    }
  };
  M.blocks.forEach(([x0, y0, x1, y1, hue], i) => {
    const H = 4.8 + (i * 37 % 10) / 10;
    facade(x0, y0, x1, y0, 0, -1, hue, H); facade(x1, y0, x1, y1, 1, 0, hue, H);
    facade(x1, y1, x0, y1, 0, 1, hue, H); facade(x0, y1, x0, y0, -1, 0, hue, H);
  });
  const X = M.w / 2, Y = M.d / 2;
  facade(-X, -Y, X, -Y, 0, 1, 'white', 5.6); facade(X, -Y, X, Y, -1, 0, 'ochre', 5.4);
  facade(X, Y, -X, Y, 0, -1, 'blue', 5.6); facade(-X, Y, -X, -Y, 1, 0, 'white', 5.2);

  // ---------- Passages couverts au-dessus des ruelles (sabats) ----------
  for (const [x, y, w, d] of [[0, -12.4, 3.4, 1.6], [0, 9.6, 3.6, 1.4], [-11.25, -1, 3.5, 1.5], [11.25, 3.6, 3.5, 1.5]]) {
    const s = new THREE.Shape(); const hw = w / 2;
    s.moveTo(-hw, 2.2); s.lineTo(-hw, 4.3); s.lineTo(hw, 4.3); s.lineTo(hw, 2.2);
    s.absarc(0, 2.2, hw * 0.98, 0, Math.PI, false);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 18 });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.4, uv.getY(i) / 2.4);
    g.translate(x, 0, -y - d / 2); add('plaster', bake(arena, g, [0.92, 0.9, 0.86]));
    add('tiles', bake(arena, boxAt(x, y, 4.28, w, 0.14, d + 0.4)));
  }

  // ---------- Objets ----------
  const cloths = [[0.75, 0.16, 0.12], [0.85, 0.6, 0.16], [0.12, 0.42, 0.36], [0.2, 0.3, 0.65]];
  M.props.forEach((p, i) => {
    if (p.k === 'crate') { add('wood', bake(arena, boxAt(p.x, p.y, 0, p.w, p.h, p.d), [1.3, 1.1, 0.85])); }
    else if (p.k === 'barrel') {
      const prof = [[0, 0], [0.24, 0], [0.31, 0.3], [0.32, 0.48], [0.31, 0.66], [0.24, 0.95], [0, 0.95]].map(([a, b]) => new THREE.Vector2(a, b));
      const g = new THREE.LatheGeometry(prof, 14); g.translate(p.x, 0, -p.y); add('wood', bake(arena, g, [1.1, 0.85, 0.6]));
      for (const h of [0.22, 0.7]) { const b = new THREE.CylinderGeometry(0.325, 0.325, 0.05, 14, 1, true); b.translate(p.x, h, -p.y); add('metal', bake(arena, b, [0.35, 0.33, 0.32])); }
    } else if (p.k === 'jar') {
      const prof = [[0, 0], [0.13, 0], [0.25, 0.28], [0.22, 0.5], [0.1, 0.62], [0.14, 0.75]].map(([a, b]) => new THREE.Vector2(a, b));
      const g = new THREE.LatheGeometry(prof, 16); g.translate(p.x, 0, -p.y); add('clay', bake(arena, g, i % 2 ? [0.72, 0.36, 0.2] : [0.25, 0.42, 0.5]));
    } else {
      const long = p.w >= p.d, tint = cloths[i % 4];
      add('wood', bake(arena, boxAt(p.x, p.y, 0.78, p.w, 0.08, p.d), [1.4, 1.15, 0.9]));
      add('cloth', bake(arena, boxAt(p.x, p.y, 0.1, p.w - 0.1, 0.68, p.d - 0.1), tint));
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add('wood', bake(arena, boxAt(p.x + a * (p.w / 2 - 0.05), p.y + b * (p.d / 2 - 0.05), 0, 0.07, 2.25, 0.07)));
      // Toile rayée.
      const n = 8, len = (long ? p.w : p.d) + 0.4;
      for (let k = 0; k < n; k++) {
        const o = -len / 2 + (k + 0.5) * len / n, g = new THREE.BoxGeometry(long ? len / n : p.w + 0.5, 0.03, long ? p.d + 0.5 : len / n);
        g.translate(p.x + (long ? o : 0), 2.26, -(p.y + (long ? 0 : o))); add('cloth', bake(arena, g, k % 2 ? [0.85, 0.8, 0.68] : tint));
      }
      // Épices en cônes et oranges.
      for (let k = 0; k < 5; k++) {
        const o = (k - 2) * (Math.max(p.w, p.d) / 5.4), g = k % 2 ? new THREE.SphereGeometry(0.14, 10, 8) : new THREE.ConeGeometry(0.17, 0.26, 14);
        g.translate(p.x + (long ? o : 0), k % 2 ? 0.96 : 1, -(p.y + (long ? 0 : o)));
        add('clay', bake(arena, g, [[0.95, 0.55, 0.08], [0.9, 0.4, 0.05], [0.7, 0.14, 0.06], [0.95, 0.5, 0.1], [0.5, 0.55, 0.12]][k]));
      }
    }
  });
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
    const b = new THREE.OctahedronGeometry(0.13); b.scale(1, 1.5, 1); b.translate(x, LAMP_H, -y); bulbs.push(b.toNonIndexed());
    add('metal', bake(arena, boxAt(x - nx * 0.15, y - ny * 0.15, LAMP_H + 0.24, Math.abs(nx) * 0.34 + 0.04, 0.04, Math.abs(ny) * 0.34 + 0.04), [0.3, 0.24, 0.18]));
    const s = new THREE.Sprite(glowMat); s.position.set(x, LAMP_H, -y); s.scale.setScalar(1.7); group.add(s);
  }
  group.add(new THREE.Mesh(mergeGeometries(bulbs), new THREE.MeshBasicMaterial({ color: 0xffd48a, fog: false })));

  // ---------- Assemblage : un seul maillage par matière ----------
  const put = (list, mat) => { if (!list.length) return; for (const g of list) g.deleteAttribute('normal'); group.add(new THREE.Mesh(mergeGeometries(list), mat)); list.forEach((g) => g.dispose()); };
  put(bins.plaster, litMaterial({ map: plaster, side: THREE.DoubleSide })); put(bins.ochre, litMaterial({ map: ochre }));
  put(bins.wood, litMaterial({ map: wood })); put(bins.tiles, litMaterial({ map: tiles, color: 0x9fbf9a }));
  const plain = litMaterial({ side: THREE.DoubleSide });
  put([...bins.cloth, ...bins.metal, ...bins.clay], plain);
  put(doors.filter((_, i) => i % 2), litMaterial({ map: doorTex(wood.image, 205) })); put(doors.filter((_, i) => !(i % 2)), litMaterial({ map: doorTex(wood.image, 150) }));
  put(windows[0], litMaterial({ map: windowTex(false) })); put(windows[1], litMaterial({ map: windowTex(true) }));
  group.add(new THREE.Mesh(floorGeo(arena), litMaterial({ map: cobble })));

  return { group, sky: skyTexture(), fog: new THREE.FogExp2(FOG, 0.045), lamps: M.lamps.map(([x, y]) => ({ x, y, h: LAMP_H })), torch };
}
