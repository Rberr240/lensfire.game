// Le zombie : corps sculpté (tools/sculpt_zombie.py), matériaux variés et animations calculées.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';

const URL_ = 'assets/models/zombie/zombie.glb';
const R = Math.PI / 180;

// ---------- Animations : angles (degrés) des os, clé par clé ----------
// Repère : le zombie regarde +z ; x+ penche vers l'avant (tronc, tête) et recule un membre qui pend.
const euler = new THREE.Euler(), quat = new THREE.Quaternion();
function clip(name, dur, steps, pose, move) {
  const times = Array.from({ length: steps + 1 }, (_, i) => (i / steps) * dur), rot = {}, pos = [];
  for (const t of times) {
    const p = pose(t / dur);
    for (const [b, [x, y, z]] of Object.entries(p)) { quat.setFromEuler(euler.set(x * R, y * R, z * R, 'YXZ')); (rot[b] ||= []).push(quat.x, quat.y, quat.z, quat.w); }
    pos.push(...move(t / dur));
  }
  const tr = Object.entries(rot).map(([b, v]) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, v));
  tr.push(new THREE.VectorKeyframeTrack('hips.position', times, pos));
  return new THREE.AnimationClip(name, dur, tr);
}
const TAU = Math.PI * 2, S = (t, o = 0) => Math.sin((t + o) * TAU), mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const HIP = 0.95, THIGH = 0.4, SHIN = 0.405, SOLE = 0.145; // SOLE : cheville + écart hanche-bassin
// Hauteur du bassin pour que le pied le plus bas touche le sol.
const ground = (p) => SOLE + Math.max(...['L', 'R'].map((s) => { const a = (p.hips[0] + p[`leg${s}`][0]) * R; return THIGH * Math.cos(a) + SHIN * Math.cos(a + p[`shin${s}`][0] * R); }));

// Marche traînante : la jambe droite suit mal, le tronc bascule, les bras tendus vers la proie.
function gait(t, { stride, knee, lean, reach, sway, drag }) {
  const l = S(t), r = S(t, 0.5);
  return {
    hips: [lean * 0.3, l * 5, l * sway * 0.5], spine: [lean * 0.4, -l * 4, -l * sway * 0.4], chest: [lean * 0.5 + S(t * 2) * 1.5, -l * 6, -l * sway * 0.6],
    neck: [-lean * 0.5, l * 3, 7], head: [-lean * 0.45 + S(t * 2, 0.2) * 3, l * 5, 9 + S(t, 0.3) * 4],
    legL: [-l * stride, 0, -2], shinL: [6 + Math.max(0, S(t, 0.3)) * knee, 0, 0], footL: [-4 + Math.max(0, -l) * 14, 0, 0],
    legR: [-r * stride * drag, -8, 3], shinR: [10 + Math.max(0, S(t, 0.8)) * knee * drag, 0, 0], footR: [-2 + Math.max(0, -r) * 20, -10, 0],
    armL: [-reach + r * 6, -24, 14 + S(t, 0.1) * 3], foreL: [-26 + S(t, 0.2) * 5, 0, 8], handL: [22 + S(t * 2) * 6, 0, 0],
    armR: [-reach * 0.62 + l * 8, 20, -12 + S(t, 0.4) * 3], foreR: [-42 + S(t, 0.6) * 6, 0, -10], handR: [30 + S(t * 2, 0.4) * 6, 0, 0],
  };
}
function makeClips() {
  const walkP = { stride: 21, knee: 34, lean: 15, reach: 66, sway: 10, drag: 0.72 }, runP = { stride: 31, knee: 62, lean: 27, reach: 58, sway: 7, drag: 0.95 };
  const idle = (t) => ({ ...gait(0, { ...walkP, stride: 0, knee: 0, reach: 14 }), chest: [11 + S(t) * 2.5, S(t, 0.2) * 4, S(t) * 3], head: [6 + S(t, 0.3) * 5, S(t) * 14, 14], armL: [-10 + S(t) * 3, 0, 8], armR: [-6 + S(t, 0.4) * 3, 0, -8], foreL: [-18, 0, 0], foreR: [-22, 0, 0] });
  // Coup : les bras montent (élan), puis griffent vers l'avant pendant que le buste plonge.
  const attack = (t) => {
    const up = ease(t / 0.38) * (1 - ease((t - 0.40) / 0.16)), hit = ease((t - 0.40) / 0.16) * (1 - ease((t - 0.66) / 0.34));
    const p = gait(0, { ...walkP, stride: 0, knee: 0 });
    return { ...p, hips: [4 + hit * 10, up * 10 - hit * 12, 0], spine: [6 - up * 12 + hit * 14, up * 8 - hit * 10, 0], chest: [8 - up * 14 + hit * 16, up * 12 - hit * 14, 0], neck: [-6 - hit * 12, 0, 6], head: [-8 + up * 10 - hit * 20, 0, 8],
      legL: [-14 - hit * 12, 0, -2], shinL: [16 + hit * 12, 0, 0], legR: [14 + hit * 6, -8, 3], shinR: [14, 0, 0],
      armR: [mix(-52, -150, up) + hit * -28, 0, -16 + up * 4], foreR: [-34 - up * 40 + hit * 26, 0, -8], handR: [20 - up * 30 + hit * 30, 0, 0],
      armL: [-68 - up * 40 - hit * 14, 0, 16], foreL: [-30 - up * 30 + hit * 20, 0, 8], handL: [18 + hit * 20, 0, 0] };
  };
  // Mort : le choc rejette le buste, les genoux lâchent, le corps tombe sur le dos.
  const die = (t) => {
    const a = ease(t / 0.22), b = ease((t - 0.14) / 0.42), c = ease((t - 0.42) / 0.36), bounce = Math.sin(Math.min(1, Math.max(0, (t - 0.76) / 0.2)) * Math.PI) * 3;
    return { hips: [mix(0, -86, c) - a * 8 * (1 - c) + bounce, 0, b * 5], spine: [-a * 14 * (1 - c), 0, 0], chest: [-a * 18 * (1 - c) - c * 4, a * 14, 0], neck: [a * 16 * (1 - c), 0, 0], head: [-a * 24 + c * 14, c * 34, 0],
      legL: [-b * 52 + c * 34, 0, -c * 10], shinL: [b * 92 - c * 62, 0, 0], footL: [c * 30, 0, 0], legR: [-b * 44 + c * 38, -6, c * 14], shinR: [b * 86 - c * 74, 0, 0], footR: [c * 30, 0, 0],
      armL: [mix(-66, -20, b), 0, 14 + c * 52], foreL: [-26 - a * 20 + c * 20, 0, 0], handL: [20, 0, 0], armR: [mix(-40, -30, b), 0, -12 - c * 66], foreR: [-42 + c * 10, 0, 0], handR: [20, 0, 0] };
  };
  // Survivant (joueur) : buste droit, arme tenue à deux mains devant lui.
  const aimArms = { armR: [-38, 6, 4], foreR: [-62, 34, 0], handR: [0, 0, 0], armL: [-62, -30, 0], foreL: [-26, -34, 0], handL: [0, 0, 0] };
  const guard = (t) => ({ hips: [2, 0, 0], spine: [2, 0, 0], chest: [4 + S(t) * 1.4, 0, 0], neck: [0, 0, 0], head: [-2 + S(t, 0.3), S(t) * 5, 0], legL: [-9, 6, -4], shinL: [12, 0, 0], footL: [-3, 0, 0], legR: [8, -8, 4], shinR: [9, 0, 0], footR: [-6, 0, 0], ...aimArms });
  const march = (t) => { const l = S(t), r = -l; return { ...guard(0), hips: [5, l * 5, l * 2], spine: [3, -l * 3, 0], chest: [5 + S(t * 2) * 1.2, -l * 2, 0], head: [-6, 0, 0],
    legL: [-l * 27, 0, -1], shinL: [7 + Math.max(0, S(t, 0.3)) * 50, 0, 0], footL: [-3 + Math.max(0, -l) * 18, 0, 0], legR: [-r * 27, 0, 1], shinR: [7 + Math.max(0, S(t, 0.8)) * 50, 0, 0], footR: [-3 + Math.max(0, -r) * 18, 0, 0] }; };
  return [
    clip('guard', 3.2, 16, guard, (t) => [0, ground(guard(t)), 0]),
    clip('march', 0.72, 20, march, (t) => [0, ground(march(t)), 0]),
    clip('walk', 1.7, 24, (t) => gait(t, walkP), (t) => [S(t, 0.05) * 0.03, ground(gait(t, walkP)), 0]),
    clip('sprint', 1.12, 20, (t) => gait(t, runP), (t) => [S(t, 0.05) * 0.02, ground(gait(t, runP)) + Math.abs(S(t, 0.25)) * 0.02, 0]),
    clip('idle', 3.6, 24, idle, (t) => [S(t) * 0.015, ground(idle(t)), 0]),
    clip('attack-melee-right', 1.15, 26, attack, (t) => [0, ground(attack(t)), ease((t - 0.38) / 0.16) * (1 - ease((t - 0.66) / 0.34)) * 0.14]),
    clip('die', 1.25, 28, die, (t) => { const b = ease((t - 0.14) / 0.42), c = ease((t - 0.42) / 0.36); return [0, mix(mix(HIP, 0.52, b), 0.13, c), -b * 0.12 - c * 0.2]; }),
  ];
}

// Vitesse au sol (m/s) à laquelle les pieds ne glissent pas, pour la taille 1.
export const GAIT_SPEED = { walk: 0.62, sprint: 1.4, march: 2.1 };

// ---------- Chargement unique (jeu et cinématique) ----------
let promise = null;
export function loadZombieModel() {
  promise ||= new GLTFLoader().loadAsync(URL_).then((gltf) => ({ template: gltf.scene, clips: makeClips(), lift: 0, modelH: 1.8 }));
  return promise;
}

// ---------- Allure : chaque zombie a sa peau, ses vêtements et ses proportions ----------
const LOOKS = {
  shirt: [0x6b6f63, 0x7d3a30, 0x35506b, 0x8b8374, 0x4c5a3a, 0x9a8a5c, 0x54435c], pants: [0x33383f, 0x4a4032, 0x2b3a4c, 0x55524a, 0x3a2f2a], skin: [[1, 1, 1], [0.86, 0.95, 0.88], [1.14, 1.02, 0.95], [0.92, 0.98, 1.12]],
  runner: { shirt: [0x5e2a24, 0x6e4a2c], pants: [0x26282c, 0x3b2222], skin: [[1.18, 0.86, 0.8]] },
  brute: { shirt: [0x2c3a48, 0x3b3f34], pants: [0x22262b, 0x2f2a24], skin: [[0.82, 0.95, 1.08]] },
  survivor: { pants: [0x3a4038, 0x33383f, 0x4a4438], skin: [[0.78, 0.55, 0.4]] },
  boss: { shirt: [0x2a0d0b], pants: [0x17130f], skin: [[0.78, 0.5, 0.46]] },
};
// Largeur des os par type : [buste, bras, jambes, tête].
const BUILD = { walker: [1, 1, 1, 1], runner: [0.9, 0.9, 0.92, 1], brute: [1.26, 1.32, 1.16, 0.86], boss: [1.34, 1.45, 1.2, 0.84] };
const pick = (a, r) => a[Math.floor(r() * a.length) % a.length];

// Un joueur : même corps, propre et équipé (casque, lunettes, foulard, gilet, sac, arme), à la couleur de sa tenue.
export function dressSurvivor(root, color, rng = Math.random) {
  dressZombie(root, 'survivor', rng, color);
  const mat = (c, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const add = (bone, geo, m, x, y, z, rx = 0) => { const b = root.getObjectByName(bone); if (!b) return; const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; b.add(o); };
  // Boîte aux coins arrondis.
  const soft = (w, h, d, r) => { const g = new THREE.BoxGeometry(w, h, d, 6, 6, 6), P = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(), H = [w / 2 - r, h / 2 - r, d / 2 - r];
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); c.set(...[v.x, v.y, v.z].map((q, k) => Math.max(-H[k], Math.min(H[k], q)))); v.sub(c).setLength(r).add(c); P.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g; };
  const dark = mat(0x23272a), olive = mat(0x4a5340), cloth = mat(color, 0.95), steel = mat(0x2c3034, 0.45, 0.5);
  add('head', new THREE.SphereGeometry(0.142, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), olive, 0, 0.1, -0.012);
  add('head', new THREE.BoxGeometry(0.17, 0.05, 0.05), mat(0x15181b, 0.15, 0.3), 0, 0.1, 0.1);
  add('head', new THREE.CylinderGeometry(0.093, 0.075, 0.1, 14), cloth, 0, 0.02, 0.025);
  add('chest', soft(0.34, 0.36, 0.27, 0.1), olive, 0, 0.07, 0.005);
  for (const x of [-0.1, 0, 0.1]) add('chest', soft(0.085, 0.1, 0.05, 0.018), dark, x, -0.01, 0.145);
  add('chest', soft(0.28, 0.4, 0.17, 0.07), dark, 0, 0.08, -0.2);
  add('chest', soft(0.2, 0.14, 0.07, 0.03), cloth, 0, 0.02, -0.29);
  const gun = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.42), dark), barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.3, 8), steel), mag = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.15, 0.06), steel);
  barrel.rotation.x = Math.PI / 2; barrel.position.z = 0.34; mag.position.set(0, -0.1, 0.06); gun.add(body, barrel, mag);
  gun.position.set(-0.05, -0.02, 0.36); root.getObjectByName('chest')?.add(gun);
}

// Contour lumineux (réglage) : la silhouette se détache du décor.
export const RIM = { value: 0.4 };
const RIM_COLOR = { runner: 0xff5a30, brute: 0x6fb4ff, boss: 0xff2a1a, survivor: 0x000000 };

export function dressZombie(root, kind = 'walker', rng = Math.random, color = null) {
  const L = { ...LOOKS, ...(LOOKS[kind] || {}) }, build = BUILD[kind] || BUILD.walker, mats = [];
  const u = { uRim: RIM, uRimC: { value: new THREE.Color(RIM_COLOR[kind] ?? 0xa8c4ff) }, uClean: { value: kind === 'survivor' ? 1 : 0 }, uShirt: { value: color ? new THREE.Color(color) : new THREE.Color(pick(L.shirt, rng)) }, uPants: { value: new THREE.Color(pick(L.pants, rng)) }, uSkin: { value: new THREE.Color(...pick(L.skin, rng)) },
    uEye: { value: new THREE.Color(kind === 'boss' ? 0xff3010 : kind === 'runner' ? 0xffa030 : 0xf2e6a0) }, uGlow: { value: kind === 'survivor' ? 0 : kind === 'boss' ? 2.2 : kind === 'runner' ? 0.9 : 0.35 } };
  root.traverse((o) => {
    if (o.isBone) {
      const w = o.name === 'chest' ? build[0] : 1;
      if (w !== 1) o.scale.set(w, 1 + (w - 1) * 0.35, w);
      if (o.name.startsWith('arm')) o.scale.setScalar(build[1] / build[0]);
      if (o.name.startsWith('leg')) o.scale.set(build[2], 1, build[2]);
      if (o.name === 'neck') o.scale.setScalar(build[3] / build[0]);
    }
    if (!o.isMesh) return;
    o.frustumCulled = false;
    const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, vertexColors: true });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying float vReg;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position; vReg = floor(color.a * 255.0 + 0.5);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRest; varying float vReg; uniform vec3 uShirt, uPants, uSkin, uEye, uRimC; uniform float uGlow, uClean, uRim; float zGrain;
        float zh(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float zn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(zh(i), zh(i + vec3(1,0,0)), f.x), mix(zh(i + vec3(0,1,0)), zh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(zh(i + vec3(0,0,1)), zh(i + vec3(1,0,1)), f.x), mix(zh(i + vec3(0,1,1)), zh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `
        vec3 zc = vColor.rgb * vColor.rgb; float zr = floor(vReg + 0.5);
        if (uClean > 0.5 && zr < 2.5) zc = vec3(zr < 0.5 ? 0.62 : 0.42); // joueur : ni sang ni plaies
        float zb = zn(vRest * 26.0 + 40.0), zf = zn(vRest * 130.0 + 40.0);
        // Tissu : trame fine, taches ; peau : marbrures.
        if (zr > 0.5 && zr < 2.5) { zc *= zr < 1.5 ? uShirt * 1.9 : uPants * 1.9; zGrain = 0.72 + 0.34 * zf; zc *= zGrain * mix(0.62, 1.12, smoothstep(0.25, 0.65, zb)); }
        else if (zr < 0.5) { zGrain = 0.80 + 0.30 * zf; zc *= uSkin * zGrain * mix(vec3(0.72, 0.66, 0.66), vec3(1.08), smoothstep(0.2, 0.6, zb)); }
        else { zGrain = 0.9 + 0.2 * zf; zc *= zGrain; }
        bool zEye = zr > 3.5 && zr < 4.5; if (zEye) zc = uEye * 0.8;
        diffuseColor.rgb *= zc * 1.05;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness; if (zEye) roughnessFactor = 0.15; else if (vColor.r > vColor.g * 2.2) roughnessFactor = 0.38; else if (zr < 0.5) roughnessFactor = 0.62;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (zEye) totalEmissiveRadiance += uEye * uGlow;\n { float e = 1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0); totalEmissiveRadiance += uRimC * uRim * e * e * e * 0.9; }');
    };
    // Relief fin (plis, pores) sans texture : la normale suit le grain.
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => {
      base(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hgt = (zr > 0.5 && zr < 2.5 ? 0.010 : 0.004) * zb + 0.0016 * zf; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2)); }`);
    };
    m.customProgramCacheKey = () => 'zombie-sculpt';
    o.material = m; mats.push(m);
  });
  return mats;
}
