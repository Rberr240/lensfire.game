// Arme en 3D à la première personne (three.js), dessinée par-dessus la caméra.
// Modèles construits en code (js/guns.js) : métal réfléchissant, pièces mobiles,
// recul, rechargement animé, douilles éjectées, flamme et fumée à la bouche.

import * as THREE from 'three';
import { opt } from './settings.js';
import { BUILDERS, makeEnvironment, shellMesh } from './guns.js';

// Taille à l'écran (longueur de l'arme dans la scène) et position de repos.
const FIT = { pistol: 0.3, rifle: 0.66, shotgun: 0.68, sniper: 0.74 };
const REST = { x: 0.2, y: -0.2, z: -0.3, ry: 0.06, rx: 0.02 };
const AIM = { x: 0.0, y: -0.135, z: -0.24, ry: 0, rx: 0 };
// Le pistolet se tient bras tendu : plus loin et plus au centre.
const VIEW = {
  pistol: { rest: { x: 0.14, y: -0.15, z: -0.4, ry: 0.08, rx: 0.02 }, aim: { x: 0, y: -0.09, z: -0.36, ry: 0, rx: 0 } },
};
// Recul par arme : force du coup, montée, retour.
const KICK = { pistol: 1.0, rifle: 0.55, shotgun: 1.8, sniper: 1.6 };

// Finitions : couleur posée sur le métal et le polymère (réglage « Finition des armes »).
const SKINS = { sand: [0xb08a55, 0.75, 0.35, 0.55], virus: [0x4f8a26, 0.7, 0.6, 0.38], gold: [0xd9a63a, 0.85, 1, 0.26], blood: [0x8f1a16, 0.75, 0.6, 0.35], blue: [0x2347b8, 0.8, 0.6, 0.34] };

function flashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,225,140,.95)');
  g.addColorStop(0.55, 'rgba(255,130,30,.55)'); g.addColorStop(1, 'rgba(255,90,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'destination-in';
  x.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 26 : 64; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
  x.fill();
  return new THREE.CanvasTexture(c);
}
function smokeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(200,200,200,.55)'); g.addColorStop(1, 'rgba(200,200,200,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const smooth = (t) => t * t * (3 - 2 * t);
const seg = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));

export function createWeaponView(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    canvas.style.display = 'none';
    const noop = () => {};
    return { setWeapon: noop, fire: noop, setReloading: noop, setAim: noop, swap: noop, update: noop, setVisible: noop };
  }
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const reflect = () => { try { scene.environment = makeEnvironment(renderer); } catch { /* pas de reflets */ } };
  reflect();
  // Le téléphone peut vider la carte graphique en arrière-plan : sans reflets recalculés, l'arme devient noire.
  canvas.addEventListener('webglcontextrestored', () => setTimeout(reflect));
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.01, 10);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2620, 0.9));
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.0); sun.position.set(-1.2, 2.5, 1.5); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fb8ff, 0.8); rim.position.set(2, 0.5, -2); scene.add(rim);
  const flashLight = new THREE.PointLight(0xffa040, 0, 1.5, 2); scene.add(flashLight);

  const rig = new THREE.Group(); scene.add(rig);
  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.16),
    new THREE.MeshBasicMaterial({ map: flashTexture(), transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }),
  );
  flash.visible = false; flash.renderOrder = 10; rig.add(flash);
  const flashSide = flash.clone(); flashSide.rotation.y = Math.PI / 2; flashSide.scale.set(1.6, 0.7, 1); rig.add(flashSide);

  // Armes : modèle mis à l'échelle, origine à l'arrière, canon vers -Z.
  const guns = {};
  for (const [key, build] of Object.entries(BUILDERS)) {
    const g = build();
    const holder = new THREE.Group(); holder.visible = false; rig.add(holder);
    const box = new THREE.Box3().setFromObject(g.root);
    const len = box.max.z - box.min.z;
    const s = FIT[key] / len;
    g.root.scale.setScalar(s);
    g.root.position.set(0, -((box.min.y + box.max.y) / 2) * s, -box.max.z * s);
    holder.add(g.root);
    const toHolder = (v) => v.clone().multiplyScalar(s).add(g.root.position);
    const rest = {};
    for (const [n, part] of Object.entries(g.parts)) rest[n] = part.position.clone();
    guns[key] = { ...g, holder, scale: s, muzzle: toHolder(g.muzzle), eject: toHolder(g.eject), rest };
  }

  // Douilles et fumée (réserves réutilisées).
  const shells = [], puffs = [];
  const smokeMat = new THREE.SpriteMaterial({ map: smokeTexture(), transparent: true, depthWrite: false, opacity: 0 });

  const st = { key: 'rifle', kick: 0, kickV: 0, roll: 0, rollV: 0, reloadT: -1, reloadMs: 2000, reloadStart: 0, cycleT: 1, swap: 0, aim: 0, aiming: false, scoped: false, flashUntil: 0, last: 0, w: 0, h: 0, visible: true, sway: 0 };

  let skin = 'steel'; const metals = new Map();
  function applySkin() {
    skin = opt.gunSkin; const S = SKINS[skin];
    for (const g of Object.values(guns)) g.root.traverse((o) => {
      const m = o.material; if (!m?.isMeshStandardMaterial || m.map || m.transparent || m.metalness === 1 && !metals.has(m)) return;
      if (!metals.has(m)) metals.set(m, { c: m.color.clone(), metalness: m.metalness, roughness: m.roughness });
      const b = metals.get(m); if (b.c.r + b.c.g + b.c.b < 0.02) return; // caoutchouc
      m.color.copy(b.c); m.metalness = b.metalness; m.roughness = b.roughness;
      if (S) { m.color.lerp(new THREE.Color(S[0]), S[1]); m.metalness = S[2]; m.roughness = S[3]; }
    });
  }

  let low = false;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === st.w && h === st.h && st.res === opt.res)) return;
    st.w = w; st.h = h; st.res = opt.res;
    renderer.setPixelRatio((low ? 0.8 : Math.min(window.devicePixelRatio || 1, 1.5)) * opt.res / 100);
    renderer.setSize(w, h, false);
    // À la verticale : champ plus large et arme ramenée vers le centre, sinon elle sort de l'écran.
    camera.aspect = w / h; camera.fov = w < h ? 80 : 50; camera.updateProjectionMatrix();
    st.side = w < h ? 0.45 : 1;
  }

  function ejectShell() {
    if (!opt.shells) return;
    const g = guns[st.key];
    let sh = shells.find((x) => !x.alive && x.kind === (st.key === 'shotgun' ? 'shotgun' : 'brass'));
    if (!sh) {
      if (shells.length > 14) return;
      sh = { mesh: shellMesh(st.key), kind: st.key === 'shotgun' ? 'shotgun' : 'brass', alive: false, v: new THREE.Vector3(), spin: new THREE.Vector3() };
      sh.mesh.scale.setScalar(st.key === 'pistol' ? 0.9 : 1); scene.add(sh.mesh); shells.push(sh);
    }
    sh.alive = true; sh.t = 0; sh.mesh.visible = true;
    rig.updateMatrixWorld();
    sh.mesh.position.copy(g.holder.localToWorld(g.eject.clone()));
    sh.v.set(0.9 + Math.random() * 0.5, 0.7 + Math.random() * 0.4, 0.15 + Math.random() * 0.2);
    sh.spin.set(Math.random() * 20, Math.random() * 20, Math.random() * 20);
  }
  function puff() {
    if (!opt.smoke) return;
    const g = guns[st.key];
    let p = puffs.find((x) => !x.alive);
    if (!p) { if (puffs.length > 10) return; p = { sprite: new THREE.Sprite(smokeMat.clone()), alive: false }; scene.add(p.sprite); puffs.push(p); }
    p.alive = true; p.t = 0;
    rig.updateMatrixWorld();
    p.sprite.position.copy(g.holder.localToWorld(g.muzzle.clone()));
    p.sprite.scale.setScalar(0.03);
  }

  return {
    setLow(v) { if (low !== !!v) { low = !!v; st.w = 0; } },
    setWeapon(key) {
      if (!guns[key]) return;
      st.key = key;
      for (const [k, g] of Object.entries(guns)) g.holder.visible = k === key;
    },
    fire(strength = 1) {
      const k = KICK[st.key] ?? 1;
      st.kickV += 5.5 * k * strength;
      st.rollV += (Math.random() - 0.5) * 4 * k;
      st.flashUntil = performance.now() + (st.key === 'shotgun' ? 70 : 50);
      flash.rotation.z = Math.random() * Math.PI;
      flash.scale.setScalar(0.8 + Math.random() * 0.5 + (st.key === 'shotgun' ? 0.6 : 0));
      st.cycleT = 0;
      // Pistolet et fusil éjectent tout de suite ; pompe et verrou à l'armement.
      if (st.key === 'pistol' || st.key === 'rifle') ejectShell();
      puff();
    },
    // ms : durée du rechargement, pour caler l'animation.
    setReloading(on, ms) {
      if (on) { st.reloadT = 0; st.reloadStart = performance.now(); st.reloadMs = ms || 2000; } else st.reloadT = -1;
    },
    setAim(aiming, scoped) { st.aiming = aiming; st.scoped = scoped; },
    swap() { st.swap = 1; },
    setVisible(v) { st.visible = v && opt.gunShow; },
    // Marche : phase et force du balancement (js/main.js).
    setWalk(phase, force) { st.walk = phase; st.walkF = force; },
    update(now) {
      resize();
      if (skin !== opt.gunSkin) applySkin();
      renderer.toneMappingExposure = 1.3 * opt.expo / 100;
      const dt = Math.min(0.05, (now - (st.last || now)) / 1000); st.last = now;
      const ease = (cur, target, speed) => cur + (target - cur) * Math.min(1, dt * speed);
      // Recul : ressort amorti (monte vite, revient en douceur).
      st.kickV += (-st.kick * 180 - st.kickV * 18) * dt; st.kick += st.kickV * dt;
      st.rollV += (-st.roll * 160 - st.rollV * 16) * dt; st.roll += st.rollV * dt;
      st.swap = ease(st.swap, 0, 7);
      st.aim = ease(st.aim, st.aiming ? 1 : 0, 12);
      // performance.now() du clic peut dépasser l'horodatage de l'image : on borne à 0.
      if (st.reloadT >= 0) st.reloadT = Math.max(0, Math.min(1, (now - st.reloadStart) / st.reloadMs));
      st.cycleT = Math.min(1, st.cycleT + dt * (st.key === 'shotgun' ? 1.6 : st.key === 'sniper' ? 1.2 : 12));
      const r = st.reloadT >= 0 ? st.reloadT : 0;
      // Courbe de rechargement : on penche l'arme, on la redresse à la fin.
      const tilt = smooth(seg(r, 0, 0.15)) * (1 - smooth(seg(r, 0.85, 1)));
      const a = st.aim, lerp = (p, q) => p + (q - p) * a;
      const RS = VIEW[st.key]?.rest ?? REST, AM = VIEW[st.key]?.aim ?? AIM;
      st.sway += dt;
      const breath = (1 - a * 0.7) * opt.sway / 100, wf = (st.walkF || 0) * (1 - a * 0.8), wp = st.walk || 0;
      const side = (st.side ?? 1) * { right: 1, center: 0.12, left: -1 }[opt.gunSide];
      rig.position.set(
        lerp(RS.x * side, AM.x) + Math.sin(wp) * 0.012 * wf + Math.sin(st.sway * 1.1) * 0.003 * breath - tilt * 0.04,
        lerp(RS.y, AM.y) - Math.abs(Math.cos(wp)) * 0.01 * wf + Math.sin(st.sway * 2.2) * 0.002 * breath + tilt * 0.015 - st.swap * 0.3 + st.kick * 0.004,
        lerp(RS.z, AM.z) + st.kick * 0.03,
      );
      rig.rotation.set(lerp(RS.rx, AM.rx) + st.kick * 0.09 + tilt * 0.14, lerp(RS.ry * Math.sign(side), AM.ry) + tilt * 0.1, st.roll * 0.05 + tilt * 0.42);

      // Pièces mobiles
      const g = guns[st.key], P = g.parts, R = g.rest;
      // Les pièces sont dans le repère du modèle : déplacements en mètres réels.
      if (P.slide) {
        const back = st.reloadT >= 0 ? smooth(seg(r, 0.78, 0.86)) * (1 - smooth(seg(r, 0.9, 0.97))) : Math.sin(Math.min(1, st.cycleT) * Math.PI);
        P.slide.position.z = R.slide.z + back * 0.035;
      }
      if (P.mag) {
        // Sort (0,2–0,4), absent, revient (0,5–0,7).
        const out = st.reloadT >= 0 ? smooth(seg(r, 0.18, 0.38)) * (1 - smooth(seg(r, 0.5, 0.7))) : 0;
        P.mag.position.y = R.mag.y - out * 0.25;
        P.mag.visible = !(st.reloadT >= 0 && r > 0.38 && r < 0.5);
      }
      if (P.pump) {
        const pull = st.reloadT >= 0 ? smooth(seg(r, 0.8, 0.88)) * (1 - smooth(seg(r, 0.88, 0.96)))
          : smooth(seg(st.cycleT, 0.25, 0.5)) * (1 - smooth(seg(st.cycleT, 0.55, 0.8)));
        P.pump.position.z = R.pump.z + pull * 0.09;
        if (st.key === 'shotgun' && st.cycleT > 0.5 && !st.ejected) { st.ejected = true; ejectShell(); }
        if (st.cycleT < 0.5) st.ejected = false;
      }
      if (P.bolt && st.key === 'sniper') {
        const t = st.reloadT >= 0 ? seg(r, 0.75, 0.95) : seg(st.cycleT, 0.2, 0.8);
        const lift = smooth(seg(t, 0, 0.25)) * (1 - smooth(seg(t, 0.75, 1)));
        const pull = smooth(seg(t, 0.25, 0.5)) * (1 - smooth(seg(t, 0.5, 0.75)));
        P.bolt.rotation.z = lift * 1.1;
        P.bolt.position.z = R.bolt.z + pull * 0.08;
        if (pull > 0.9 && !st.ejected) { st.ejected = true; ejectShell(); }
        if (t < 0.2) st.ejected = false;
      } else if (P.bolt) {
        const pull = st.reloadT >= 0 ? smooth(seg(r, 0.8, 0.86)) * (1 - smooth(seg(r, 0.88, 0.94))) : 0;
        P.bolt.position.z = R.bolt.z + pull * 0.06;
      }

      // Flamme et lumière
      const flashing = now < st.flashUntil && opt.muzzle;
      flash.material.opacity = 0.25 + 0.75 * opt.flashPow / 100;
      flash.visible = flashSide.visible = flashing;
      flash.position.copy(g.muzzle).applyMatrix4(g.holder.matrix); flashSide.position.copy(flash.position);
      flash.position.z -= 0.02; flashSide.position.z -= 0.04;
      rig.updateMatrixWorld();
      flashLight.intensity = flashing ? 4 * opt.flashPow / 100 : 0; flashLight.position.copy(g.holder.localToWorld(g.muzzle.clone()));

      // Douilles : gravité, rebond, disparition
      for (const sh of shells) {
        if (!sh.alive) continue;
        sh.t += dt; sh.v.y -= 6 * dt;
        sh.mesh.position.addScaledVector(sh.v, dt);
        sh.mesh.rotation.x += sh.spin.x * dt; sh.mesh.rotation.y += sh.spin.y * dt; sh.mesh.rotation.z += sh.spin.z * dt;
        if (sh.t > 0.9) { sh.alive = false; sh.mesh.visible = false; }
      }
      for (const p of puffs) {
        if (!p.alive) continue;
        p.t += dt;
        p.sprite.position.y += dt * 0.05; p.sprite.position.z -= dt * 0.04;
        p.sprite.scale.setScalar(0.03 + p.t * 0.12);
        p.sprite.material.opacity = Math.max(0, 0.5 * (1 - p.t / 0.9));
        if (p.t > 0.9) { p.alive = false; p.sprite.material.opacity = 0; }
      }
      const show = st.visible && !(st.scoped && st.aim > 0.5);
      canvas.style.opacity = show ? 1 : 0;
      if (show || flashing) renderer.render(scene, camera);
    },
  };
}
