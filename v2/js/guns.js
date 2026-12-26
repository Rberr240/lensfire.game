// Armes modélisées en code (three.js), sans fichier externe : aucune licence tierce.
// Chaque arme est construite à l'échelle réelle (mètres), canon vers -Z, crosse vers +Z.
// Les pièces mobiles (culasse, chargeur, pompe, levier) sont des objets séparés pour
// les animations de tir et de rechargement.

import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';

// ---------- Textures et matériaux ----------

// Bruit fin pour la rugosité : évite l'aspect « plastique lisse ».
function noiseTexture(size = 128, base = 150, amp = 60, seed = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); const img = x.createImageData(size, size);
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < size * size; i++) {
    const v = base + (rnd() - 0.5) * amp;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4);
  return t;
}

// Veinage du bois (fusil à pompe).
function woodTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#6b3f22'; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 40; i++) {
    x.strokeStyle = `rgba(${40 + Math.random() * 30},${20 + Math.random() * 15},10,${0.25 + Math.random() * 0.35})`;
    x.lineWidth = 0.5 + Math.random() * 1.5;
    x.beginPath();
    const y = Math.random() * 64;
    x.moveTo(0, y);
    for (let k = 0; k <= 256; k += 16) x.lineTo(k, y + Math.sin(k / 40 + i) * 3 + (Math.random() - 0.5) * 2);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let MATS = null;
export function materials() {
  if (MATS) return MATS;
  const rough = noiseTexture(128, 150, 70, 3);
  const roughFine = noiseTexture(128, 190, 40, 7);
  MATS = {
    steel: new THREE.MeshStandardMaterial({ color: 0x2b2d31, metalness: 0.9, roughness: 0.42, roughnessMap: rough }),
    blued: new THREE.MeshStandardMaterial({ color: 0x30343c, metalness: 0.85, roughness: 0.32, roughnessMap: rough }),
    bright: new THREE.MeshStandardMaterial({ color: 0x8a8d92, metalness: 1, roughness: 0.25 }),
    polymer: new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.05, roughness: 0.78, roughnessMap: roughFine }),
    fde: new THREE.MeshStandardMaterial({ color: 0x7d6a4f, metalness: 0.05, roughness: 0.8, roughnessMap: roughFine }),
    wood: new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTexture(), metalness: 0, roughness: 0.55 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0e0e0f, metalness: 0, roughness: 0.95 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 1, roughness: 0.3 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x223a55, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.85 }),
    dot: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
  };
  return MATS;
}

// Environnement réfléchi par le métal : ciel clair, sol sombre, deux « fenêtres » lumineuses.
export function makeEnvironment(renderer) {
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const col = [];
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 10;
    const c = y > 0 ? new THREE.Color(0.55 + y * 0.35, 0.6 + y * 0.35, 0.68 + y * 0.32) : new THREE.Color(0.12, 0.11, 0.1).lerp(new THREE.Color(0.3, 0.28, 0.25), 1 + y);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const light = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const a = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), light); a.position.set(-4, 5, 3); a.lookAt(0, 0, 0); scene.add(a);
  const b = new THREE.Mesh(new THREE.PlaneGeometry(3, 6), light); b.position.set(6, 2, -2); b.lookAt(0, 0, 0); scene.add(b);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(scene, 0.03).texture;
  pm.dispose(); geo.dispose();
  return tex;
}

// ---------- Outils de géométrie ----------

// Profil 2D (u = vers l'avant, v = vers le haut), extrudé sur la largeur w, centré en X.
// Le résultat pointe vers -Z (u positif = devant).
function profile(points, w, bevel = 0.0015, holes = []) {
  const sh = new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const h of holes) sh.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u, v))));
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.0005, w - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -(w - bevel * 2) / 2);
  g.rotateY(Math.PI / 2); // u -> -z, profondeur -> x
  return g;
}
function box(w, h, d, x = 0, y = 0, z = 0) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }
// Cylindre couché le long de Z, de z0 à z1 (z négatif = devant).
function tube(r, z0, z1, y = 0, x = 0, seg = 16, r2 = r) {
  const g = new THREE.CylinderGeometry(r2, r, Math.abs(z1 - z0), seg);
  g.rotateX(Math.PI / 2); g.translate(x, y, (z0 + z1) / 2); return g;
}
// Rail Picatinny : une base et des créneaux.
function rail(z0, z1, y, w = 0.021) {
  const parts = [box(w, 0.006, Math.abs(z1 - z0), 0, y, (z0 + z1) / 2)];
  for (let z = Math.min(z0, z1) + 0.005; z < Math.max(z0, z1) - 0.004; z += 0.01) parts.push(box(w * 1.05, 0.004, 0.0052, 0, y + 0.005, z));
  return parts;
}
function merged(parts, mat) {
  const geos = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of geos) { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); }
  const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
  for (const g of parts) g.dispose();
  return m;
}
function group(entries) {
  const g = new THREE.Group();
  for (const [mat, parts] of entries) if (parts.length) g.add(merged(parts, mat));
  return g;
}

// ---------- Armes ----------
// Chaque fonction renvoie { root, parts: { slide?, mag?, pump?, bolt? }, muzzle: Vector3, eject: Vector3 }.

function pistol() {
  const M = materials();
  const root = new THREE.Group();
  // Carcasse (polymère) : rail sous le canon, pontet, poignée inclinée.
  const frame = profile([
    [0.0, 0.0], [0.17, 0.0], [0.175, -0.012], [0.12, -0.016], [0.11, -0.03], [0.095, -0.046],
    [0.06, -0.046], [0.055, -0.03], [0.045, -0.026], [0.02, -0.13], [-0.012, -0.132], [-0.02, -0.12],
    [-0.008, -0.03], [-0.03, -0.005], [-0.03, 0.0],
  ], 0.03, 0.002, [[[0.094, -0.019], [0.108, -0.02], [0.09, -0.04], [0.064, -0.04], [0.062, -0.022]]]);
  const grip = [];
  for (let i = 0; i < 6; i++) grip.push(box(0.031, 0.003, 0.012, 0, -0.045 - i * 0.014, 0.012 + i * 0.0028));
  root.add(group([[M.polymer, [frame, ...grip]]]));
  // Détente
  root.add(group([[M.steel, [box(0.005, 0.02, 0.006, 0, -0.03, -0.083)]]]));
  // Culasse (pièce mobile)
  const slide = group([
    [M.blued, [
      profile([[-0.032, 0.0], [0.178, 0.0], [0.182, 0.006], [0.182, 0.027], [0.174, 0.034], [-0.026, 0.034], [-0.032, 0.026]], 0.027, 0.0018),
      // Stries arrière et fenêtre d'éjection
      ...Array.from({ length: 7 }, (_, i) => box(0.0285, 0.026, 0.0018, 0, 0.017, 0.022 - i * 0.0045)),
    ]],
    [M.steel, [box(0.006, 0.006, 0.006, 0, 0.037, -0.17), box(0.016, 0.006, 0.005, 0, 0.037, 0.02)]],
    [M.bright, [box(0.0005, 0.012, 0.035, 0.0137, 0.022, -0.06)]],
  ]);
  root.add(slide);
  // Canon visible à la bouche
  root.add(group([[M.steel, [tube(0.0065, -0.181, -0.17, 0.016)]], [M.rubber, [tube(0.0045, -0.1815, -0.175, 0.016)]]]));
  // Chargeur (pièce mobile) : semelle visible sous la poignée
  const mag = group([[M.polymer, [profile([[-0.012, -0.132], [0.02, -0.132], [0.024, -0.142], [-0.016, -0.142]], 0.028, 0.0015)]], [M.steel, [box(0.022, 0.09, 0.02, 0, -0.085, -0.004)]]]);
  root.add(mag);
  return { root, parts: { slide, mag }, muzzle: new THREE.Vector3(0, 0.016, -0.19), eject: new THREE.Vector3(0.016, 0.026, -0.02), kind: 'pistol' };
}

function rifle() {
  const M = materials();
  const root = new THREE.Group();
  // Boîtier de culasse supérieur + inférieur, garde-main, crosse, poignée.
  const upper = profile([[-0.13, 0.0], [0.19, 0.0], [0.19, 0.045], [-0.1, 0.045], [-0.13, 0.03]], 0.034, 0.002);
  const lower = profile([[-0.1, -0.045], [0.12, -0.045], [0.14, -0.005], [0.14, 0.0], [-0.12, 0.0], [-0.12, -0.02]], 0.03, 0.002);
  const guard = profile([[0.04, -0.045], [0.1, -0.045], [0.1, -0.05], [0.035, -0.05]], 0.012, 0.001);
  const handguard = tube(0.022, -0.19, -0.56, 0.022, 0, 8);
  const slots = [];
  for (let i = 0; i < 6; i++) for (const sgn of [-1, 1]) slots.push(box(0.003, 0.01, 0.03, sgn * 0.021, 0.022, -0.23 - i * 0.05));
  root.add(group([
    [M.steel, [upper, ...rail(-0.12, 0.17, 0.048), ...rail(-0.19, -0.55, 0.046)]],
    [M.polymer, [lower, guard]],
    [M.fde, [handguard]],
    [M.rubber, slots],
  ]));
  // Poignée pistolet et crosse réglable
  root.add(group([
    [M.polymer, [
      profile([[0.06, -0.04], [0.105, -0.04], [0.085, -0.14], [0.05, -0.145], [0.045, -0.13]], 0.03, 0.003),
      tube(0.016, 0.12, 0.33, 0.008, 0, 10),
      profile([[0.2, 0.025], [0.42, 0.04], [0.43, -0.07], [0.38, -0.075], [0.23, -0.02], [0.2, -0.01]], 0.036, 0.004),
    ]],
    [M.rubber, [profile([[0.42, 0.042], [0.44, 0.042], [0.45, -0.072], [0.43, -0.074]], 0.038, 0.002)]],
  ]));
  // Canon, bloc de visée, cache-flamme
  root.add(group([
    [M.blued, [tube(0.0085, -0.56, -0.74, 0.022, 0, 12), tube(0.011, -0.74, -0.8, 0.022, 0, 8), box(0.02, 0.03, 0.025, 0, 0.055, -0.5)]],
    [M.steel, [box(0.003, 0.02, 0.003, 0, 0.078, -0.5)]],
  ]));
  // Viseur point rouge
  root.add(group([
    [M.polymer, [tube(0.017, -0.02, -0.075, 0.078, 0, 16), box(0.022, 0.012, 0.05, 0, 0.058, -0.047)]],
    [M.glass, [tube(0.014, -0.073, -0.077, 0.078, 0, 16)]],
    [M.dot, [box(0.002, 0.002, 0.001, 0, 0.078, -0.03)]],
  ]));
  // Levier d'armement (mobile) et chargeur courbe (mobile)
  const bolt = group([[M.steel, [box(0.026, 0.008, 0.02, 0, 0.04, 0.135)]]]);
  root.add(bolt);
  const magPts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; magPts.push([-0.03 - t * 0.055 + 0.03 * t * t, -0.045 - t * 0.17]); }
  for (let i = 8; i >= 0; i--) { const t = i / 8; magPts.push([0.03 - t * 0.04 + 0.03 * t * t, -0.045 - t * 0.17]); }
  const mag = group([[M.steel, [profile(magPts.map(([u, v]) => [u - 0.0, v]), 0.022, 0.002)]], [M.polymer, [box(0.026, 0.012, 0.075, 0, -0.218, 0.03)]]]);
  mag.position.z = 0.0;
  root.add(mag);
  return { root, parts: { mag, bolt }, muzzle: new THREE.Vector3(0, 0.022, -0.81), eject: new THREE.Vector3(0.02, 0.03, -0.02), kind: 'rifle' };
}

function shotgun() {
  const M = materials();
  const root = new THREE.Group();
  root.add(group([
    [M.blued, [
      profile([[-0.15, -0.035], [0.12, -0.035], [0.12, 0.035], [-0.13, 0.035], [-0.15, 0.02]], 0.038, 0.003),
      tube(0.011, -0.15, -0.78, 0.018, 0, 14),
      tube(0.01, -0.15, -0.68, -0.012, 0, 12),
      box(0.012, 0.008, 0.6, 0, 0.031, -0.46),
    ]],
    [M.bright, [tube(0.0022, -0.765, -0.77, 0.032, 0, 8)]],
    [M.steel, [box(0.004, 0.02, 0.006, 0, -0.043, 0.06)]],
    [M.wood, [profile([[0.12, 0.03], [0.5, 0.03], [0.52, -0.09], [0.46, -0.1], [0.22, -0.06], [0.16, -0.11], [0.12, -0.11], [0.13, -0.035]], 0.038, 0.004)]],
    [M.rubber, [profile([[0.5, 0.032], [0.525, 0.032], [0.545, -0.092], [0.52, -0.094]], 0.04, 0.002)]],
  ]));
  // Pompe (mobile) en bois avec rainures
  const ridges = [];
  for (let i = 0; i < 9; i++) ridges.push(tube(0.0205, -0.3 - i * 0.022, -0.307 - i * 0.022, -0.008, 0, 14));
  const pump = group([[M.wood, [tube(0.02, -0.28, -0.5, -0.008, 0, 14)]], [M.polymer, ridges]]);
  root.add(pump);
  return { root, parts: { pump }, muzzle: new THREE.Vector3(0, 0.018, -0.79), eject: new THREE.Vector3(0.02, 0.01, -0.02), kind: 'shotgun' };
}

function sniper() {
  const M = materials();
  const root = new THREE.Group();
  const flutes = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; flutes.push(box(0.002, 0.002, 0.3, Math.cos(a) * 0.0105, 0.02 + Math.sin(a) * 0.0105, -0.55)); }
  root.add(group([
    [M.steel, [tube(0.018, 0.08, -0.18, 0.02, 0, 16), tube(0.011, -0.18, -0.92, 0.02, 0, 14), tube(0.016, -0.92, -0.98, 0.02, 0, 8)]],
    [M.rubber, flutes],
    [M.polymer, [
      profile([[-0.38, -0.01], [0.12, -0.005], [0.17, -0.02], [0.24, -0.02], [0.3, 0.02], [0.52, 0.02], [0.54, -0.11], [0.48, -0.12], [0.33, -0.07], [0.27, -0.1], [0.2, -0.13], [0.15, -0.13], [0.14, -0.04], [-0.38, -0.035]], 0.05, 0.005,
        [[[0.2, -0.04], [0.26, -0.04], [0.24, -0.09], [0.19, -0.1]]]),
    ]],
    [M.rubber, [profile([[0.52, 0.022], [0.55, 0.022], [0.57, -0.112], [0.54, -0.114]], 0.052, 0.002)]],
    [M.steel, [box(0.004, 0.02, 0.006, 0, -0.03, 0.12)]],
  ]));
  // Lunette : corps, tourelles, cloches avant/arrière, verres
  root.add(group([
    [M.blued, [
      tube(0.0135, -0.25, 0.1, 0.075, 0, 20), tube(0.021, -0.32, -0.25, 0.075, 0, 20, 0.0135), tube(0.021, -0.36, -0.32, 0.075, 0, 20),
      tube(0.019, 0.1, 0.14, 0.075, 0, 20, 0.0135), tube(0.019, 0.14, 0.17, 0.075, 0, 20),
      box(0.012, 0.02, 0.012, 0, 0.097, -0.07), box(0.02, 0.012, 0.012, 0.022, 0.075, -0.07),
      box(0.02, 0.04, 0.015, 0, 0.045, -0.2), box(0.02, 0.04, 0.015, 0, 0.045, 0.05),
    ]],
    [M.glass, [tube(0.019, -0.358, -0.36, 0.075, 0, 20), tube(0.017, 0.168, 0.17, 0.075, 0, 20)]],
  ]));
  // Levier de culasse (mobile)
  const bolt = group([[M.bright, [box(0.045, 0.006, 0.006, 0.03, 0.02, 0.05)]], [M.polymer, [new THREE.SphereGeometry(0.009, 10, 8).translate(0.055, 0.015, 0.05)]]]);
  root.add(bolt);
  const mag = group([[M.steel, [box(0.03, 0.05, 0.07, 0, -0.04, -0.02)]]]);
  root.add(mag);
  return { root, parts: { bolt, mag }, muzzle: new THREE.Vector3(0, 0.02, -0.99), eject: new THREE.Vector3(0.02, 0.03, 0.02), kind: 'sniper' };
}

export const BUILDERS = { pistol, rifle, shotgun, sniper };

// Douille éjectée (géométrie partagée).
let SHELL = null;
export function shellMesh(kind) {
  const M = materials();
  if (!SHELL) SHELL = { brass: new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 8).rotateZ(Math.PI / 2), red: new THREE.CylinderGeometry(0.009, 0.009, 0.05, 10).rotateZ(Math.PI / 2) };
  return kind === 'shotgun' ? new THREE.Mesh(SHELL.red, new THREE.MeshStandardMaterial({ color: 0xa3161a, roughness: 0.6 })) : new THREE.Mesh(SHELL.brass, M.brass);
}
