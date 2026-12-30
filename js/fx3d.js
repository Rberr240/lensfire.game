// Explosions et fumée faites de petites sphères : deux dessins par image au plus, quel que soit leur nombre.
import * as THREE from 'three';
import { opt } from './settings.js';

const MAX = 56;
export function createFx(scene) {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  // Bords fondus : une sphère est plus transparente vers son contour, donc aucun disque net à l'écran.
  const soft = (mat, k) => {
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSoftN; varying vec3 vSoftP;').replace('#include <project_vertex>', '#include <project_vertex>\nvSoftN = normalize(normalMatrix * position); vSoftP = mvPosition.xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSoftN; varying vec3 vSoftP;').replace('#include <opaque_fragment>', `#include <opaque_fragment>\n gl_FragColor.a *= pow(max(dot(normalize(vSoftN), -normalize(vSoftP)), 0.), ${k.toFixed(1)});`);
    };
    return mat;
  };
  const pool = (mat) => {
    const mesh = new THREE.InstancedMesh(geo, mat, MAX); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false;
    mesh.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(mesh);
    return { mesh, list: [] };
  };
  // Le feu s'éteint en virant au noir (addition), la fumée en rétrécissant : aucune transparence par sphère à trier.
  const fire = pool(soft(new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 2));
  const smoke = pool(soft(new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.6, depthWrite: false }), 1.6));
  const rnd = (a) => (Math.random() * 2 - 1) * a, M = new THREE.Matrix4(), C = new THREE.Color();
  const add = (p, q) => { if (p.list.length < MAX) p.list.push({ t: 0, ...q }); };
  const count = (n) => Math.round(n * opt.boom / 100);

  // Explosion en p, de rayon r (m).
  function boom(p, r = 1) {
    for (let i = count(9); i > 0; i--) add(fire, { x: p.x + rnd(0.15 * r), y: p.y + rnd(0.15 * r), z: p.z + rnd(0.15 * r), vx: rnd(1.6 * r), vy: rnd(1.4 * r) + 0.5, vz: rnd(1.6 * r), g: 0, s: (0.16 + Math.random() * 0.2) * r, grow: 1.5, life: 0.28 + Math.random() * 0.2, c: [0.62, 0.3 + Math.random() * 0.16, 0.09] });
    for (let i = count(12); i > 0; i--) add(fire, { x: p.x, y: p.y, z: p.z, vx: rnd(5 * r), vy: 1 + Math.random() * 4 * r, vz: rnd(5 * r), g: 11, s: 0.014 + Math.random() * 0.014, grow: 0, life: 0.5 + Math.random() * 0.5, c: [1, 0.75, 0.35] });
    for (let i = count(13); i > 0; i--) { const k = 0.1 + Math.random() * 0.22; add(smoke, { x: p.x + rnd(0.25 * r), y: p.y + rnd(0.2 * r), z: p.z + rnd(0.25 * r), vx: rnd(0.7), vy: 0.5 + Math.random() * 0.8, vz: rnd(0.7), g: 0, s: (0.1 + Math.random() * 0.14) * r, grow: 1.5, life: 0.9 + Math.random() * 0.8, c: [k, k, k] }); }
  }
  // Petit nuage : balle dans un mur, corps lourd qui tombe.
  function dust(p, r = 0.25, n = 3) {
    for (let i = count(n); i > 0; i--) { const k = 0.42 + Math.random() * 0.2; add(smoke, { x: p.x + rnd(r * 0.6), y: p.y + rnd(r * 0.4), z: p.z + rnd(r * 0.6), vx: rnd(r * 1.4), vy: 0.15 + Math.random() * 0.35, vz: rnd(r * 1.4), g: 0, s: r * (0.25 + Math.random() * 0.25), grow: 1.6, life: 0.45 + Math.random() * 0.4, c: [k, k * 0.92, k * 0.82] }); }
  }
  function step(p, dt, hot, dx, dz) {
    let n = 0;
    for (const q of p.list) {
      q.t += dt; if (q.t >= q.life) continue;
      q.vy -= q.g * dt; q.x += q.vx * dt - dx; q.y = Math.max(0.03, q.y + q.vy * dt); q.z += q.vz * dt - dz; q.vx *= 1 - dt * 1.5; q.vz *= 1 - dt * 1.5;
      const k = q.t / q.life, s = q.s * (1 + q.grow * Math.sqrt(k)) * (hot ? 1 : Math.min(1, (1 - k) * 3.2)), f = hot ? (1 - k) * (1 - k) : 1;
      p.mesh.setMatrixAt(n, M.makeScale(s, s, s).setPosition(q.x, q.y, q.z)); p.mesh.setColorAt(n, C.setRGB(q.c[0] * f, q.c[1] * f * (hot ? 1 - k * 0.5 : 1), q.c[2] * f));
      p.list[n++] = q;
    }
    p.list.length = n; p.mesh.count = n; p.mesh.visible = n > 0;
    if (n) { p.mesh.instanceMatrix.needsUpdate = true; p.mesh.instanceColor.needsUpdate = true; }
  }
  // dx, dz : pas du joueur depuis l'image précédente (la scène est centrée sur lui).
  return { boom, dust, update(dt, dx = 0, dz = 0) { step(fire, dt, true, dx, dz); step(smoke, dt, false, dx, dz); }, get size() { return fire.list.length + smoke.list.length; } };
}
