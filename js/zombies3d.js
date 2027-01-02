// Zombies, objets au sol et bases en réalité augmentée (three.js).
// Le monde est en mètres : x vers l'est, z vers le sud (−nord), y vers le haut.
// La caméra virtuelle suit la boussole (cap) et l'inclinaison du téléphone,
// et se place à la position GPS du joueur. Le canvas est dans #view : il est
// zoomé avec la vidéo quand on vise.

import * as THREE from 'three';
import { clone as cloneSkinned } from '../vendor/three/utils/SkeletonUtils.js';
import { loadZombieModel, dressZombie, dressSurvivor, GAIT_SPEED, RIM } from './zombiemodel.js';
import { ZOMBIE, ITEMS, BASE } from './config.js';
import { opt } from './settings.js';
import { LOOK } from './decor.js';
import { createFx } from './fx3d.js';
import { makeDrone, DRONE_H } from './drone3d.js';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { wallBetween, WALL_H } from './arena.js';

// Tirs rapides contre la carte du lieu (three-mesh-bvh, MIT).
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const RAD = Math.PI / 180;
const EYE = 1.45;          // hauteur du téléphone (m)
const ZOMBIE_H = 1.8;      // taille d'un zombie normal (m)
const MIN_DIST = 2;        // en dessous, le zombie est repoussé devant la caméra

const rgb = (c) => new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255);

// Texture radiale (ombre au sol, flaque de sang).
function radialTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner); g.addColorStop(0.55, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// Rayon / sphère : distance le long du rayon, ou Infinity.
function raySphere(ray, center, r) {
  const oc = ray.origin.clone().sub(center);
  const b = oc.dot(ray.direction), c = oc.lengthSq() - r * r;
  const h = b * b - c;
  if (h < 0) return Infinity;
  const t = -b - Math.sqrt(h);
  return t > 0 ? t : Infinity;
}

export function createZombieView(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    canvas.style.display = 'none';
    return { update: () => [], raycast: () => null, flash() {}, setVisible() {}, ready: () => false, setArena() {}, setVirtual() {}, setScenery() {}, setLow() {}, impact() {}, muzzle() {}, charge() {}, laser() {} };
  }
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  // Brume : les zombies lointains se fondent dans l'air (plus crédible sur la vidéo).
  scene.fog = new THREE.Fog(0x8d9196, 22, 75);
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 400);
  camera.rotation.order = 'YXZ';
  const dayFog = scene.fog;
  const hemi = new THREE.HemisphereLight(0xc9d4e6, 0x3a3228, 1.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.6); sun.position.set(-3, 8, 4); scene.add(sun);
  const rimL = new THREE.DirectionalLight(0x8fa6c8, 0.6); rimL.position.set(4, 3, -6); scene.add(rimL);

  // Ombres réelles des zombies : projetées par la lumière principale sur un sol transparent,
  // donc aussi sur le vrai sol filmé par la caméra. Tout est centré sur le joueur.
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 4; sun.shadow.bias = -0.002;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5, depthWrite: false }));
  ground.position.y = 0.014; ground.receiveShadow = true; ground.visible = false; scene.add(ground);
  const effects = createFx(scene);

  // Décor d'une carte intégrée : { group, sky, fog, lamps, torch } (js/medina.js), ou null.
  let scenery = null, torchBase = null;
  const lampLights = [];
  const torchLight = new THREE.SpotLight(0xfff2dc, 0, 26, 0.42, 0.7, 1.4); torchLight.target.position.set(0, 0, -5);
  camera.add(torchLight, torchLight.target); scene.add(camera);
  function setScenery(s) {
    if (scenery) arenaGroup.remove(scenery.group);
    scenery = s;
    if (s) { arenaGroup.add(s.group); const { color, ...k } = s.snow ? FLAKE : MOTE; dust.material.color.set(color); Object.assign(dust.material, k).needsUpdate = true; }
    scene.background = s ? s.sky : null; scene.fog = s ? s.fog : dayFog;
    fogOf = 0; torchOf = -1; // brume et lampe torche : remises au réglage du joueur à la prochaine image
    // Lumière des zombies : nuit par défaut ; une carte de jour donne la sienne (light).
    const L = s ? { hemi: 0.55, sun: 0.25, rim: 0.5, torch: 26, lamp: 11, color: 0xfff1dc, dir: [-3, 8, 4], ...s.light } : { hemi: 1.5, sun: 1.6, rim: 0.6, torch: 0, lamp: 0, color: 0xfff1dc, dir: [-3, 8, 4] };
    hemi.intensity = L.hemi; sun.intensity = L.sun; sun.color.set(L.color); sun.position.set(...L.dir).normalize().multiplyScalar(24); rimL.intensity = L.rim; torchLight.intensity = L.torch; torchBase = null;
    // Les 3 lanternes les plus proches éclairent vraiment les zombies.
    if (s && !lampLights.length) for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffa650, 0, 11, 1.4); l.visible = !low && opt.lamps; lampLights.push(l); scene.add(l); }
    for (const l of lampLights) l.intensity = L.lamp;
    if (wallMesh) wallMesh.visible = !s; // le décor cache déjà les zombies ; les tirs gardent les murs
  }

  // Réglages du joueur appliqués à chaque image, seulement s'ils ont changé.
  let fogOf = 0, torchOf = -1, bloodOf = '', shotAt = 0;
  const BLOOD = { red: 0x7a0606, black: 0x0c0a0c, green: 0x3f7d12 }, POOL = { red: 0x5a0404, black: 0x070607, green: 0x2c5a0c };
  function tune(now) {
    renderer.toneMappingExposure = opt.expo / 100;
    if (fogOf !== opt.fog) {
      fogOf = opt.fog; const f = scene.fog, k = opt.fog / 100;
      if (f.isFogExp2) { f.userDensity ??= f.density; f.density = f.userDensity * k; } else { f.near = 22 / k; f.far = 75 / k; }
    }
    // Lampe torche, et éclair du tir sur les murs et les zombies.
    const shot = opt.gunLight && opt.flashPow > 0 && now - shotAt < 60 ? 2.4 * opt.flashPow / 100 : 0, t = opt.torch / 100 + shot;
    if (torchOf !== t) {
      torchOf = t;
      if (scenery) { scenery.torch.base ??= scenery.torch.value; scenery.torch.value = scenery.torch.base * opt.torch / 100 + shot; torchBase ??= torchLight.intensity; torchLight.intensity = torchBase * opt.torch / 100 + shot * 14; }
    }
    if (bloodOf !== opt.blood) { bloodOf = opt.blood; if (BLOOD[bloodOf]) { bloodMat.color.set(BLOOD[bloodOf]); } }
    for (const l of lampLights) l.visible = !low && opt.lamps;
    const real = opt.softShadow && opt.shadows && !low; if (sun.castShadow !== real) sun.castShadow = ground.visible = real;
    LOOK.relief.value = low ? 0 : opt.relief / 100; LOOK.shine.value = low ? 0 : opt.shine / 100; RIM.value = opt.rim / 100;
  }

  // Yeux qui luisent dans la nuit : deux points posés sur la tête, colorés selon le zombie.
  const eyeTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  const EYES = { walker: 0xffc65a, runner: 0xff4a2a, brute: 0x7fc4ff, boss: 0xff1c1c };
  const eyeMats = Object.fromEntries(Object.entries(EYES).map(([k, c]) => [k, new THREE.SpriteMaterial({ map: eyeTex, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })]));
  function addEyes(head, kind) {
    const list = [];
    for (const x of [-0.034, 0.034]) { const s = new THREE.Sprite(eyeMats[kind] || eyeMats.walker); s.position.set(x, 0.095, 0.125); s.scale.setScalar(kind === 'walker' ? 0.036 : 0.046); head.add(s); list.push(s); }
    return list;
  }

  // Poussière et cendres qui flottent autour du joueur (cartes intégrées).
  const DUST_N = 320, DUST_R = 9;
  const dustPos = new Float32Array(DUST_N * 3), dustSeed = Array.from({ length: DUST_N }, () => [Math.random() * DUST_R * 2, Math.random() * 3.4, Math.random() * DUST_R * 2, 0.5 + Math.random()]);
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: eyeTex, color: 0xffd9a8, size: 0.035, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  dust.frustumCulled = false; dust.visible = false; scene.add(dust);
  const FLAKE = { color: 0xffffff, size: 0.05, opacity: 0.95, blending: THREE.NormalBlending }, MOTE = { color: 0xffd9a8, size: 0.035, opacity: 0.5, blending: THREE.AdditiveBlending };
  function driftDust(now, me) {
    const n = low ? 0 : Math.round(DUST_N * opt.dust / (scenery?.snow ? 200 : 400));
    dust.visible = !!scenery && n > 0; if (!dust.visible) return;
    const t = now / 1000, w = DUST_R * 2, mod = (v) => ((v % w) + w) % w - DUST_R, snow = !!scenery.snow;
    for (let i = 0; i < n; i++) {
      const [x, y, z, s] = dustSeed[i];
      dustPos[i * 3] = mod(x + t * 0.22 * s - me.x + Math.sin(t * 0.5 + i) * 0.3);
      dustPos[i * 3 + 1] = snow ? 5 - ((y * 1.47 + t * 0.75 * s) % 5) : 0.2 + ((y + t * 0.05 * s) % 3.4) + Math.sin(t * 0.7 * s + i) * 0.12;
      dustPos[i * 3 + 2] = mod(z + t * 0.1 * s + me.y);
    }
    dustGeo.setDrawRange(0, n); dustGeo.attributes.position.needsUpdate = true;
  }

  // Ombre au sol, sang : géométries et textures partagées.
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ map: radialTexture('rgba(0,0,0,0.55)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false, fog: false });
  const poolMat = new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,255,255,0.85)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false });
  const bloodGeo = new THREE.SphereGeometry(0.035, 6, 4);
  const bloodMat = new THREE.MeshBasicMaterial({ color: 0x7a0606 });
  const drops = [];
  function bleed(pos, n = 10, power = 1) {
    if (opt.blood === 'none') return;
    n = Math.round(n * opt.bloodN / 100);
    for (let i = 0; i < n; i++) {
      let d = drops.find((q) => !q.alive);
      if (!d) { if (drops.length > 80) return; d = { mesh: new THREE.Mesh(bloodGeo, bloodMat), v: new THREE.Vector3(), alive: false }; scene.add(d.mesh); drops.push(d); }
      d.alive = true; d.t = 0; d.mesh.visible = true;
      d.mesh.position.copy(pos);
      d.v.set((Math.random() - 0.5) * 2.2 * power, (0.6 + Math.random() * 1.6) * power, (Math.random() - 0.5) * 2.2 * power);
      d.mesh.scale.setScalar(0.6 + Math.random() * 1.1);
    }
  }

  // ---------- Carte du lieu : obstacles invisibles qui cachent les zombies et arrêtent les balles ----------
  // Les obstacles correspondent à de vrais meubles et murs filmés par la caméra : on ne les dessine pas,
  // on écrit seulement leur profondeur (les zombies derrière disparaissent).
  const arenaGroup = new THREE.Group(); arenaGroup.renderOrder = -1; scene.add(arenaGroup);
  let arena = null, wallMesh = null;
  const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  // Pièce virtuelle (joueur à distance) : sol carrelé, murs à la chaux, meubles, dessinés par-dessus
  // la caméra. Les joueurs sur place, eux, voient le vrai lieu : rien n'est dessiné pour eux.
  let virtualOn = false, virtualGroup = null;
  function tileTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#b98f5e'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#8a5a35'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32);
    g.strokeStyle = 'rgba(30,20,10,.5)'; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  // Décalage de profondeur : les faces visibles passent devant le cache invisible des murs (même géométrie).
  const OFFSET = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  function buildVirtual() {
    if (virtualGroup) {
      arenaGroup.remove(virtualGroup);
      virtualGroup.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
      virtualGroup = null;
    }
    if (!virtualOn || !arena) return;
    const g = new THREE.Group();
    const shape = new THREE.Shape(arena.poly.map(([x, y]) => new THREE.Vector2(x, y)));
    const floorGeo = new THREE.ShapeGeometry(shape); floorGeo.rotateX(-Math.PI / 2);
    // UV en mètres : un carreau de 60 cm.
    const pos = floorGeo.attributes.position, uv = floorGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 1.2, pos.getZ(i) / 1.2);
    const floor = new THREE.Mesh(floorGeo, new THREE.MeshLambertMaterial({ map: tileTexture(), transparent: true, opacity: 0.78, side: THREE.DoubleSide, ...OFFSET }));
    floor.position.y = 0.005; g.add(floor);
    const wallMat = new THREE.MeshLambertMaterial({ color: 0xe9e1d0, transparent: true, opacity: 0.88, ...OFFSET });
    const tallMat = new THREE.MeshLambertMaterial({ color: 0xb8382c, ...OFFSET }), lowMat = new THREE.MeshLambertMaterial({ color: 0xd69a52, ...OFFSET });
    const box = (x, y, w, d, h, r, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.rotation.y = r; m.position.set(x, h / 2, -y); g.add(m); };
    if (arena.kind === 'indoor') {
      for (let i = 0, j = arena.poly.length - 1; i < arena.poly.length; j = i++) {
        const [x0, y0] = arena.poly[j], [x1, y1] = arena.poly[i];
        const L = Math.hypot(x1 - x0, y1 - y0); if (L < 0.05) continue;
        box((x0 + x1) / 2, (y0 + y1) / 2, L, 0.14, 2.6, Math.atan2(y1 - y0, x1 - x0), wallMat);
      }
    } else {
      // Dehors : un liseré lumineux marque le bord de la zone.
      const pts = arena.poly.concat([arena.poly[0]]).map(([x, y]) => new THREE.Vector3(x, 0.05, -y));
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x9be15d })));
    }
    for (const o of arena.obs) box(o.x, o.y, o.w, o.d, Math.max(0.15, o.h), o.r, o.h >= 1.2 ? tallMat : lowMat);
    virtualGroup = g; arenaGroup.add(g);
  }
  function setArena(a) {
    arena = a;
    buildVirtual();
    if (wallMesh) { arenaGroup.remove(wallMesh); wallMesh.geometry.disposeBoundsTree?.(); wallMesh.geometry.dispose(); wallMesh = null; }
    if (!a) return;
    const geos = [];
    const boxAt = (x, y, w, d, h, r) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.rotateY(r); g.translate(x, h / 2, -y);
      geos.push(g);
    };
    for (const o of a.obs) if (o.h >= 0.35) boxAt(o.x, o.y, o.w, o.d, o.h, o.r);
    if (a.kind === 'indoor') {
      // Murs de la pièce le long du contour.
      for (let i = 0, j = a.poly.length - 1; i < a.poly.length; j = i++) {
        const [x0, y0] = a.poly[j], [x1, y1] = a.poly[i];
        const L = Math.hypot(x1 - x0, y1 - y0); if (L < 0.05) continue;
        boxAt((x0 + x1) / 2, (y0 + y1) / 2, L, 0.12, 2.6, Math.atan2(y1 - y0, x1 - x0));
      }
    }
    if (!geos.length) return;
    const geo = mergeGeometries(geos); geos.forEach((g) => g.dispose());
    geo.computeBoundsTree();
    wallMesh = new THREE.Mesh(geo, occluderMat); wallMesh.renderOrder = -1; wallMesh.visible = !scenery;
    arenaGroup.add(wallMesh);
  }
  // Étincelle à l'impact d'une balle sur un mur.
  const sparkMat = new THREE.SpriteMaterial({ color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const sparks = [];
  function impact(point) {
    effects.dust(point, 0.16, 3);
    if (!opt.sparks) return;
    let sp = sparks.find((q) => !q.visible);
    if (!sp) { if (sparks.length > 12) return; sp = new THREE.Sprite(sparkMat.clone()); scene.add(sp); sparks.push(sp); }
    sp.visible = true; sp.position.copy(point); sp.userData.t = 0; sp.scale.setScalar(0.25);
  }

  // ---------- Modèle zombie (js/zombiemodel.js) ----------
  let template = null, clips = [], modelH = 1, lift = 0;
  loadZombieModel().then((m) => { ({ template, clips, modelH, lift } = m); }).catch(() => { /* on garde le zombie de secours */ });

  // Zombie de secours (si le modèle ne charge pas) : silhouette en blocs.
  function fallbackZombie() {
    const g = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color: 0x6fa35a }), cloth = new THREE.MeshLambertMaterial({ color: 0x4b3b5c });
    const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
    box(0.5, 0.6, 0.3, cloth, 0, 1.05, 0); box(0.36, 0.36, 0.36, skin, 0, 1.55, 0);
    box(0.16, 0.7, 0.16, cloth, -0.13, 0.4, 0); box(0.16, 0.7, 0.16, cloth, 0.13, 0.4, 0);
    box(0.14, 0.14, 0.6, skin, -0.33, 1.2, 0.25); box(0.14, 0.14, 0.6, skin, 0.33, 1.2, 0.25);
    return { root: g, mixer: null, actions: {}, mats: [skin, cloth] };
  }

  // Rayon du drone : fin et tremblant quand il vise, large et bref quand il tire.
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2a14, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const bA = new THREE.Vector3(), bB = new THREE.Vector3();
  function flyDrone(z, zs, now, dt, o) {
    const t = now / 1000 + zs.id, sp = Math.hypot(zs.vx || 0, zs.vy || 0);
    z.body.position.y = DRONE_H + Math.sin(t * 1.7) * 0.08; z.body.rotation.set(Math.min(0.35, sp * 0.12), 0, Math.sin(t * 1.3) * 0.07);
    const charging = now < (z.chargeEnd || 0) && !zs.dead, shot = now - (z.shotAt || -1e9) < 130 && !zs.dead;
    z.glow.scale.setScalar(charging ? 0.3 + 0.35 * (1 - (z.chargeEnd - now) / z.chargeMs) + Math.random() * 0.06 : 0.2 + 0.04 * Math.sin(t * 6)); z.glow.visible = opt.eyes;
    z.beam.visible = (charging || shot) && z.holder.visible;
    if (z.beam.visible) {
      z.holder.updateMatrixWorld(true); z.body.localToWorld(bA.set(0, -0.02, 0.25));
      // Vers moi : un peu sous le regard, pour que le rayon se voie ; vers un ami : son torse.
      const mate = z.victim === o.myId ? null : mMap.get(z.victim);
      if (mate) bB.copy(mate.g.position).setY(1.2); else if (z.victim === o.myId) bB.set(0, camera.position.y - 0.45, 0); else { z.beam.visible = false; return; }
      z.beam.position.copy(bA); z.beam.lookAt(bB); const w = shot ? 0.03 : 0.009 + Math.random() * 0.005; z.beam.scale.set(w, w, bA.distanceTo(bB)); z.beam.material.opacity = shot ? 1 : 0.55;
    }
    if (zs.dead && !z.blown) { z.blown = true; z.body.visible = false; effects.boom(z.holder.position.clone().setY(z.body.position.y), 1); shotAt = performance.now(); }
  }

  function makeZombie(kind) {
    const def = ZOMBIE.kinds[kind] || ZOMBIE.kinds.walker;
    let z;
    if (def.fly) { z = { ...makeDrone(eyeTex), mixer: null, actions: {}, fly: true }; z.beam = new THREE.Mesh(beamGeo, beamMat.clone()); z.beam.visible = false; z.beam.frustumCulled = false; scene.add(z.beam); }
    else if (template) {
      const root = cloneSkinned(template);
      const mats = dressZombie(root, kind);
      root.scale.setScalar((ZOMBIE_H / modelH) * def.scale);
      const mixer = new THREE.AnimationMixer(root);
      const actions = {};
      for (const name of ['walk', 'sprint', 'idle', 'attack-melee-right', 'die']) {
        const clip = clips.find((c) => c.name === name);
        if (clip) actions[name] = mixer.clipAction(clip);
      }
      if (actions.die) { actions.die.setLoop(THREE.LoopOnce, 1); actions.die.clampWhenFinished = true; }
      const lifted = new THREE.Group(); lifted.add(root); root.position.y = lift * root.scale.y;
      z = { root: lifted, mixer, actions, mats, head: root.getObjectByName('head') };
      if (z.head) z.eyes = addEyes(z.head, kind);
    } else {
      z = fallbackZombie();
      z.root.scale.setScalar(def.scale);
      z.fallback = true;
    }
    const holder = new THREE.Group(); holder.add(z.root); scene.add(holder);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat); shadow.scale.setScalar(0.95 * def.scale); shadow.position.y = 0.01; holder.add(shadow);
    z.root.traverse((o) => { if (o.isMesh && !o.material.transparent) o.castShadow = true; });
    const pool = new THREE.Mesh(shadowGeo, poolMat.clone()); pool.position.y = 0.012; pool.visible = false; holder.add(pool);
    return { ...z, holder, shadow, pool, kind, scale: def.scale, anim: null, flashUntil: 0, pos: null, fade: 1 };
  }

  function playAnim(z, name) {
    if (z.anim === name || !z.mixer) return;
    const next = z.actions[name] || (name === 'sprint' ? z.actions.walk : null);
    if (!next) return;
    const prev = z.anim && (z.actions[z.anim] || z.actions.walk);
    next.reset().play();
    if (GAIT_SPEED[name]) next.time = Math.random() * next.getClip().duration; // la horde ne marche pas au pas
    if (prev && prev !== next) prev.crossFadeTo(next, 0.2, false);
    z.anim = name;
  }

  // ---------- Objets au sol ----------
  function makeItem(kind) {
    const def = ITEMS.kinds[kind] || ITEMS.kinds.ammo;
    const col = rgb(def.color);
    const g = new THREE.Group();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.35 }));
    crate.position.y = 0.55; g.add(crate);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(crate.geometry), new THREE.LineBasicMaterial({ color: 0xffffff }));
    crate.add(edge);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.25, 6, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.y = 3; g.add(beam);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.75, 32),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring);
    scene.add(g);
    return { g, crate };
  }

  // ---------- Bases ----------
  function makeBase(color, mine) {
    const col = rgb(color);
    const g = new THREE.Group();
    const wall = new THREE.MeshLambertMaterial({ color: 0xe8e0d0 }), roofM = new THREE.MeshLambertMaterial({ color: col });
    const house = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), wall); house.position.y = 0.6; g.add(house);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.9, 4), roofM); roof.position.y = 1.65; roof.rotation.y = Math.PI / 4; g.add(roof);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.6, 40, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: mine ? 0.28 : 0.15, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.y = 20; g.add(beam);
    // Zone de la base, au sol.
    const zone = new THREE.Mesh(
      new THREE.RingGeometry(BASE.radius - 0.25, BASE.radius, 64),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
    );
    zone.rotation.x = -Math.PI / 2; zone.position.y = 0.03; g.add(zone);
    scene.add(g);
    return { g, house: [house, roof] };
  }

  // Avatars des autres joueurs (pour les joueurs à distance, et des joueurs à distance pour les autres).
  function makeMate(color, name) {
    const g = new THREE.Group(), col = rgb(color || [200, 200, 200]), mate = { g, x: null, y: null, speed: 0 };
    if (template) {
      const root = cloneSkinned(template); dressSurvivor(root, col); root.scale.setScalar(ZOMBIE_H / modelH); root.rotation.y = Math.PI; g.add(root);
      mate.mixer = new THREE.AnimationMixer(root); mate.act = {};
      for (const n of ['guard', 'march']) mate.act[n] = mate.mixer.clipAction(clips.find((q) => q.name === n)).play();
      mate.act.march.setEffectiveWeight(0);
      const shadow = new THREE.Mesh(shadowGeo, shadowMat); shadow.scale.setScalar(0.95); shadow.position.y = 0.01; g.add(shadow);
    } else {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.9, 4, 10), new THREE.MeshLambertMaterial({ color: col }));
      body.position.y = 0.75; g.add(body);
    }
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d'); x.font = 'bold 34px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillStyle = 'rgba(10,11,13,.7)'; x.fillRect(0, 8, 256, 48); x.fillStyle = '#fff'; x.fillText(String(name || '').slice(0, 14), 128, 44);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
    tag.scale.set(0.9, 0.225, 1); tag.position.y = 2.12; g.add(tag);
    scene.add(g);
    return mate;
  }
  const mMap = new Map();

  const zMap = new Map(), iMap = new Map(), bMap = new Map();
  const st = { w: 0, h: 0, last: 0, visible: true };
  let lastZombies = [], lastItems = [];

  let low = false;
  function setLow(v) {
    if (low === !!v) return;
    low = !!v; st.w = 0; // nouvelle définition à la prochaine image
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === st.w && h === st.h && st.res === opt.res)) return;
    st.w = w; st.h = h; st.res = opt.res;
    renderer.setPixelRatio((low ? 0.7 : Math.min(window.devicePixelRatio || 1, 1.25)) * opt.res / 100);
    renderer.setSize(w, h, false);
  }

  // Place un objet du monde (mètres) en coordonnées three.js, relatif au joueur,
  // en le gardant à au moins minD mètres.
  function place(obj, x, y, me, minD = 0) {
    let dx = x - me.x, dy = y - me.y;
    const d = Math.hypot(dx, dy);
    if (minD && d < minD) { const k = d > 0.01 ? minD / d : 0; dx = d > 0.01 ? dx * k : 0; dy = d > 0.01 ? dy * k : -minD; }
    obj.position.set(dx, 0, -dy);
    return d;
  }

  return {
    ready: () => !!template,
    setArena,
    setScenery,
    setLow,
    setVirtual(on) { if (virtualOn === !!on) return; virtualOn = !!on; buildVirtual(); },
    setVisible(v) { st.visible = v; canvas.style.opacity = v ? 1 : 0; },

    // Une touche visuelle immédiate quand on touche un zombie.
    impact,
    // Drone qui vise (ms : durée de l'annonce, 0 pour l'arrêter) puis qui tire sur un joueur.
    charge(zid, ms, victim) { const z = zMap.get(zid); if (z?.fly) { z.chargeMs = ms; z.chargeEnd = ms ? performance.now() + ms : 0; z.victim = victim; } },
    laser(zid, victim) { const z = zMap.get(zid); if (z?.fly) { z.chargeEnd = 0; z.shotAt = performance.now(); z.victim = victim; } },
    fxCount: () => effects.size,
    // Coup de feu : le décor s'éclaire un instant.
    muzzle() { shotAt = performance.now(); },

    flash(zid, head = false) {
      const z = zMap.get(zid); if (!z) return;
      z.flashUntil = performance.now() + 140;
      // Giclée de sang à hauteur du point touché.
      const p = z.holder.position.clone();
      if (z.fly) { p.y = z.body.position.y; effects.boom(p, 0.28); return; }
      p.y = ZOMBIE_H * z.scale * (head ? 0.9 : 0.62);
      bleed(p, head ? 14 : 8, head ? 1.2 : 0.9);
    },

    // o : { zombies, items, bases: [{ key, x, y, color, mine }], me: { x, y },
    //       heading, pitch, hfov, frame: { w, h }, extrap (s) }
    // Renvoie, pour l'interface 2D, la position à l'écran de chaque zombie.
    update(now, o) {
      resize();
      const dt = Math.min(0.1, (now - (st.last || now)) / 1000); st.last = now;
      const W = st.w, H = st.h;
      if (!W || !H) return [];
      // Champ de vision réellement affiché (la vidéo est recadrée en « cover »).
      const { w: vw, h: vh } = o.frame;
      const sc = Math.max(W / vw, H / vh);
      const tanH = Math.tan((o.hfov / 2) * RAD);
      camera.fov = 2 * Math.atan(tanH * H / (vw * sc)) / RAD;
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      const mv = o.move || { y: 0, roll: 0 };
      camera.position.set(0, (o.eye || EYE) + mv.y, 0);
      camera.rotation.set((o.pitch || 0) * RAD, -(o.heading || 0) * RAD, mv.roll); // pas de décalage du viseur : seul l'horizon penche
      camera.updateMatrixWorld();

      const me = o.me;
      tune(now); driftDust(now, me);
      effects.update(dt, me.x - (st.mx ?? me.x), -(me.y - (st.my ?? me.y))); st.mx = me.x; st.my = me.y;
      arenaGroup.position.set(-me.x, 0, me.y);
      arenaGroup.updateMatrixWorld(true);
      if (scenery) {
        scenery.cull?.(me.x, me.y, (scenery.far || (low ? 30 : 46)) * opt.dist / 100);
        const near = [...scenery.lamps].sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
        lampLights.forEach((l, i) => l.position.set(near[i].x - me.x, near[i].h, me.y - near[i].y));
      }
      for (const sp of sparks) {
        if (!sp.visible) continue;
        sp.userData.t += dt; sp.material.opacity = Math.max(0, 1 - sp.userData.t * 5); sp.scale.setScalar(0.25 + sp.userData.t * 1.2);
        if (sp.userData.t > 0.2) sp.visible = false;
      }
      const seen = new Set();
      lastZombies = [];
      for (const zs of o.zombies) {
        seen.add(zs.id);
        let z = zMap.get(zs.id);
        if (!z) { z = makeZombie(zs.kind); zMap.set(zs.id, z); }
        // Créé avant la fin du téléchargement du modèle : on remplace les blocs par le vrai zombie.
        else if (z.fallback && template) {
          const fresh = makeZombie(z.kind);
          scene.remove(fresh.holder);
          z.holder.remove(z.root); z.holder.add(fresh.root);
          scene.remove(fresh.shadow); scene.remove(fresh.pool);
          Object.assign(z, { root: fresh.root, mixer: fresh.mixer, actions: fresh.actions, mats: fresh.mats, head: fresh.head, eyes: fresh.eyes, fallback: false, anim: null });
        }
        // Position extrapolée à partir de la vitesse envoyée par l'hôte.
        const ex = zs.dead ? 0 : Math.min(0.7, o.extrap);
        const tx = zs.x + (zs.vx || 0) * ex, ty = zs.y + (zs.vy || 0) * ex;
        if (!z.pos) z.pos = { x: tx, y: ty };
        const k = Math.min(1, dt * 6);
        z.pos.x += (tx - z.pos.x) * k; z.pos.y += (ty - z.pos.y) * k;
        const dist = place(z.holder, z.pos.x, z.pos.y, me, scenery ? 1.1 : MIN_DIST);
        // Le zombie regarde sa cible (moi s'il me vise, sinon sa direction).
        let fx = me.x - z.pos.x, fy = me.y - z.pos.y;
        if (zs.target !== o.myId && Math.hypot(zs.vx || 0, zs.vy || 0) > 0.05) { fx = zs.vx; fy = zs.vy; }
        z.holder.rotation.y = Math.atan2(fx, -fy);
        if (zs.dead) playAnim(z, 'die');
        else if (zs.state === 'attack') playAnim(z, 'attack-melee-right');
        else if (zs.state === 'idle') playAnim(z, 'idle');
        else playAnim(z, zs.kind === 'runner' ? 'sprint' : 'walk');
        // Le rythme des pas suit la vitesse réelle : les pieds ne glissent pas.
        const gait = GAIT_SPEED[z.anim], speed = Math.hypot(zs.vx || 0, zs.vy || 0);
        z.mixer?.update(dt * (gait ? Math.max(0.35, Math.min(1.8, speed / (gait * z.scale))) : zs.kind === 'brute' || zs.kind === 'boss' ? 0.8 : 1));
        // Clignotement rouge quand il est touché, fondu quand il meurt.
        const hit = performance.now() < z.flashUntil;
        if (z.fly) flyDrone(z, zs, now, dt, o);
        else if (zs.dead && !z.bled) {
          if (z.scale > 1.3) effects.dust(z.holder.position.clone().setY(0.1), 0.8, 6); z.bled = true; z.poolT = 0; const p = z.holder.position.clone(); p.y = ZOMBIE_H * z.scale * 0.5; bleed(p, 16, 1); }
        if (z.bled) {
          // Flaque qui s'étale sous le corps.
          z.poolT += dt; z.pool.visible = opt.blood !== 'none'; if (POOL[opt.blood]) z.pool.material.color.set(POOL[opt.blood]);
          z.pool.scale.setScalar(Math.min(1.6, 0.3 + z.poolT * 1.1) * z.scale);
        }
        z.shadow.visible = !zs.dead && opt.shadows;
        if (z.eyes) for (const e of z.eyes) e.visible = opt.eyes && !zs.dead;
        z.fade = zs.dead ? Math.max(0, z.fade - dt * 0.6) : 1;
        for (const m of z.mats) {
          if (m.emissive) { if (!hit && opt.glow && !zs.dead) m.emissive.setRGB(0.5, 0.32, 0.02); else m.emissive.setRGB(hit ? 0.9 : 0, 0, 0); }
          m.transparent = z.fade < 1; m.opacity = z.fade;
        }
        z.holder.visible = z.fade > 0.02;
        // Position de la tête à l'écran (barre de vie, étiquettes).
        const p = z.holder.position.clone().setY(z.fly ? z.body.position.y + 0.35 : ZOMBIE_H * z.scale + 0.15).project(camera);
        const vis = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
        // Caché derrière un mur ou un grand meuble de la carte du lieu.
        const hidden = !!arena && !zs.dead && wallBetween(arena, me, z.pos) !== null;
        lastZombies.push({ id: zs.id, x: z.pos.x, y: z.pos.y, sx: (p.x + 1) / 2 * W, sy: (1 - p.y) / 2 * H, vis: vis && !hidden, hidden, dist, hp: zs.hp / zs.max, dead: zs.dead, kind: zs.kind, holder: z.holder, head: z.head, scale: z.scale, fly: z.fly && z.body });
      }
      for (const [id, z] of zMap) {
        if (seen.has(id)) continue;
        scene.remove(z.holder); zMap.delete(id);
        if (z.fly) { scene.remove(z.beam); z.beam.material.dispose(); z.drop(); }
        z.holder.traverse((q) => q.skeleton?.dispose()); // mémoire vidéo : une texture par squelette
      }

      // Objets au sol
      const iseen = new Set();
      lastItems = [];
      for (const it of o.items) {
        iseen.add(it.id);
        let m = iMap.get(it.id);
        if (!m) { m = makeItem(it.kind); iMap.set(it.id, m); }
        const dist = place(m.g, it.x, it.y, me);
        m.crate.rotation.y = now / 700; m.crate.position.y = 0.55 + Math.sin(now / 300 + it.id) * 0.08;
        lastItems.push({ id: it.id, kind: it.kind, dist, obj: m.g });
      }
      for (const [id, m] of iMap) { if (!iseen.has(id)) { scene.remove(m.g); iMap.delete(id); m.g.traverse((q) => q.geometry?.dispose()); } }

      // Bases
      const bseen = new Set();
      for (const b of o.bases) {
        bseen.add(b.key);
        let m = bMap.get(b.key);
        if (!m) { m = makeBase(b.color, b.mine); bMap.set(b.key, m); }
        const d = place(m.g, b.x, b.y, me);
        // Trop près : la maison entourerait la caméra, on ne garde que le faisceau.
        for (const h of m.house) h.visible = d > 4;
      }
      for (const [k, m] of bMap) { if (!bseen.has(k)) { scene.remove(m.g); bMap.delete(k); } }

      // Autres joueurs sur la carte (position lissée).
      const mseen = new Set();
      for (const p of o.mates || []) {
        mseen.add(p.id);
        let m = mMap.get(p.id);
        if (!m) { m = makeMate(p.color, p.name); mMap.set(p.id, m); }
        const k = m.x === null ? 1 : Math.min(1, dt * 6);
        m.x = m.x === null ? p.x : m.x + (p.x - m.x) * k; m.y = m.y === null ? p.y : m.y + (p.y - m.y) * k;
        if (m.mixer) {
          // Marche accordée à la vitesse réelle, lissée.
          const v = m.px === undefined || !dt ? 0 : Math.min(4, Math.hypot(m.x - m.px, m.y - m.py) / dt); m.px = m.x; m.py = m.y;
          m.speed += (v - m.speed) * Math.min(1, dt * 5);
          const w = Math.min(1, m.speed / 0.7);
          m.act.march.setEffectiveWeight(w); m.act.guard.setEffectiveWeight(1 - w); m.act.march.setEffectiveTimeScale(Math.max(0.5, m.speed / GAIT_SPEED.march));
          m.mixer.update(dt);
        }
        const d = place(m.g, m.x, m.y, me);
        m.g.rotation.y = -(p.h || 0) * RAD;
        m.g.visible = d > 0.35;
      }
      for (const [k, m] of mMap) { if (!mseen.has(k)) { scene.remove(m.g); mMap.delete(k); } }

      // Gouttes de sang : gravité, puis elles disparaissent au sol.
      for (const d of drops) {
        if (!d.alive) continue;
        d.t += dt; d.v.y -= 9.8 * dt;
        d.mesh.position.addScaledVector(d.v, dt);
        if (d.mesh.position.y < 0.02) { d.mesh.position.y = 0.02; d.v.set(0, 0, 0); }
        if (d.t > 1.2) { d.alive = false; d.mesh.visible = false; }
      }
      if (st.visible) renderer.render(scene, camera);
      return lastZombies;
    },

    // Tir : rayon partant de la caméra vers le point (ndcX, ndcY) de l'écran.
    // Renvoie le zombie (ou l'objet) touché le plus proche.
    raycast(nx, ny, { items = true } = {}) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(nx, ny), camera);
      const ray = rc.ray;
      let best = null;
      const v = new THREE.Vector3();
      for (const z of lastZombies) {
        if (z.dead) continue;
        const s = z.scale, base = z.holder.position;
        if (z.fly) { const tf = raySphere(ray, v.set(base.x, z.fly.position.y, base.z), 0.45); if (tf < (best?.t ?? Infinity)) best = { type: 'zombie', id: z.id, head: false, fly: true, t: tf }; continue; }
        // Tête : une sphère. Corps : quelques sphères empilées (zones élargies
        // pour compenser l'imprécision du GPS et de la boussole).
        if (z.head) z.head.localToWorld(v.set(0, 0.09, 0.02)); else v.set(base.x, ZOMBIE_H * s * 0.86, base.z);
        const th = raySphere(ray, v, 0.25 * s);
        if (th < (best?.t ?? Infinity)) best = { type: 'zombie', id: z.id, head: true, t: th };
        for (const hgt of [0.2, 0.42, 0.62]) {
          const tb = raySphere(ray, v.set(base.x, ZOMBIE_H * s * hgt, base.z), 0.36 * s);
          if (tb < (best?.t ?? Infinity) - 0.05) best = { type: 'zombie', id: z.id, head: false, t: tb };
        }
      }
      if (items) {
        for (const it of lastItems) {
          const p = it.obj.position;
          const t = raySphere(ray, v.set(p.x, 0.55, p.z), 0.7);
          if (t < (best?.t ?? Infinity)) best = { type: 'item', id: it.id, kind: it.kind, dist: it.dist, t };
        }
      }
      // Mur ou grand meuble plus proche que la cible : la balle s'arrête dessus.
      if (wallMesh) {
        rc.firstHitOnly = true;
        const hit = rc.intersectObject(wallMesh, false)[0];
        if (hit && hit.point.y <= WALL_H + 1.5 && hit.distance < (best?.t ?? Infinity)) return { type: 'wall', t: hit.distance, point: hit.point };
      }
      return best;
    },
  };
}
