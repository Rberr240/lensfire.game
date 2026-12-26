// Carte du lieu de jeu (« arène ») : zone jouable, obstacles, grille de navigation.
// Construite par l'hôte quand il analyse le lieu, envoyée aux invités sous forme compacte,
// puis utilisée par la simulation des zombies (apparition, déplacement, murs).
//
// Repère : mètres, x vers l'est, y vers le nord, autour de l'ancre (position de départ de l'hôte).
// Module pur (aucune dépendance au navigateur) : testé avec `node --test tests/`.

export const ARENA_V = 1;
const MAX_POLY = 200, MAX_OBS = 300, MAX_COORD = 500;
const MARGIN = 0.25;       // m : un zombie ne frôle pas les obstacles
export const WALL_H = 1.2; // m : au-dessus, un obstacle arrête les balles et cache la vue

// ---------- Géométrie ----------
export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function polyArea(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
  return Math.abs(a / 2);
}

// Point dans un obstacle (boîte orientée), agrandi de m.
function inObstacle(x, y, o, m = 0) {
  const c = Math.cos(-o.r), s = Math.sin(-o.r);
  const dx = x - o.x, dy = y - o.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= o.w / 2 + m && Math.abs(ly) <= o.d / 2 + m;
}

// Segment p→q contre une boîte orientée : fraction t (0..1) du premier contact, ou null.
function segBox(p, q, o) {
  const c = Math.cos(-o.r), s = Math.sin(-o.r);
  const tx = (x, y) => [(x - o.x) * c - (y - o.y) * s, (x - o.x) * s + (y - o.y) * c];
  const [ax, ay] = tx(p.x, p.y), [bx, by] = tx(q.x, q.y);
  const dx = bx - ax, dy = by - ay, hx = o.w / 2, hy = o.d / 2;
  let t0 = 0, t1 = 1;
  for (const [d, a, h] of [[dx, ax, hx], [dy, ay, hy]]) {
    if (Math.abs(d) < 1e-9) { if (a < -h || a > h) return null; continue; }
    let u = (-h - a) / d, v = (h - a) / d;
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 > t1) return null;
  }
  return t0;
}

// Segment p→q contre un segment a→b : fraction t sur p→q, ou null.
function segSeg(p, q, a, b) {
  const rx = q.x - p.x, ry = q.y - p.y, sx = b[0] - a[0], sy = b[1] - a[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((a[0] - p.x) * sy - (a[1] - p.y) * sx) / den;
  const u = ((a[0] - p.x) * ry - (a[1] - p.y) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

// Rectangle (pièce) centré en (cx, cy), w le long de l'est, d le long du nord, tourné de r.
export function rectPoly(w, d, cx = 0, cy = 0, r = 0) {
  const c = Math.cos(r), s = Math.sin(r);
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
}

export function circlePoly(radius, cx = 0, cy = 0, n = 24) {
  return Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * radius, cy + Math.sin((i / n) * Math.PI * 2) * radius]);
}

// Enveloppe convexe (pour un nuage de points du scan).
export function convexHull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cross(up.at(-2), up.at(-1), q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

// ---------- Construction ----------
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const clampC = (v) => Math.max(-MAX_COORD, Math.min(MAX_COORD, num(v)));

/**
 * kind : 'indoor' (lieu fermé : les bords sont des murs) | 'outdoor' (lieu ouvert).
 * poly : [[x, y], …] zone jouable. obstacles : [{ x, y, w, d, h, r }].
 * spot : où se tient l'hôte à la fin de l'analyse. anchor : { lat, lon } ou null.
 */
export function buildArena({ kind = 'outdoor', poly, obstacles = [], spot = null, anchor = null, quality = 0, source = 'guide', cell } = {}) {
  poly = (poly || []).slice(0, MAX_POLY).map(([x, y]) => [clampC(x), clampC(y)]);
  if (poly.length < 3 || polyArea(poly) < 1) throw new Error('Zone de jeu trop petite.');
  const obs = obstacles.slice(0, MAX_OBS).map((o) => ({
    x: clampC(o.x), y: clampC(o.y), w: Math.max(0.1, Math.min(50, num(o.w, 0.5))), d: Math.max(0.1, Math.min(50, num(o.d, 0.5))),
    h: Math.max(0.1, Math.min(10, num(o.h, 1))), r: num(o.r),
  }));
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const [x, y] of poly) { minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y); }
  const size = Math.max(maxx - minx, maxy - miny);
  cell ||= kind === 'indoor' ? 0.25 : size > 80 ? 1 : 0.5;
  const w = Math.max(1, Math.ceil((maxx - minx) / cell)), h = Math.max(1, Math.ceil((maxy - miny) / cell));
  const grid = new Uint8Array(w * h);
  const edge = kind === 'indoor' ? MARGIN : 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = minx + (i + 0.5) * cell, y = miny + (j + 0.5) * cell;
      if (!pointInPoly(x, y, poly)) continue;
      if (edge && distToPolyEdge(x, y, poly) < edge) continue;
      if (obs.some((o) => inObstacle(x, y, o, MARGIN))) continue;
      grid[j * w + i] = 1;
    }
  }
  let walk = 0;
  for (const g of grid) walk += g;
  const a = { v: ARENA_V, kind: kind === 'indoor' ? 'indoor' : 'outdoor', cell, ox: minx, oy: miny, w, h, grid, poly, obs, size,
    spot: spot ? { x: clampC(spot.x), y: clampC(spot.y) } : null, anchor: anchor && Number.isFinite(anchor.lat) ? { lat: +anchor.lat, lon: +anchor.lon } : null,
    quality: Math.max(0, Math.min(100, Math.round(num(quality)))), source: String(source).slice(0, 12), area: walk * cell * cell };
  if (walk < 4) throw new Error('Pas assez de place libre pour jouer.');
  return a;
}

function distToPolyEdge(x, y, poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

// ---------- Format réseau (compact, versionné) ----------
const r1 = (v) => Math.round(v * 10) / 10;
export function encodeArena(a) {
  return {
    v: ARENA_V, k: a.kind === 'indoor' ? 'i' : 'o', c: a.cell,
    p: a.poly.flatMap(([x, y]) => [r1(x), r1(y)]),
    o: a.obs.map((o) => [r1(o.x), r1(o.y), r1(o.w), r1(o.d), r1(o.h), Math.round(o.r * 100) / 100]),
    s: a.spot ? [r1(a.spot.x), r1(a.spot.y)] : null,
    a: a.anchor ? [a.anchor.lat, a.anchor.lon] : null,
    q: a.quality, src: a.source,
  };
}

// Données reçues du réseau : tout est vérifié. Renvoie null si invalide.
export function decodeArena(m) {
  try {
    if (!m || m.v !== ARENA_V || !Array.isArray(m.p) || m.p.length < 6) return null;
    const poly = [];
    for (let i = 0; i + 1 < Math.min(m.p.length, MAX_POLY * 2); i += 2) poly.push([num(m.p[i]), num(m.p[i + 1])]);
    const obstacles = (Array.isArray(m.o) ? m.o : []).slice(0, MAX_OBS).filter(Array.isArray).map(([x, y, w, d, h, r]) => ({ x, y, w, d, h, r }));
    const cell = [0.25, 0.5, 1].includes(m.c) ? m.c : undefined;
    return buildArena({
      kind: m.k === 'i' ? 'indoor' : 'outdoor', poly, obstacles, cell, quality: m.q, source: m.src,
      spot: Array.isArray(m.s) ? { x: m.s[0], y: m.s[1] } : null,
      anchor: Array.isArray(m.a) ? { lat: num(m.a[0], NaN), lon: num(m.a[1], NaN) } : null,
    });
  } catch { return null; }
}

// ---------- Requêtes ----------
export function cellIndex(a, x, y) {
  const i = Math.floor((x - a.ox) / a.cell), j = Math.floor((y - a.oy) / a.cell);
  return i < 0 || j < 0 || i >= a.w || j >= a.h ? -1 : j * a.w + i;
}
const center = (a, k) => ({ x: a.ox + ((k % a.w) + 0.5) * a.cell, y: a.oy + (Math.floor(k / a.w) + 0.5) * a.cell });

export function walkable(a, x, y) { const k = cellIndex(a, x, y); return k >= 0 && a.grid[k] === 1; }

// Case libre la plus proche (recherche en anneaux).
export function nearestWalkable(a, x, y) {
  if (walkable(a, x, y)) return { x, y };
  const ci = Math.floor((x - a.ox) / a.cell), cj = Math.floor((y - a.oy) / a.cell);
  const R = Math.max(a.w, a.h);
  for (let r = 1; r <= R; r++) {
    let best = null, bd = Infinity;
    for (let j = cj - r; j <= cj + r; j++) {
      for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= a.w || j >= a.h) continue;
        const k = j * a.w + i;
        if (!a.grid[k]) continue;
        const c = center(a, k), d = Math.hypot(c.x - x, c.y - y);
        if (d < bd) { bd = d; best = c; }
      }
    }
    if (best) return best;
  }
  return { x, y };
}

// Ligne droite praticable (pour lisser les chemins).
export function clearPath(a, p, q) {
  const L = Math.hypot(q.x - p.x, q.y - p.y), n = Math.max(1, Math.ceil(L / (a.cell * 0.5)));
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    if (!walkable(a, p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t)) return false;
  }
  return true;
}

// Premier obstacle haut (ou mur du lieu fermé) entre p et q : distance en m, ou null.
// Sert aux balles et à la vue (zombies cachés).
export function wallBetween(a, p, q, minH = WALL_H) {
  const L = Math.hypot(q.x - p.x, q.y - p.y);
  let best = null;
  for (const o of a.obs) {
    if (o.h < minH) continue;
    const t = segBox(p, q, o);
    if (t !== null && (best === null || t < best)) best = t;
  }
  if (a.kind === 'indoor') {
    for (let i = 0, j = a.poly.length - 1; i < a.poly.length; j = i++) {
      const t = segSeg(p, q, a.poly[j], a.poly[i]);
      if (t !== null && t > 1e-3 && (best === null || t < best)) best = t;
    }
  }
  return best === null ? null : best * L;
}

// Petit tas binaire pour A*.
class Heap {
  constructor() { this.k = []; this.f = []; }
  get size() { return this.k.length; }
  push(k, f) {
    const K = this.k, F = this.f; let i = K.length; K.push(k); F.push(f);
    while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; K[i] = K[p]; F[i] = F[p]; i = p; }
    K[i] = k; F[i] = f;
  }
  pop() {
    const K = this.k, F = this.f, top = K[0], lk = K.pop(), lf = F.pop();
    if (K.length) {
      let i = 0; const n = K.length;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && F[c + 1] < F[c]) c++;
        if (F[c] >= lf) break;
        K[i] = K[c]; F[i] = F[c]; i = c;
      }
      K[i] = lk; F[i] = lf;
    }
    return top;
  }
}

/**
 * Chemin de from à to qui contourne les obstacles (A* sur la grille, 8 directions, sans couper les coins),
 * puis lissé en lignes droites. Renvoie la liste des points de passage (sans le départ), ou [] si impossible.
 */
export function findPath(a, from, to, maxNodes = 60000) {
  const s0 = nearestWalkable(a, from.x, from.y), g0 = nearestWalkable(a, to.x, to.y);
  const S = cellIndex(a, s0.x, s0.y), G = cellIndex(a, g0.x, g0.y);
  if (S < 0 || G < 0) return [];
  if (S === G) return [{ x: g0.x, y: g0.y }];
  const W = a.w, H = a.h, N = W * H;
  const g = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const gx = G % W, gy = Math.floor(G / W);
  const hf = (k) => { const dx = Math.abs((k % W) - gx), dy = Math.abs(Math.floor(k / W) - gy); return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy); };
  const open = new Heap(); g[S] = 0; open.push(S, hf(S));
  let seen = 0, found = false;
  while (open.size && seen++ < maxNodes) {
    const k = open.pop();
    if (closed[k]) continue;
    if (k === G) { found = true; break; }
    closed[k] = 1;
    const x = k % W, y = Math.floor(k / W);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx;
        if (!a.grid[n] || closed[n]) continue;
        if (dx && dy && (!a.grid[y * W + nx] || !a.grid[ny * W + x])) continue; // pas de coin coupé
        const ng = g[k] + (dx && dy ? Math.SQRT2 : 1);
        if (ng < g[n]) { g[n] = ng; came[n] = k; open.push(n, ng + hf(n)); }
      }
    }
  }
  if (!found) return [];
  const cells = [];
  for (let k = G; k !== -1; k = came[k]) cells.push(k);
  cells.reverse();
  const pts = cells.map((k) => center(a, k));
  pts[pts.length - 1] = { x: g0.x, y: g0.y };
  // Lissage : on saute les points tant que la ligne droite reste praticable.
  const out = []; let cur = s0, i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !clearPath(a, cur, pts[j])) j--;
    out.push(pts[j]); cur = pts[j]; i = j;
  }
  if (!out.length) out.push(pts[pts.length - 1]);
  return out;
}

// Case libre au hasard (rng : fonction 0..1), avec un filtre optionnel.
export function randomWalkable(a, rng = Math.random, filter = null, tries = 80) {
  for (let t = 0; t < tries; t++) {
    const k = Math.floor(rng() * a.grid.length);
    if (!a.grid[k]) continue;
    const c = center(a, k);
    if (!filter || filter(c)) return c;
  }
  return null;
}

/**
 * Point d'apparition d'un zombie : dans la zone, assez loin des joueurs, de préférence caché
 * derrière un obstacle (ou hors de la pièce de vue), sinon le plus loin possible.
 */
// far : distance idéale au plus (m) ; sur une grande carte, les zombies n'apparaissent pas à l'autre bout.
// front { x, y, h, arc } : préfère un point visible devant ce joueur (cap h, demi-angle arc, degrés).
export function spawnPoint(a, players, rng = Math.random, front = null, far = 30) {
  const minD = Math.min(6, Math.max(1.5, a.size * 0.3)), maxD = Math.max(minD + 2, Math.min(far, a.size));
  let best = null, bs = -Infinity;
  for (let t = 0; t < (front ? 200 : 60); t++) {
    const c = randomWalkable(a, rng, null, 20);
    if (!c) continue;
    let dmin = Infinity, hidden = true;
    for (const p of players) {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      dmin = Math.min(dmin, d);
      if (hidden && wallBetween(a, p, c) === null) hidden = false;
    }
    if (!players.length) dmin = maxD;
    if (dmin < minD) continue;
    let bonus = hidden ? 100 : 0;
    if (front) {
      const rel = Math.abs(((Math.atan2(c.x - front.x, c.y - front.y) * 180 / Math.PI - front.h + 900) % 360) - 180);
      // Rien de libre dans l'arc : au plus près de la direction regardée.
      bonus = (rel <= front.arc ? 300 : 200 * (1 - rel / 180)) + (hidden ? 0 : 100);
    }
    const score = bonus + Math.min(dmin, maxD) - Math.max(0, dmin - maxD) * 2 + rng();
    if (score > bs) { bs = score; best = c; }
  }
  return best || randomWalkable(a, rng) || nearestWalkable(a, 0, 0);
}

// Nombre de zombies en même temps adapté à la taille du lieu.
export function maxAliveFor(a, base) {
  return Math.max(2, Math.min(base, Math.round(a.area / 10)));
}
