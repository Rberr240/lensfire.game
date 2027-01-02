// Cinématique d'intro du mode zombies, calculée en temps réel (three.js) :
// une ville marocaine la nuit, des infectés qui sortent de la brume, caméra
// animée, bandes noires, sous-titres, voix off (synthèse vocale du téléphone)
// et musique synthétisée. Aucun fichier vidéo ni son à télécharger.

import * as THREE from 'three';
import { clone as cloneSkinned } from '../vendor/three/utils/SkeletonUtils.js';
import { loadZombieModel, dressZombie } from './zombiemodel.js';
import { audioCtx, unlockAudio } from './audio.js';
import { opt } from './settings.js';
// Musique et bruitages de la cinématique, au volume choisi dans les réglages.
const vol = (ctx) => { const g = ctx.createGain(); g.gain.value = opt.vol * opt.volStory / 1e4; g.connect(ctx.destination); return g; };

const DURATION = 37;

// Plans : [début, fin, sous-titre]. La voix off lit le même texte.
const LINES = [
  [0.8, 6.8, 'Il y a trois jours, un virus inconnu est apparu dans le port de Tanger.'],
  [7.4, 13.6, 'En quelques heures, il a gagné Rabat, Casablanca, puis Marrakech.'],
  [14.4, 21.4, 'Les infectés ne dorment plus. Ils ne parlent plus. Ils marchent… et ils cherchent les vivants.'],
  [22.2, 27.6, 'Les réseaux sont coupés. La radio répète : restez groupés, protégez vos bases.'],
  [28.6, 33.4, 'Tu fais partie des derniers qui résistent. Ton téléphone est ton arme.'],
];

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const lerpV = (a, b, t) => new THREE.Vector3().lerpVectors(a, b, t);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };

// Caméra : un trajet par plan (position et point visé), avec une vitesse adoucie.
const SHOTS = [
  { t0: 0, t1: 7, from: V(6, 34, 46), to: V(2, 16, 14), lookFrom: V(0, 0, -60), lookTo: V(0, 2, -50) },
  { t0: 7, t1: 14, from: V(-3.2, 2.3, 6), to: V(-1.4, 2.0, -11), lookFrom: V(0, 1.8, -40), lookTo: V(0.5, 1.6, -42) },
  { t0: 14, t1: 22, from: V(1.6, 0.45, -12.5), to: V(0.9, 0.55, -15.5), lookFrom: V(-0.5, 1.5, -40), lookTo: V(0, 1.5, -36) },
  { t0: 22, t1: 28, from: V(0.35, 1.62, -18.6), to: V(0.25, 1.6, -19.6), lookFrom: V(0, 1.55, -26), lookTo: V(0, 1.6, -24) },
  { t0: 28, t1: DURATION, from: V(0, 1.7, -16.5), to: V(0, 9, 8), lookFrom: V(0, 1.4, -30), lookTo: V(0, 1, -45) },
];

// ---------- Textures générées ----------
function windowsTexture(seed) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#1b1715'; x.fillRect(0, 0, 64, 128);
  let s = seed * 7919;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let r = 0; r < 16; r++) {
    for (let col = 0; col < 8; col++) {
      const lit = rnd() < 0.16;
      x.fillStyle = lit ? (rnd() < 0.5 ? '#ffcf7a' : '#ffad4a') : (rnd() < 0.5 ? '#0c0b0d' : '#16141a');
      x.fillRect(col * 8 + 2, r * 8 + 2, 4, 5);
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}
function glowTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ---------- Musique et sons (Web Audio) ----------
function makeScore(ctx) {
  const master = ctx.createGain(); master.gain.value = 0; master.connect(vol(ctx));
  const t0 = ctx.currentTime;
  master.gain.linearRampToValueAtTime(0.9, t0 + 2);
  const nodes = [];
  const osc = (type, f, g, dest, start = 0, stop = DURATION) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const gg = ctx.createGain(); gg.gain.value = g; o.connect(gg).connect(dest);
    o.start(t0 + start); o.stop(t0 + stop); nodes.push(o); return { o, g: gg };
  };
  // Nappe grave (deux dents de scie désaccordées, filtrées)
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 6; lp.connect(master);
  lp.frequency.setValueAtTime(220, t0); lp.frequency.linearRampToValueAtTime(700, t0 + 27); lp.frequency.linearRampToValueAtTime(240, t0 + 34);
  osc('sawtooth', 55, 0.22, lp); osc('sawtooth', 55.4, 0.22, lp); osc('sawtooth', 82.4, 0.1, lp, 7);
  // Accord mineur aigu qui monte en tension
  const pad = ctx.createGain(); pad.gain.value = 0; pad.connect(master);
  pad.gain.setValueAtTime(0, t0 + 13); pad.gain.linearRampToValueAtTime(0.06, t0 + 20); pad.gain.linearRampToValueAtTime(0.1, t0 + 28); pad.gain.linearRampToValueAtTime(0, t0 + 29);
  for (const f of [220, 261.6, 329.6]) osc('triangle', f, 0.35, pad, 12, 30);
  // Battements de cœur, de plus en plus rapides
  const beat = (at, vol) => {
    for (const [d, f] of [[0, 62], [0.22, 52]]) {
      const o = ctx.createOscillator(); o.type = 'sine';
      const g = ctx.createGain(); const t = t0 + at + d;
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.18);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g).connect(master); o.start(t); o.stop(t + 0.22); nodes.push(o);
    }
  };
  for (let at = 14, gap = 1.1; at < 27.5; at += gap, gap = Math.max(0.55, gap * 0.95)) beat(at, 0.7);
  // Bruit (vent, grésillement radio)
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const noise = (start, stop, freq, type, vol, q = 0.7) => {
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    g.gain.setValueAtTime(0, t0 + start); g.gain.linearRampToValueAtTime(vol, t0 + start + 0.4); g.gain.setValueAtTime(vol, t0 + stop - 0.4); g.gain.linearRampToValueAtTime(0, t0 + stop);
    src.connect(f).connect(g).connect(master); src.start(t0 + start); src.stop(t0 + stop); nodes.push(src);
    return f;
  };
  noise(0, DURATION, 400, 'lowpass', 0.12);                 // vent
  noise(22, 27.8, 1800, 'bandpass', 0.22, 1.5);             // radio
  noise(28.2, 28.9, 120, 'lowpass', 0.6);                   // impact
  // « Braam » final sur le titre
  const braam = ctx.createBiquadFilter(); braam.type = 'lowpass'; braam.frequency.value = 500; braam.connect(master);
  const bg = ctx.createGain(); bg.gain.value = 0; bg.connect(braam);
  bg.gain.setValueAtTime(0, t0 + 28.3); bg.gain.linearRampToValueAtTime(0.5, t0 + 28.4); bg.gain.exponentialRampToValueAtTime(0.001, t0 + 33);
  for (const f of [41.2, 41.6, 82.4, 123.5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(bg); o.start(t0 + 28.3); o.stop(t0 + 33.2); nodes.push(o); }
  return {
    stop() {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + 0.6);
      setTimeout(() => { for (const n of nodes) { try { n.stop(); } catch { /* déjà arrêté */ } } master.disconnect(); }, 800);
    },
  };
}

// ---------- Voix off ----------
function frenchVoice() {
  const vs = window.speechSynthesis?.getVoices?.() || [];
  return vs.find((v) => /^fr(-|_)FR/i.test(v.lang) && /male|homme|thomas|daniel|paul/i.test(v.name))
    || vs.find((v) => /^fr(-|_)FR/i.test(v.lang)) || vs.find((v) => /^fr/i.test(v.lang)) || null;
}
function speak(text) {
  try {
    const synth = window.speechSynthesis; if (!synth) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR'; u.rate = 0.98; u.pitch = 0.78; u.volume = 1;
    const v = frenchVoice(); if (v) u.voice = v;
    synth.speak(u);
  } catch { /* pas de voix : sous-titres seulement */ }
}

// ---------- La scène ----------
function buildCity(scene) {
  // Ciel : dégradé rouge sombre vers le noir
  const skyGeo = new THREE.SphereGeometry(400, 24, 12);
  const col = [];
  for (let i = 0; i < skyGeo.attributes.position.count; i++) {
    const y = skyGeo.attributes.position.getY(i) / 400;
    const c = new THREE.Color(0x2a0a06).lerp(new THREE.Color(0x050406), clamp01(y * 2.2));
    col.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
  // Lune
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,236,210,1)', 'rgba(255,200,160,0)'), fog: false, depthWrite: false }));
  moon.position.set(-70, 90, -260); moon.scale.setScalar(36); scene.add(moon);
  // Sol (asphalte) et trottoirs
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 240), new THREE.MeshStandardMaterial({ color: 0x1c1a1a, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.z = -60; scene.add(ground);
  const walk = new THREE.MeshStandardMaterial({ color: 0x2d2a27, roughness: 0.9 });
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.15, 240), walk); w.position.set(sx * 6.2, 0.075, -60); scene.add(w); }
  // Marquage au sol
  const lineM = new THREE.MeshBasicMaterial({ color: 0x6b6250 });
  for (let z = 10; z > -130; z -= 6) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 2.5), lineM); l.rotation.x = -Math.PI / 2; l.position.set(0, 0.01, z); scene.add(l); }
  // Immeubles (trois matériaux partagés pour rester léger)
  const mats = [1, 2, 3].map((k) => {
    const t = windowsTexture(k);
    return new THREE.MeshStandardMaterial({ color: 0xb8aa98, map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.75, roughness: 0.9 });
  });
  const roofM = new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 1 });
  let seed = 3;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const sx of [-1, 1]) {
    for (let z = 14; z > -140;) {
      const w = 6 + rnd() * 6, d = 6 + rnd() * 7, h = 8 + rnd() * 22;
      const m = mats[Math.floor(rnd() * 3)].clone();
      m.map = m.map.clone(); m.map.repeat.set(w / 8, h / 16); m.map.needsUpdate = true; m.emissiveMap = m.map;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [m, m, roofM, roofM, m, m]);
      b.position.set(sx * (7.5 + w / 2 + rnd() * 2), h / 2, z - d / 2);
      scene.add(b);
      z -= d + rnd() * 1.5;
    }
  }
  // Minaret
  const stone = new THREE.MeshStandardMaterial({ color: 0x6d5a48, roughness: 0.9 });
  const tower = new THREE.Mesh(new THREE.BoxGeometry(4, 34, 4), stone); tower.position.set(-17, 17, -78); scene.add(tower);
  const top = new THREE.Mesh(new THREE.BoxGeometry(5, 2, 5), stone); top.position.set(-17, 34.5, -78); scene.add(top);
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(2.2, 5, 2.2), stone); lantern.position.set(-17, 38, -78); scene.add(lantern);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f6b4f, roughness: 0.6 }));
  dome.position.set(-17, 40.5, -78); scene.add(dome);
  // Voiture accidentée, feux arrière allumés
  const car = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0x5b6670, metalness: 0.6, roughness: 0.45 });
  car.add(at(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 4.2), paint), 0, 0.55, 0));
  car.add(at(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 2.2), new THREE.MeshStandardMaterial({ color: 0x101418, metalness: 0.4, roughness: 0.2 })), 0, 1.15, 0.2));
  const tail = new THREE.MeshBasicMaterial({ color: 0xff2010 });
  for (const sx of [-0.7, 0.7]) car.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.05), tail), sx, 0.7, 2.12));
  car.position.set(3.2, 0, -27); car.rotation.set(0, 0.5, 0.06); scene.add(car);
  const tailLight = new THREE.PointLight(0xff2a10, 3, 7, 2); tailLight.position.set(3.4, 0.8, -25); scene.add(tailLight);
}

function buildLamps(scene) {
  const pole = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.5, roughness: 0.6 });
  const bulbM = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  const halo = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,210,150,.9)', 'rgba(255,170,90,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const lamps = [];
  for (const [x, z] of [[-5.2, -4], [5.2, -16], [-5.2, -30], [5.2, -46]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 6, 8), pole); p.position.set(x, 3, z); scene.add(p);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), bulbM); bulb.position.set(x * 0.85, 5.9, z); scene.add(bulb);
    const s = new THREE.Sprite(halo.clone()); s.position.copy(bulb.position); s.scale.setScalar(2.4); scene.add(s);
    const light = new THREE.PointLight(0xffc27a, 6, 16, 1.6); light.position.copy(bulb.position); scene.add(light);
    lamps.push({ light, sprite: s, bulb, base: 6 });
  }
  return lamps;
}

function buildEmbers(scene) {
  const n = 160, pos = new Float32Array(n * 3), speed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 30; pos[i * 3 + 1] = Math.random() * 20; pos[i * 3 + 2] = -20 - Math.random() * 70; speed[i] = 0.4 + Math.random() * 1.2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff7a2a, size: 0.12, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(pts);
  const glow = new THREE.PointLight(0xff5a18, 30, 60, 1.4); glow.position.set(4, 3, -70); scene.add(glow);
  return { pts, speed, glow };
}

// ---------- Interface (bandes noires, sous-titres, titre, passer) ----------
function buildOverlay() {
  const el = document.createElement('div');
  el.id = 'cinematic';
  el.innerHTML = `
    <canvas></canvas>
    <div class="cine-bar top"></div><div class="cine-bar bottom"></div>
    <div class="cine-static"></div>
    <div class="cine-fade"></div>
    <div class="cine-title"><small>Lensfire · Zombies</small><b>JOUR ZÉRO</b><span>Maroc · 3 jours après l'épidémie</span></div>
    <p class="cine-sub"></p>
    <div class="cine-start hidden"><button class="btn primary">▶ Lancer l'intro</button><small>Son conseillé</small></div>
    <button class="cine-skip">Passer ›</button>`;
  document.body.appendChild(el);
  return el;
}

// Lance la cinématique. Renvoie une promesse résolue à la fin (ou quand on passe).
export function playCinematic() {
  return new Promise((resolve) => {
    const el = buildOverlay();
    const canvas = el.querySelector('canvas');
    const sub = el.querySelector('.cine-sub');
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    } catch {
      el.remove(); resolve(false); return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x1c0c08, 0.022);
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 600);
    scene.add(new THREE.HemisphereLight(0x5a4a5a, 0x140a08, 0.7));
    const moonLight = new THREE.DirectionalLight(0x9db4ff, 0.6); moonLight.position.set(-40, 60, -80); scene.add(moonLight);
    buildCity(scene);
    const lamps = buildLamps(scene);
    const embers = buildEmbers(scene);

    let score = null, start = 0, done = false, raf = 0, lastLine = -1, w = 0, h = 0, last = 0;
    // Infectés : chargés en arrière-plan, ils apparaissent dès que le modèle est prêt.
    const walkers = [];
    loadZombieModel().then((m) => {
      if (done) return;
      const spots = [[0, -40, 0.75, 0], [-1.6, -43, 0.68, 0.4], [1.9, -45.5, 0.72, 0.8], [-3.2, -50, 0.65, 0.2], [3.3, -52, 0.7, 0.6], [0.6, -56, 0.62, 0.9], [-0.9, -61, 0.66, 0.3]];
      for (const [x, z, speed, phase] of spots) {
        const root = cloneSkinned(m.template);
        dressZombie(root);
        const s = (1.75 + Math.random() * 0.15) / m.modelH;
        root.scale.setScalar(s); root.position.y = m.lift * s;
        const holder = new THREE.Group(); holder.add(root); holder.position.set(x, 0, z); scene.add(holder);
        const mixer = new THREE.AnimationMixer(root);
        const clip = m.clips.find((c) => c.name === 'walk') || m.clips[0];
        if (clip) { const a = mixer.clipAction(clip); a.time = phase; a.timeScale = 0.8; a.play(); }
        walkers.push({ holder, mixer, z0: z, x0: x, speed, phase });
      }
    }).catch(() => {});

    const resize = () => {
      const W = window.innerWidth, H = window.innerHeight;
      if (W === w && H === h) return;
      w = W; h = H; renderer.setSize(W, H, false); camera.aspect = W / H;
      // En portrait, on élargit le champ pour garder la rue dans le cadre.
      camera.fov = W < H ? 62 : 42; camera.updateProjectionMatrix();
    };

    function finish() {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
      score?.stop();
      el.classList.add('out');
      setTimeout(() => {
        renderer.dispose(); renderer.forceContextLoss?.();
        el.remove(); resolve(true);
      }, 600);
    }
    el.querySelector('.cine-skip').onclick = finish;

    function frame(now) {
      if (done) return;
      const t = Math.max(0, (now - start) / 1000);
      const dt = Math.min(0.05, Math.max(0, (now - (last || now)) / 1000)); last = now;
      if (t >= DURATION) { finish(); return; }
      resize();
      // Caméra
      const shot = SHOTS.find((s) => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];
      const k = smooth(clamp01((t - shot.t0) / (shot.t1 - shot.t0)));
      camera.position.copy(lerpV(shot.from, shot.to, k));
      // Légère caméra à l'épaule
      camera.position.x += Math.sin(t * 1.3) * 0.03; camera.position.y += Math.sin(t * 1.9) * 0.02;
      camera.lookAt(lerpV(shot.lookFrom, shot.lookTo, k));
      // Lampadaire qui grésille
      for (const [i, L] of lamps.entries()) {
        const flick = i === 1 ? (Math.sin(t * 37) > 0.6 || Math.random() < 0.05 ? 0.1 : 1) : 1;
        L.light.intensity = L.base * flick; L.sprite.material.opacity = flick; L.bulb.visible = flick > 0.5;
      }
      // Braises qui montent, lueur d'incendie
      const p = embers.pts.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) + embers.speed[i] * dt;
        if (y > 22) y = 0;
        p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * 0.004);
      }
      p.needsUpdate = true;
      embers.glow.intensity = 26 + Math.sin(t * 7) * 4 + Math.random() * 6;
      // Infectés : ils avancent vers la caméra
      for (const z of walkers) {
        z.mixer.update(dt);
        z.holder.position.z = z.z0 + Math.max(0, t - 6) * z.speed;
        z.holder.position.x = z.x0 + Math.sin(t * 0.6 + z.phase * 6) * 0.25;
        z.holder.rotation.y = Math.sin(t * 0.8 + z.phase * 5) * 0.12;
      }
      // Sous-titres et voix off
      const li = LINES.findIndex(([a, b]) => t >= a && t < b);
      if (li !== lastLine) {
        lastLine = li;
        sub.classList.toggle('on', li >= 0);
        if (li >= 0) { sub.textContent = LINES[li][2]; speak(LINES[li][2]); }
      }
      el.classList.toggle('radio', t >= 22 && t < 27.8);
      el.classList.toggle('title', t >= 28.4 && t < 35.8);
      el.classList.toggle('fade', t >= 35.8 || t < 0.6);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    }

    function begin() {
      el.querySelector('.cine-start').classList.add('hidden');
      unlockAudio();
      const ctx = audioCtx();
      try { if (ctx && ctx.state === 'running') score = makeScore(ctx); } catch { score = null; }
      try { window.speechSynthesis?.getVoices(); } catch { /* ignore */ }
      start = performance.now();
      raf = requestAnimationFrame(frame);
    }
    // Le son exige un toucher : si le navigateur l'a bloqué, on demande de toucher.
    const ctx = audioCtx();
    if (ctx && ctx.state === 'running') begin();
    else {
      const st = el.querySelector('.cine-start'); st.classList.remove('hidden');
      resize(); camera.position.copy(SHOTS[0].from); camera.lookAt(SHOTS[0].lookFrom); renderer.render(scene, camera);
      st.querySelector('button').onclick = begin;
    }
  });
}
