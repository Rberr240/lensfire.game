// Cartes intégrées : jouables sans scan, sans GPS et sans caméra (décor 3D plein écran).
// Module pur (plan, obstacles) ; le décor est construit par js/<id>.js, chargé à la demande.
import { buildArena, rectPoly } from './arena.js';

// La médina, 56 × 72 m, en quartiers reconnaissables : ruelle d'entrée au sud, place à la fontaine
// au centre, souk couvert au nord, tanneurs à l'est, ruelles bleues à l'ouest, grande porte au nord.
// Bâtiments [x0, y0, x1, y1, teinte, hauteur] (m, y vers le nord). Les rues forment des boucles.
const SIZE = {
  stall: [2.2, 1, 0.9], stallv: [1, 2.2, 0.9], crate: [0.85, 0.85, 0.85], barrel: [0.65, 0.65, 0.95], jar: [0.5, 0.5, 0.75],
  sack: [0.6, 0.6, 0.6], pot: [0.6, 0.6, 1.1], vat: [1.7, 1.7, 0.6], cart: [2.1, 1.1, 0.9], cartv: [1.1, 2.1, 0.9],
  moto: [1.7, 0.55, 1], motov: [0.55, 1.7, 1], rubble: [1.6, 1.2, 0.5], barricade: [2.1, 0.5, 1.1], palm: [0.5, 0.5, 4.5],
};
const props = [
  // Ruelle d'entrée : fuite précipitée.
  ['crate', -1.2, -24.3], ['barrel', 1.3, -20.6], ['cartv', -1.12, -22.4], ['jar', 1.35, -16.5], ['motov', -1.3, -18.4], ['sack', 1.3, -11.6], ['sack', 1.3, -12.3],
  // Place à la fontaine : marché abandonné.
  ['stall', -5.6, 5.4], ['stall', 5.4, 5.3], ['stallv', -7.4, -3.4], ['stallv', 7.4, -3.6], ['stall', 4.2, -5.9], ['cart', -3.6, -5.6], ['palm', -4.6, 2.6], ['palm', 4.8, -2.4], ['crate', 7.6, 5.9], ['crate', 6.7, 1.7], ['pot', -8, 5.9],
  // Souk couvert.
  ['stallv', -1.5, 11.4], ['stallv', 1.5, 14.6], ['sack', -1.7, 14.2], ['sack', -1.7, 14.9], ['jar', 1.7, 11], ['crate', -1.6, 18.4], ['stallv', 1.5, 21.8], ['barrel', -1.7, 23.6], ['jar', 1.75, 9.2],
  // Grande porte : barricade.
  ['barricade', -3.4, 34.2], ['barricade', 3.2, 34], ['rubble', 0.2, 34.8], ['cart', -6.6, 26.6], ['crate', 6, 25.5], ['crate', 6.9, 25.6], ['barrel', 9.4, 27.6],
  // Tanneurs : cuves.
  ['vat', 13.6, -22.6], ['vat', 15.7, -22.6], ['vat', 17.8, -22.6], ['vat', 13.6, -20.4], ['vat', 15.7, -20.4], ['vat', 17.8, -20.4], ['vat', 14.6, -16.2], ['vat', 16.7, -16.2], ['vat', 18.8, -16.2], ['barrel', 11.1, -14], ['barrel', 11.1, -13.2], ['cartv', 21.6, -12.2], ['sack', 20.8, -25.4], ['jar', 11, -25.6],
  // Ruelles bleues.
  ['pot', -14.1, -31], ['pot', -11.95, -27], ['jar', -14.1, -13], ['pot', -11.95, -19.6], ['motov', -16.6, -3.4], ['pot', -14.2, -0.6], ['jar', -14.2, -5.6], ['crate', -20, 1.75], ['pot', -23, 3.9], ['jar', -16, 3.9], ['barrel', -9.3, 9], ['crate', -11.5, 6], ['pot', -9.25, 15.4],
  ['stall', -18, 13.9], ['rubble', -21.5, 12.4], ['jar', -15, 14.2], ['cart', -20, 24], ['pot', -11.4, 27.4], ['barrel', -13.5, 30.6], ['crate', -4.5, 18],
  // Quartier est.
  ['motov', 15.5, -4], ['crate', 17.7, 1], ['sack', 15.4, 4.6], ['pot', 17.75, 8], ['cart', 21.5, 4.6], ['jar', 15.4, 13], ['crate', 9.5, 17], ['stall', 7.6, 19.1], ['pot', 13.5, 20.5], ['barrel', 15.8, 24], ['rubble', 21, 27.2], ['crate', 13.4, 31.5], ['sack', 12.6, -29], ['pot', 13.2, -31.6],
  // Chemin des remparts.
  ['crate', -27.3, -28], ['barrel', -25.5, -16], ['rubble', -27, -4], ['stallv', -27.3, 8], ['cartv', -25.8, 20], ['jar', -25.4, 30], ['barricade', -18, 35.2], ['moto', 18, 33.6], ['stallv', 27.3, 22], ['crate', 27.3, 10], ['rubble', 26.9, -2], ['barrel', 25.4, -10], ['sack', 27.4, -20], ['cartv', 27.2, -30], ['crate', 9, -35.3], ['jar', -8, -35.4], ['pot', -20, -33.4], ['stall', 19, -35.3],
].map(([k, x, y]) => { const [w, d, h] = SIZE[k]; return { k: k.replace(/v$/, ''), x, y, w, d, h }; });
const W = 56, D = 72;
const blocks = [
  [-25, -33, -14.5, -23.5, 'blue', 5.2], [-11.5, -33, -1.7, -25, 'ochre', 5.8], [-25, -20.3, -14.5, -10.5, 'blue', 6.4], [-11.5, -21.8, -1.7, -10.2, 'white', 6.8],
  [1.7, -33, 10.5, -22.5, 'white', 6.2], [1.7, -19.2, 10.5, -10.2, 'ochre', 5.4], [13.7, -33, 25, -26, 'ochre', 6.6], [22.5, -22.8, 25, -13.5, 'ochre', 4.8],
  [-25, -7.2, -17, 1.2, 'blue', 5], [-13.8, -7.2, -8.6, 1.2, 'white', 7], [-25, 4.4, -12, 11.5, 'blue', 6], [-8.8, 7.5, -2.1, 17, 'ochre', 5.6],
  [8.6, -7, 15, -0.5, 'white', 5.4], [18.2, -7.6, 25, 3, 'ochre', 6.2], [8.6, 2.7, 15, 7.5, 'ochre', 6.8], [2.1, 7.5, 15, 16.5, 'white', 6], [18.2, 6.2, 25, 15, 'white', 5.2],
  [-25, 14.7, -12, 22.5, 'white', 5.6], [-8.8, 20.2, -2.1, 25, 'white', 7.2], [-25, 25.7, -14, 33, 'ochre', 6.4], [-10.8, 28.2, -2.1, 33, 'blue', 5.2],
  [2.1, 19.7, 13, 25, 'ochre', 6.4], [16.2, 18.2, 25, 25.5, 'blue', 6], [2.1, 28.2, 12, 33, 'white', 5.6], [15.2, 28.7, 25, 33, 'ochre', 5],
];
// Lanternes murales [x, y, nx, ny] : au milieu des façades, jamais trop proches l'une de l'autre.
function placeLamps() {
  const out = [], X = W / 2, Y = D / 2;
  const free = (x, y) => Math.abs(x) < X && Math.abs(y) < Y && !blocks.some(([a, b, c, d]) => x > a - 0.2 && x < c + 0.2 && y > b - 0.2 && y < d + 0.2);
  const put = (x, y, nx, ny) => { if (free(x, y) && !out.some(([a, b]) => Math.hypot(a - x, b - y) < 6.2)) out.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100, nx, ny]); };
  for (const [x0, y0, x1, y1] of [...blocks].sort((a, b) => Math.hypot(a[0] + a[2], a[1] + a[3]) - Math.hypot(b[0] + b[2], b[1] + b[3]))) {
    for (const f of [0.28, 0.74]) {
      put(x1 + 0.3, y0 + (y1 - y0) * f, 1, 0); put(x0 - 0.3, y0 + (y1 - y0) * (1 - f), -1, 0);
      put(x0 + (x1 - x0) * f, y0 - 0.3, 0, -1); put(x0 + (x1 - x0) * (1 - f), y1 + 0.3, 0, 1);
    }
  }
  return out;
}
export const MEDINA = {
  w: W, d: D, wallH: 5.6, blocks, props, lamps: placeLamps(),
  fountain: { x: 0, y: 0, r: 1.5, h: 0.75 },
  // Passages couverts [x, y, largeur de la rue, profondeur, 1 si la rue va d'est en ouest].
  arches: [
    [0, -27.5, 3.4, 1.6], [0, -13.6, 3.4, 1.4], [0, 8.2, 4.2, 1.2], [0, 24.2, 4.2, 1.4], [-13, -29.5, 3, 1.8], [-13, -16, 3, 1.4], [12.1, -30, 3.2, 1.6],
    [16.6, 11, 3.2, 1.5], [-10.4, 10.2, 3.2, 1.4], [14.6, 22.4, 3.2, 1.6], [-15.4, -5.4, 3.2, 1.4], [-20, -8.85, 3.3, 1.6, 1], [21, 16.6, 3.2, 1.5, 1], [-5.4, 18.6, 3.2, 1.4, 1], [-6.4, -23.4, 3.2, 1.5, 1],
  ],
  souk: { x0: -2.1, x1: 2.1, y0: 9, y1: 23.4 },
  spot: { x: 0, y: -31 },
};

export const MAPS = {
  medina: { id: 'medina', name: 'La médina', load: () => import('./medina.js') },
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
