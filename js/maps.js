// Cartes intégrées : jouables sans scan, sans GPS et sans caméra (décor 3D plein écran).
// Module pur (plan, obstacles) ; le décor est construit par js/<id>.js, chargé à la demande.
import { buildArena, rectPoly } from './arena.js';

// Ruelle de médina, 26 × 40 m. Bâtiments [x0, y0, x1, y1, teinte] (m, y vers le nord).
// Les rues forment des boucles : on n'est jamais coincé, et les zombies arrivent de partout.
export const MEDINA = {
  w: 26, d: 40, wallH: 5.6,
  blocks: [
    [-9.5, -16.5, -1.7, -8, 'white'], [1.7, -16.5, 9.5, -9, 'ochre'],
    [-9.5, -4.6, -4.4, 5, 'blue'], [4.6, -5.6, 9.5, 2.5, 'white'],
    [-9.5, 8.2, -1.8, 16.5, 'ochre'], [1.6, 5.8, 9.5, 11, 'blue'], [3.6, 14.2, 9.5, 16.5, 'white'],
  ],
  fountain: { x: 0.1, y: 0.2, r: 1.25, h: 0.75 },
  // Étals, caisses, tonneaux, jarres : { k, x, y, w, d, h, r }.
  props: [
    { k: 'stall', x: -3.6, y: -6.2, w: 2.2, d: 1, h: 0.9 }, { k: 'stall', x: 3.3, y: 4.1, w: 2.2, d: 1, h: 0.9 },
    { k: 'stall', x: -8.2, y: 6.6, w: 2.2, d: 0.9, h: 0.9 }, { k: 'stall', x: 11.9, y: -3, w: 1, d: 2.2, h: 0.9 },
    { k: 'crate', x: -1.25, y: -13.2, w: 0.8, d: 0.8, h: 0.8 }, { k: 'crate', x: 4.1, y: -1.4, w: 0.8, d: 0.8, h: 0.8 },
    { k: 'crate', x: -12.4, y: 2, w: 0.9, d: 0.9, h: 0.9 }, { k: 'crate', x: -12.3, y: 3.1, w: 0.8, d: 0.8, h: 0.8 },
    { k: 'crate', x: 9, y: 12.5, w: 0.9, d: 0.9, h: 0.9 }, { k: 'crate', x: -4.6, y: 19.3, w: 0.9, d: 0.9, h: 0.9 },
    { k: 'barrel', x: 1.3, y: -10.2, w: 0.65, d: 0.65, h: 0.95 }, { k: 'barrel', x: -3.95, y: 2.6, w: 0.65, d: 0.65, h: 0.95 },
    { k: 'barrel', x: 12.5, y: 8, w: 0.65, d: 0.65, h: 0.95 }, { k: 'barrel', x: 12.5, y: 8.8, w: 0.65, d: 0.65, h: 0.95 },
    { k: 'barrel', x: -12.6, y: -11, w: 0.65, d: 0.65, h: 0.95 }, { k: 'barrel', x: 2.2, y: 15.6, w: 0.65, d: 0.65, h: 0.95 },
    { k: 'jar', x: -1.35, y: 9.6, w: 0.5, d: 0.5, h: 0.75 }, { k: 'jar', x: 1.2, y: 7.4, w: 0.5, d: 0.5, h: 0.75 },
    { k: 'jar', x: -3.98, y: -3.4, w: 0.5, d: 0.5, h: 0.75 }, { k: 'jar', x: 4.2, y: 1.6, w: 0.5, d: 0.5, h: 0.75 },
    { k: 'jar', x: -5.4, y: -19.6, w: 0.5, d: 0.5, h: 0.75 }, { k: 'jar', x: 6, y: -19.6, w: 0.5, d: 0.5, h: 0.75 },
  ],
  // Lanternes murales : position devant le mur (m) et normale du mur.
  lamps: [
    [-1.4, -15, 1, 0], [1.4, -11.4, -1, 0], [-4.1, -2, 1, 0], [4.3, -4.4, -1, 0], [-4.1, 4.2, 1, 0], [3, 5.5, 0, -1],
    [-1.5, 10.6, 1, 0], [6.4, 13.9, 0, -1], [-6, 16.8, 0, 1], [6.5, 16.8, 0, 1], [-9.8, 12, -1, 0], [-9.8, 0.5, -1, 0],
    [-9.8, -12, -1, 0], [9.8, -12.6, 1, 0], [9.8, -1, 1, 0], [9.8, 8.4, 1, 0], [-5.5, -16.8, 0, -1], [5.5, -16.8, 0, -1],
    [-6.6, -7.7, 0, 1], [7, -8.7, 0, 1],
  ],
  spot: { x: 0, y: -18.2 },
};

export const MAPS = {
  medina: { id: 'medina', name: 'Ruelle de médina', load: () => import('./medina.js') },
};

export function medinaArena() {
  const M = MEDINA, F = M.fountain;
  return buildArena({
    kind: 'indoor', cell: 0.25, quality: 100, source: 'medina', spot: M.spot,
    poly: rectPoly(M.w, M.d),
    obstacles: [
      ...M.blocks.map(([x0, y0, x1, y1]) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, d: y1 - y0, h: M.wallH, r: 0 })),
      { x: F.x, y: F.y, w: F.r * 2, d: F.r * 2, h: F.h, r: 0 },
      ...M.props.map(({ x, y, w, d, h }) => ({ x, y, w, d, h, r: 0 })),
    ],
  });
}
export const mapArena = (id) => (id === 'medina' ? medinaArena() : null);
export const builtinMap = (arena) => (arena && Object.hasOwn(MAPS, arena.source) ? MAPS[arena.source] : null);
