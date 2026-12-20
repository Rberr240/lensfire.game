// « Démo lieu scanné » : le lieu analysé rendu en nuage de splats gaussiens avec Spark
// (MIT, sparkjsdev/spark). Chargé à la demande seulement (2,8 Mo) : rien n'est téléchargé
// pendant une partie. On peut aussi ouvrir son propre fichier .ply / .spz / .splat
// (export d'une appli de scan 3D gratuite) : tout reste sur le téléphone.
import * as THREE from 'three';
import { findPath, rectPoly, buildArena } from './arena.js';

const MAX_SPLATS = 90000;

// Pièce de démonstration quand aucun lieu n'a encore été analysé.
export function demoArena() {
  return buildArena({
    kind: 'indoor', poly: rectPoly(5, 6), spot: { x: 0, y: -1.5 }, quality: 60, source: 'demo',
    obstacles: [
      { x: 1.6, y: 1.2, w: 0.9, d: 2, h: 0.8, r: 0 },   // canapé
      { x: -1.8, y: 2.3, w: 1.2, d: 0.5, h: 1.9, r: 0 }, // armoire
      { x: -0.6, y: 0.4, w: 0.8, d: 0.8, h: 0.75, r: 0.4 }, // table basse
    ],
  });
}

// Graine fixe : la même carte donne toujours le même nuage.
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Couleurs « Jour zéro » : zellige sable et ocre au sol, chaux aux murs, rouge pour les grands meubles.
function tile(x, y, r) {
  const k = (Math.floor(x / 0.3) + Math.floor(y / 0.3)) & 1;
  const c = k ? new THREE.Color(0.78, 0.62, 0.42) : new THREE.Color(0.55, 0.36, 0.22);
  return c.offsetHSL(0, 0, (r() - 0.5) * 0.08);
}

/** Construit la liste des splats (centre, taille, couleur) à partir d'une carte. Exporté pour les tests. */
export function arenaSplats(a, max = MAX_SPLATS) {
  const r = rng(a.poly.length * 7919 + Math.round(a.area));
  const out = [];
  const push = (x, y, z, s, c, o = 0.9, flat = null) => { if (out.length < max) out.push({ x, y, z, s, c, o, flat }); };
  const minX = Math.min(...a.poly.map((p) => p[0])), maxX = Math.max(...a.poly.map((p) => p[0]));
  const minY = Math.min(...a.poly.map((p) => p[1])), maxY = Math.max(...a.poly.map((p) => p[1]));
  const span = Math.max(maxX - minX, maxY - minY);
  const step = Math.max(0.06, span / 160); // le nombre de points reste raisonnable dehors
  const inside = (x, y) => { let c = false; const P = a.poly; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  // Sol
  for (let x = minX; x <= maxX; x += step) for (let y = minY; y <= maxY; y += step) {
    const jx = x + (r() - 0.5) * step, jy = y + (r() - 0.5) * step;
    if (inside(jx, jy)) push(jx, 0, jy, step * 0.7, tile(jx, jy, r), 0.95, 'y');
  }
  // Murs (lieu fermé) : le long du contour, jusqu'à 2,4 m.
  if (a.kind === 'indoor') {
    for (let i = 0; i < a.poly.length; i++) {
      const [ax, ay] = a.poly[i], [bx, by] = a.poly[(i + 1) % a.poly.length];
      const len = Math.hypot(bx - ax, by - ay);
      for (let t = 0; t <= len; t += step * 1.2) for (let h = 0.05; h < 2.4; h += step * 1.2) {
        const u = t / len, light = h < 0.12 ? 0.55 : 0.86 + (r() - 0.5) * 0.06;
        push(ax + (bx - ax) * u, h, ay + (by - ay) * u, step * 0.75, new THREE.Color(light, light * 0.97, light * 0.9), 0.85);
      }
    }
  }
  // Obstacles : boîtes pleines (faces visibles), rouge pour les grands, ocre pour les bas.
  for (const o of a.obs) {
    const cos = Math.cos(o.r || 0), sin = Math.sin(o.r || 0);
    const base = o.h >= 1.2 ? new THREE.Color(0.72, 0.2, 0.17) : new THREE.Color(0.82, 0.58, 0.3);
    const st = Math.max(0.05, step * 0.8);
    const face = (lx, ly, h) => { const x = o.x + lx * cos - ly * sin, y = o.y + lx * sin + ly * cos; push(x, h, y, st * 0.8, base.clone().offsetHSL(0, 0, (r() - 0.5) * 0.1 - (h < o.h - 0.02 ? 0.06 : 0)), 0.95); };
    for (let lx = -o.w / 2; lx <= o.w / 2; lx += st) for (let ly = -o.d / 2; ly <= o.d / 2; ly += st) face(lx, ly, o.h);
    for (let h = 0; h < o.h; h += st) {
      for (let lx = -o.w / 2; lx <= o.w / 2; lx += st) { face(lx, -o.d / 2, h); face(lx, o.d / 2, h); }
      for (let ly = -o.d / 2; ly <= o.d / 2; ly += st) { face(-o.w / 2, ly, h); face(o.w / 2, ly, h); }
    }
  }
  // Chemin d'un zombie vers le joueur : traînée verte toxique (montre que la carte sert au jeu).
  const spot = a.spot || { x: 0, y: 0 };
  let far = null, fd = -1;
  for (const [x, y] of a.poly) { const d = Math.hypot(x - spot.x, y - spot.y); if (d > fd) { fd = d; far = { x, y }; } }
  const path = far ? findPath(a, far, spot) : [];
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], len = Math.hypot(q.x - p.x, q.y - p.y);
    for (let t = 0; t < len; t += 0.05) push(p.x + (q.x - p.x) * t / len, 0.03, p.y + (q.y - p.y) * t / len, 0.05, new THREE.Color(0.6, 0.88, 0.36), 1, 'y');
  }
  return { splats: out, path, spot, span };
}

let sparkMod = null;
async function spark() { return (sparkMod ||= await import('@sparkjsdev/spark')); }

/** Ouvre la visionneuse plein écran. arena : carte du lieu (sinon pièce de démonstration). */
export async function openSplatDemo(arena) {
  const a = arena || demoArena();
  const root = document.createElement('div');
  root.id = 'splat-demo';
  root.className = 'splat';
  root.innerHTML = `
    <canvas></canvas>
    <header class="splat-top">
      <button class="ascan-x" data-a="close" aria-label="Fermer">✕</button>
      <div><b>Lieu scanné · vue 3D</b><small>${arena ? 'Ta carte' : 'Pièce de démonstration'} · rendu en splats gaussiens (Spark)</small></div>
    </header>
    <p class="splat-status">Chargement du moteur 3D…</p>
    <footer class="splat-bottom">
      <label class="btn small"><input type="file" accept=".ply,.spz,.splat,.ksplat" hidden>Ouvrir mon scan (.ply, .spz)</label>
      <span class="splat-hint">Glisse pour tourner · pince pour zoomer</span>
    </footer>`;
  document.body.appendChild(root);
  const canvas = root.querySelector('canvas'), status = root.querySelector('.splat-status');
  let renderer = null, raf = 0, closed = false;
  const close = () => { closed = true; cancelAnimationFrame(raf); renderer?.dispose(); renderer?.forceContextLoss?.(); root.remove(); };
  root.querySelector('[data-a="close"]').onclick = close;
  try {
    const S = await spark();
    if (closed) return;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setClearColor(0x0a0b0d);
    const scene = new THREE.Scene();
    scene.add(new S.SparkRenderer({ renderer }));
    const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 500);
    const { splats, spot, span } = arenaSplats(a);
    const up = new THREE.Quaternion(), flatQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    const v = new THREE.Vector3(), sc = new THREE.Vector3();
    const mesh = new S.SplatMesh({
      constructSplats: (packed) => {
        // Carte : x = est, y = nord → three : x = est, z = -nord.
        for (const p of splats) {
          v.set(p.x, p.y, -p.z);
          if (p.flat) sc.set(p.s, p.s, p.s * 0.15); else sc.set(p.s, p.s, p.s);
          packed.pushSplat(v, sc, p.flat ? flatQ : up, p.o, p.c);
        }
      },
    });
    scene.add(mesh);
    let current = mesh;
    // Caméra en orbite autour du lieu.
    const target = new THREE.Vector3(spot.x, 0.6, -spot.y);
    let yaw = 0.7, pitch = 0.75, dist = Math.max(4, span * 1.1);
    const place = () => { camera.position.set(target.x + dist * Math.cos(pitch) * Math.sin(yaw), target.y + dist * Math.sin(pitch), target.z + dist * Math.cos(pitch) * Math.cos(yaw)); camera.lookAt(target); };
    const pts = new Map(); let pinch = 0;
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    canvas.addEventListener('pointerup', (e) => { pts.delete(e.pointerId); pinch = 0; });
    canvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = 0; });
    canvas.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      if (pts.size === 1) { yaw -= (e.clientX - p.x) * 0.008; pitch = Math.max(0.08, Math.min(1.45, pitch + (e.clientY - p.y) * 0.006)); }
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) { const [m, n] = [...pts.values()]; const d = Math.hypot(m.x - n.x, m.y - n.y); if (pinch) dist = Math.max(1.5, Math.min(span * 4 + 10, dist * pinch / d)); pinch = d; }
    });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.max(1.5, Math.min(span * 4 + 10, dist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: false });
    // Fichier du joueur : lu localement, jamais envoyé.
    root.querySelector('input[type=file]').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      status.textContent = `Lecture de ${f.name}…`; status.classList.remove('hidden');
      try {
        const m = new S.SplatMesh({ fileBytes: new Uint8Array(await f.arrayBuffer()), fileName: f.name });
        await m.initialized;
        m.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI); // la plupart des scans ont l'axe y vers le bas
        scene.remove(current); current.dispose?.(); scene.add(m); current = m;
        target.set(0, 0, 0); dist = 4; status.textContent = `${f.name} · ${m.packedSplats?.numSplats ?? '?'} splats`;
      } catch (err) { status.textContent = `Fichier illisible : ${err.message || err}`; }
    };
    const resize = () => { const w = root.clientWidth, h = root.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    addEventListener('resize', resize); resize();
    await mesh.initialized;
    if (closed) return;
    status.textContent = `${splats.length.toLocaleString('fr-FR')} splats · ${a.kind === 'indoor' ? 'lieu fermé' : 'lieu ouvert'} · ${Math.round(a.area)} m²`;
    root.dataset.ready = String(splats.length);
    const loop = () => { if (closed) return; raf = requestAnimationFrame(loop); if (!pts.size) yaw += 0.0015; place(); renderer.render(scene, camera); };
    loop();
  } catch (e) {
    status.textContent = `Vue 3D impossible sur cet appareil : ${e.message || e}`;
    root.dataset.error = '1';
  }
}
