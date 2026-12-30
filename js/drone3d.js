// Drone ennemi, construit en code : coque, quatre bras, hélices floues, œil rouge. L'œil regarde vers +Z.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';

export const DRONE_H = 1.95; // hauteur de vol (m)
let kit = null;
function parts() {
  if (kit) return kit;
  const paint = (g, hex) => { const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), a = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.deleteAttribute('uv'); return q; };
  const at = (g, x, y, z) => g.translate(x, y, z), list = [], disc = [];
  const hull = new THREE.SphereGeometry(0.17, 18, 12); hull.scale(1, 0.55, 1.25); list.push(paint(hull, 0x4a5055));
  const top = new THREE.SphereGeometry(0.12, 14, 8); top.scale(1, 0.5, 1.3); list.push(paint(at(top, 0, 0.065, -0.03), 0x8b3a22));
  list.push(paint(at(new THREE.BoxGeometry(0.1, 0.03, 0.2), 0, -0.1, -0.02), 0x23272b));
  list.push(paint(at(new THREE.CylinderGeometry(0.075, 0.085, 0.07, 18).rotateX(Math.PI / 2), 0, -0.01, 0.2), 0x1a1d20));
  list.push(paint(at(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 8).rotateX(Math.PI / 2), 0, -0.125, 0.12), 0x15171a));
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const arm = new THREE.BoxGeometry(0.3, 0.026, 0.045); arm.rotateY(-Math.atan2(z, x)); list.push(paint(at(arm, x * 0.2, 0.02, z * 0.2), 0x33383d));
    list.push(paint(at(new THREE.CylinderGeometry(0.03, 0.036, 0.07, 10), x * 0.31, 0.04, z * 0.31), 0x23272b));
    list.push(paint(at(new THREE.TorusGeometry(0.15, 0.011, 6, 24).rotateX(Math.PI / 2), x * 0.31, 0.07, z * 0.31), 0x5b6268));
    list.push(paint(at(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), x * 0.12, -0.13, z * 0.12), 0x23272b));
    disc.push(at(new THREE.CircleGeometry(0.14, 20).rotateX(-Math.PI / 2), x * 0.31, 0.082, z * 0.31));
  }
  kit = { body: mergeGeometries(list), disc: mergeGeometries(disc), eye: new THREE.CircleGeometry(0.052, 20).translate(0, -0.01, 0.237),
    discMat: new THREE.MeshBasicMaterial({ color: 0xaab4bb, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }) };
  return kit;
}
export function makeDrone(glowTex) {
  const k = parts(), root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.position.y = DRONE_H; body.scale.setScalar(1.25);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3a20, fog: false });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff2a14, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  glow.position.set(0, -0.01, 0.26); glow.scale.setScalar(0.26);
  body.add(new THREE.Mesh(k.body, mat), new THREE.Mesh(k.disc, k.discMat), new THREE.Mesh(k.eye, eyeMat), glow);
  return { root, body, glow, mats: [mat], drop: () => { mat.dispose(); eyeMat.dispose(); glow.material.dispose(); } };
}
