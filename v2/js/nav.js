// Déplacement de foule des zombies avec Recast/Detour (sur l'hôte ; ?nav=astar pour comparer).
// La surface de marche vient de la grille de js/arena.js : mêmes zones libres que le calcul A* habituel.
// Chargé à la demande (WebAssembly) ; sans lui, HostGame garde son calcul A*.
import { nearestWalkable, findPath } from './arena.js';

const SUB = 0.05;       // s : pas de simulation de la foule
const RADIUS = 0.35;    // m : rayon d'un zombie de taille normale
// Virages anticipés, écart entre voisins, chemins optimisés. Sans l'évitement dynamique (2) :
// il figeait les zombies lents le long des murs. Les corps se repoussent quand même.
const SEP = 0.35;       // séparation, en part de la vitesse : plus forte, elle repousse sans fin un zombie lent.
const FLAGS = 1 | 4 | 8 | 16;

// Grille → triangles : une bande par suite de cases libres, un peu rétrécie pour ne pas déborder.
export function gridTriangles(a) {
  const pos = [], idx = [], e = a.cell * 0.02;
  for (let j = 0; j < a.h; j++) {
    for (let i = 0; i < a.w; i++) {
      if (!a.grid[j * a.w + i]) continue;
      let k = i; while (k + 1 < a.w && a.grid[j * a.w + k + 1]) k++;
      const x0 = a.ox + i * a.cell + e, x1 = a.ox + (k + 1) * a.cell - e, y0 = a.oy + j * a.cell + e, y1 = a.oy + (j + 1) * a.cell - e, n = pos.length / 3;
      // Repère de Recast : (x, hauteur, -y).
      pos.push(x0, 0, -y0, x1, 0, -y0, x1, 0, -y1, x0, 0, -y1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      i = k;
    }
  }
  return { pos, idx };
}

let libs = null;
function load() {
  libs ||= Promise.all([import('@recast-navigation/core'), import('@recast-navigation/generators'), import('../vendor/recast/recast-navigation.wasm.js')])
    .then(async ([core, gen, wasm]) => { await core.init(wasm.default); return { core, gen }; })
    .catch((err) => { libs = null; throw err; });
  return libs;
}

// { want, hold, step, destroy } pour HostGame, ou une erreur si la bibliothèque ou la carte ne convient pas.
export async function createCrowdNav(arena, { maxAgents = 32, scaleOf = () => 1, agent: extra = {} } = {}) {
  const { core, gen } = await load();
  const { pos, idx } = gridTriangles(arena), c = arena.cell;
  const xs = [arena.ox, arena.ox + arena.w * c], ys = [arena.oy, arena.oy + arena.h * c];
  const res = gen.generateSoloNavMesh(pos, idx, {
    cs: c, ch: 0.1, walkableRadius: 0, walkableHeight: 10, walkableClimb: 1, walkableSlopeAngle: 45,
    maxSimplificationError: 0.4, minRegionArea: 0, mergeRegionArea: 20,
    bounds: [[xs[0], -0.5, -ys[1]], [xs[1], 2, -ys[0]]], // cases de Recast alignées sur la grille
  });
  if (!res.success) throw new Error(`Recast : ${res.error}`);
  const crowd = new core.Crowd(res.navMesh, { maxAgents, maxAgentRadius: 1 });
  const agents = new Map(); // id du zombie → { agent, goal, sp }

  function agentOf(z, sp) {
    let e = agents.get(z.id);
    if (!e) {
      const p = nearestWalkable(arena, z.x, z.y);
      const agent = crowd.addAgent({ x: p.x, y: 0, z: -p.y }, {
        radius: RADIUS * scaleOf(z.kind), height: 1.8, maxSpeed: sp, maxAcceleration: 6, collisionQueryRange: 1.6, pathOptimizationRange: 8, separationWeight: SEP * sp, updateFlags: FLAGS, ...extra,
      });
      e = { agent, goal: null, sp, x: p.x, y: p.y, still: 0 }; agents.set(z.id, e);
    }
    if (e.sp !== sp) { e.sp = sp; e.agent.maxSpeed = sp; e.agent.separationWeight = SEP * sp; }
    return e;
  }
  // Filet de sécurité : Detour bloque parfois un zombie pile sur l'angle d'un mur. S'il n'avance plus
  // sans personne à côté, on l'avance de 40 cm sur le chemin A* et il repart.
  function unstick(z, e, dt) {
    if (!e.goal || Math.hypot(z.x - e.x, z.y - e.y) > 0.15) { e.x = z.x; e.y = z.y; e.still = 0; return; }
    e.still += dt;
    if (e.still < 1.5 || Math.hypot(z.x - e.goal.x, z.y - e.goal.y) < 1) return;
    e.still = 0;
    for (const o of agents.values()) if (o !== e) { const q = o.agent.position(); if (Math.hypot(q.x - z.x, -q.z - z.y) < 1.2) return; }
    const next = findPath(arena, z, e.goal).find((q) => Math.hypot(q.x - z.x, q.y - z.y) > 0.05);
    if (!next) return;
    const d = Math.hypot(next.x - z.x, next.y - z.y), k = Math.min(1, 0.4 / d);
    z.x += (next.x - z.x) * k; z.y += (next.y - z.y) * k;
    e.agent.teleport({ x: z.x, y: 0, z: -z.y }); e.goal = null; // la cible est redemandée au pas suivant
  }
  return {
    // Le zombie marche vers goal à la vitesse sp (m/s).
    want(z, goal, sp) {
      const e = agentOf(z, sp);
      if (e.goal && Math.hypot(e.goal.x - goal.x, e.goal.y - goal.y) < 0.3) return;
      const p = nearestWalkable(arena, goal.x, goal.y);
      e.agent.requestMoveTarget({ x: p.x, y: 0, z: -p.y }); e.goal = { x: goal.x, y: goal.y };
    },
    // Le zombie s'arrête (il frappe) ; les autres le contournent.
    hold(z) { const e = agents.get(z.id); if (e?.goal) { e.agent.resetMoveTarget(); e.goal = null; } },
    // Avance la foule de dt secondes et écrit la position des zombies.
    step(zombies, dt) {
      const live = new Set();
      for (const z of zombies) if (!z.dead) live.add(z.id);
      for (const [id, e] of agents) if (!live.has(id)) { crowd.removeAgent(e.agent); agents.delete(id); }
      for (let t = 0; t < dt - 1e-6; t += SUB) crowd.update(SUB);
      for (const z of zombies) {
        const e = agents.get(z.id); if (!e || z.dead) continue;
        const p = e.agent.position(), v = e.agent.velocity();
        z.x = p.x; z.y = -p.z;
        if (z.state === 'walk') { z.vx = v.x; z.vy = -v.z; }
        unstick(z, e, dt);
      }
    },
    destroy() { crowd.destroy(); res.navMesh.destroy(); agents.clear(); },
  };
}
