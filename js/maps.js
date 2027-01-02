// Cartes intégrées : jouables sans scan, sans GPS et sans caméra (décor 3D plein écran).
// Module pur (plan, obstacles) ; le décor est construit par js/<id>.js, chargé à la demande.
import { buildArena, rectPoly } from './arena.js';

// La médina, 56 × 72 m, en quartiers reconnaissables : ruelle d'entrée au sud, place à la fontaine
// au centre, souk couvert au nord, tanneurs à l'est, ruelles bleues à l'ouest, grande porte au nord.
// Bâtiments [x0, y0, x1, y1, teinte, hauteur] (m, y vers le nord). Les rues forment des boucles.
const SIZE = {
  stall: [2.2, 1, 0.9], stallv: [1, 2.2, 0.9], crate: [0.85, 0.85, 0.85], barrel: [0.65, 0.65, 0.95], jar: [0.5, 0.5, 0.75],
  sack: [0.6, 0.6, 0.6], pot: [0.6, 0.6, 1.1], vat: [1.7, 1.7, 0.6], cart: [2.1, 1.1, 0.9], cartv: [1.1, 2.1, 0.9],
  moto: [1.7, 0.55, 1], motov: [0.55, 1.7, 1],
  well: [2.3, 2.3, 0.95], tent: [4.4, 3.4, 2.2], date: [0.5, 0.5, 4.6], low: [4, 0.45, 0.95], lowv: [0.45, 4, 0.95], basin: [7, 3, 0.5], basket: [0.7, 0.7, 0.6], jeep: [1.9, 4.2, 1.85], rugs: [1.6, 0.7, 0.65], fire: [1.2, 1.2, 0.4],
  mast: [0.4, 0.4, 5], pallet: [1.2, 1.2, 1.15], drum: [0.6, 0.6, 0.9], reel: [1.1, 1.7, 1.7], jersey: [2, 0.55, 0.9], jerseyv: [0.55, 2, 0.9], fork: [1.3, 2.7, 2.1], tires: [1.1, 1.1, 0.8], bollard: [0.55, 0.55, 0.6], truck: [2.5, 8.6, 3], van: [2, 4.7, 2.1], vanv: [4.7, 2, 2.1], rubble: [1.6, 1.2, 0.5], barricade: [2.1, 0.5, 1.1], palm: [0.5, 0.5, 4.5],
  cedar: [0.75, 0.75, 6], rock: [2.4, 1.8, 1.7], car: [1.9, 4.3, 1.5], carv: [4.3, 1.9, 1.5], bus: [2.6, 9, 3], logs: [2.4, 1, 1.05], logsv: [1, 2.4, 1.05], snowman: [0.9, 0.9, 1.7], pylon: [0.7, 0.7, 8], bench: [1.7, 0.6, 0.85], skis: [1.9, 0.5, 1.75], fence: [3, 0.2, 1.05], fencev: [0.2, 3, 1.05],
};
const place = (list) => list.map(([k, x, y]) => { const [w, d, h] = SIZE[k]; return { k: k.replace(/v$/, ''), x, y, w, d, h }; });
const props = place([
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
]);
const W = 56, D = 72;
const blocks = [
  [-25, -33, -14.5, -23.5, 'blue', 5.2], [-11.5, -33, -1.7, -25, 'ochre', 5.8], [-25, -20.3, -14.5, -10.5, 'blue', 6.4], [-11.5, -21.8, -1.7, -10.2, 'white', 6.8],
  [1.7, -33, 10.5, -22.5, 'white', 6.2], [1.7, -19.2, 10.5, -10.2, 'ochre', 5.4], [13.7, -33, 25, -26, 'ochre', 6.6], [22.5, -22.8, 25, -13.5, 'ochre', 4.8],
  [-25, -7.2, -17, 1.2, 'blue', 5], [-13.8, -7.2, -8.6, 1.2, 'white', 7], [-25, 4.4, -12, 11.5, 'blue', 6], [-8.8, 7.5, -2.1, 17, 'ochre', 5.6],
  [8.6, -7, 15, -0.5, 'white', 5.4], [18.2, -7.6, 25, 3, 'ochre', 6.2], [8.6, 2.7, 15, 7.5, 'ochre', 6.8], [2.1, 7.5, 15, 16.5, 'white', 6], [18.2, 6.2, 25, 15, 'white', 5.2],
  [-25, 14.7, -12, 22.5, 'white', 5.6], [-8.8, 20.2, -2.1, 25, 'white', 7.2], [-25, 25.7, -14, 33, 'ochre', 6.4], [-10.8, 28.2, -2.1, 33, 'blue', 5.2],
  [2.1, 19.7, 13, 25, 'ochre', 6.4], [16.2, 18.2, 25, 25.5, 'blue', 6], [2.1, 28.2, 12, 33, 'white', 5.6], [15.2, 28.7, 25, 33, 'ochre', 5],
];
// Lampes murales [x, y, nx, ny] : au milieu des façades, jamais trop proches l'une de l'autre.
function placeLamps(W, D, blocks, gap = 6.2) {
  const out = [], X = W / 2, Y = D / 2;
  const free = (x, y) => Math.abs(x) < X && Math.abs(y) < Y && !blocks.some(([a, b, c, d]) => x > a - 0.2 && x < c + 0.2 && y > b - 0.2 && y < d + 0.2);
  const put = (x, y, nx, ny) => { if (free(x, y) && !out.some(([a, b]) => Math.hypot(a - x, b - y) < gap)) out.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100, nx, ny]); };
  for (const [x0, y0, x1, y1] of [...blocks].sort((a, b) => Math.hypot(a[0] + a[2], a[1] + a[3]) - Math.hypot(b[0] + b[2], b[1] + b[3]))) {
    for (const f of [0.28, 0.74]) {
      put(x1 + 0.3, y0 + (y1 - y0) * f, 1, 0); put(x0 - 0.3, y0 + (y1 - y0) * (1 - f), -1, 0);
      put(x0 + (x1 - x0) * f, y0 - 0.3, 0, -1); put(x0 + (x1 - x0) * (1 - f), y1 + 0.3, 0, 1);
    }
  }
  return out;
}
export const MEDINA = {
  w: W, d: D, wallH: 5.6, blocks, props, lamps: placeLamps(W, D, blocks),
  fountain: { x: 0, y: 0, r: 1.5, h: 0.75 },
  // Passages couverts [x, y, largeur de la rue, profondeur, 1 si la rue va d'est en ouest].
  arches: [
    [0, -27.5, 3.4, 1.6], [0, -13.6, 3.4, 1.4], [0, 8.2, 4.2, 1.2], [0, 24.2, 4.2, 1.4], [-13, -29.5, 3, 1.8], [-13, -16, 3, 1.4], [12.1, -30, 3.2, 1.6],
    [16.6, 11, 3.2, 1.5], [-10.4, 10.2, 3.2, 1.4], [14.6, 22.4, 3.2, 1.6], [-15.4, -5.4, 3.2, 1.4], [-20, -8.85, 3.3, 1.6, 1], [21, 16.6, 3.2, 1.5, 1], [-5.4, 18.6, 3.2, 1.4, 1], [-6.4, -23.4, 3.2, 1.5, 1],
  ],
  souk: { x0: -2.1, x1: 2.1, y0: 9, y1: 23.4 },
  spot: { x: 0, y: -31 },
};

// Le port de Tanger, 64 × 64 m : entrée et douane au sud, hangar au sud-est, allées de conteneurs
// au centre, quai au nord avec le portique et le cargo. y = 32 est le bord du quai (la mer après).
// Blocs [x0, y0, x1, y1, genre, étages] : c conteneurs, o bureaux, h mur de hangar, g pied de portique, t cuve.
const H = 0.6; // épaisseur des murs du hangar
const portBlocks = [
  [-28, -28, -15, -20.5, 'o', 5.4], [-10.8, -27.6, -5.9, -15.4, 'c', 2],
  // Hangar ouvert : on y entre par quatre portes.
  [8, -28, 12, -28 + H, 'h', 7], [17, -28, 28, -28 + H, 'h', 7], [8, -12 - H, 20, -12, 'h', 7], [24.5, -12 - H, 28, -12, 'h', 7],
  [8, -28 + H, 8 + H, -22, 'h', 7], [8, -17.5, 8 + H, -12 - H, 'h', 7], [28 - H, -28 + H, 28, -19, 'h', 7], [28 - H, -15, 28, -12 - H, 'h', 7],
  // Parc à conteneurs.
  [-28.2, -16, -16, -11.1, 'c', 2], [-12.4, -11.6, -0.2, -6.7, 'c', 3], [-28.2, -7.4, -16, -2.5, 'c', 3], [-12.4, -3, -6.3, 1.9, 'c', 2], [-2.9, -3.2, -0.4, 2.9, 'c', 2],
  [3.4, -8, 15.6, -3.1, 'c', 2], [19.2, -8, 25.3, -3.1, 'c', 3], [-28.2, 1.2, -16, 6.1, 'c', 2], [-12.4, 5.6, -0.2, 10.5, 'c', 3], [3.6, 0.8, 8.5, 13, 'c', 3],
  [12.2, 0.8, 24.4, 5.7, 'c', 2], [12.2, 9.2, 18.3, 14.1, 'c', 2], [22, 9.4, 24.5, 15.5, 'c', 3], [-28.2, 9.8, -22.1, 14.7, 'c', 3], [-18.4, 9.8, -15.9, 15.9, 'c', 2],
  // Quai.
  [-15, 18.4, -13.8, 19.6, 'g', 20], [-3.2, 18.4, -2, 19.6, 'g', 20], [-15, 28.4, -13.8, 29.6, 'g', 20], [-3.2, 28.4, -2, 29.6, 'g', 20],
  [-28.6, 19.4, -23.6, 24.4, 't', 6.4], [16, 18.6, 28.2, 21.1, 'c', 2], [22.1, 25, 28.2, 27.5, 'c', 2],
];
const portProps = place([
  // Entrée : barrage de la douane.
  ['jersey', -2.4, -24.4], ['jersey', 1.9, -23.2], ['van', 4.6, -25.6], ['tires', -4.6, -22.4], ['drum', 4.4, -20.8], ['drum', 5.1, -20.5], ['jerseyv', -13.2, -23.6], ['pallet', -13.2, -18.2], ['vanv', -22, -19.45],
  // Hangar : palettes et bobines.
  ['pallet', 9.95, -26.75], ['pallet', 11.2, -26.75], ['pallet', 11, -15], ['pallet', 24.6, -26.75], ['pallet', 24.6, -25.5], ['pallet', 23.3, -26.75], ['reel', 19, -20.6], ['reel', 20.4, -20.6], ['fork', 14.6, -18.8], ['pallet', 18.5, -13.25], ['drum', 26.4, -14.2], ['drum', 26.4, -13.5], ['pallet', 26.75, -21.4], ['crate', 13.6, -13.05],
  // Cour des camions et allées.
  ['truck', 5.2, -14.6], ['jersey', 2.3, -12.6], ['drum', 0.9, -5.2], ['drum', 0.9, -4.5], ['pallet', -13.05, -9.4], ['tires', -13, 0.4], ['crate', -12.85, 7.6], ['pallet', 16.25, -5.2], ['drum', 9.6, -1.2], ['pallet', 2.95, 6.6], ['jerseyv', 10.4, 6.4], ['crate', 20.2, 6.15], ['tires', 18.9, 12.6], ['drum', -21, 12.2], ['drum', -21.7, 11.7], ['pallet', -5.65, 0.4], ['fork', -31.3, -13.4], ['crate', -31.5, 3.2], ['pallet', -31.35, 10.4], ['reel', 31.4, -9], ['pallet', 31.35, 2.4], ['drum', 27.2, 7.4], ['tires', 31.4, 13.6],
  // Quai : manutention abandonnée.
  ['bollard', -27, 30.8], ['bollard', -19, 30.8], ['bollard', -8.4, 30.8], ['bollard', 4, 30.8], ['bollard', 12, 30.8], ['bollard', 20, 30.8], ['bollard', 29, 30.8],
  ['fork', 3.4, 24.6], ['pallet', 6, 22.6], ['pallet', 7.4, 22.6], ['pallet', -5.4, 25.6], ['mast', 9, 25], ['mast', -20.4, 28.4], ['mast', 0.4, 14.6], ['mast', 19.4, 24], ['reel', -19.4, 25.6], ['jersey', 12.6, 26.4], ['drum', 12.4, 18], ['truck', -9, 14.7 + 6.2], ['tires', 1, 17.6], ['crate', 9.8, 28.2], ['rubble', -20.4, 18.6], ['drum', -29.8, 27.4],
]);
export const PORT = {
  w: 64, d: 64, wallH: 5.2, blocks: portBlocks, props: portProps, lamps: [
    ...placeLamps(64, 64, portBlocks.filter((b) => b[4] !== 'g'), 9.4),
    [-13.5, 19, 1, 0], [-3.5, 29, -1, 0], [-13.5, 29, 1, 0], [-3.5, 19, -1, 0], [-3.6, -31.7, 0, 1], [3.6, -31.7, 0, 1], [14, -20, 0, 0], [22, -20, 0, 0],
    ...portProps.filter((p) => p.k === 'mast').map((p) => [p.x, p.y + 0.5, 0, 0]),
  ],
  hall: { x0: 8, y0: -28, x1: 28, y1: -12 }, crane: { x0: -15, x1: -2, y0: 18.4, y1: 29.6 },
  spot: { x: 0, y: -29.5 },
};

// La kasbah du désert, 60 × 60 m, au coucher du soleil : porte et village au sud, cour des caravanes
// au sud-est, place du puits au centre, grande kasbah à l'est, palmeraie au nord.
// Genres : k maison de pisé, t tour, m mur de cour, q koubba (coupole blanche).
const ksarBlocks = [
  [-7, -30, -3.2, -26.2, 't', 8.6], [3.2, -30, 7, -26.2, 't', 8.6],
  [-26, -25.6, -17, -18.6, 'k', 5.4], [-13, -23.4, -7.6, -13.4, 'k', 6.2], [-26, -14.6, -17, -7, 'k', 6.6], [-26.4, -3.2, -15, 3.6, 'k', 5.2],
  // Cour des caravanes : cinq passages.
  [10, -26, 27, -25.3, 'm', 4.4], [10, -25.3, 10.7, -20.4, 'm', 4.4], [10, -16.4, 10.7, -9, 'm', 4.4], [10.7, -9.7, 16, -9, 'm', 4.4], [20, -9.7, 27, -9, 'm', 4.4], [26.3, -25.3, 27, -17.4, 'm', 4.4], [26.3, -13.8, 27, -9.7, 'm', 4.4],
  // Grande kasbah et ses quatre tours.
  [12.4, -2.2, 25.6, 6.2, 'k', 8.4], [11, -3.6, 14.2, -0.4, 't', 12.4], [23.8, -3.6, 27, -0.4, 't', 11.6], [11, 4.4, 14.2, 7.6, 't', 11.6], [23.8, 4.4, 27, 7.6, 't', 12.4],
  [-27, 8, -18.4, 13.4, 'k', 5.6], [-12.4, 7, -5, 11.6, 'k', 4.8], [0.4, 12, 5.4, 17, 'q', 3.8],
  [13.6, 11.8, 20.6, 18.6, 'k', 6.4], [24.2, 11.6, 27, 19, 'k', 4.8], [13, 23, 25.4, 27, 'k', 5.4], [-27, 22.4, -20.4, 27, 'k', 5],
  // Maison en ruine.
  [1.6, 22, 2.3, 27.4, 'm', 2.9], [2.3, 26.7, 8.6, 27.4, 'm', 3.6], [7.9, 21.4, 8.6, 24.2, 'm', 2.6],
];
const ksarProps = place([
  // Porte sud, village.
  ['barricade', 0, -24.6], ['jeep', -3.6, -22.4], ['crate', 4.6, -23.6], ['barrel', 5.4, -23.2], ['sack', 2.2, -20.6], ['jar', -16.7, -24.6], ['jar', -16.7, -24], ['basket', -15.6, -16.4], ['rugs', -16.15, -12.2], ['cartv', -5.2, -11.6], ['jar', -26.9, -18.9], ['pot', -29.6, -4.8], ['basket', -14.6, -2.6], ['rubble', -29.1, -22.4],
  // Cour des caravanes.
  ['tent', 14.4, -23.5], ['tent', 22.6, -20.2], ['fire', 18.4, -18.2], ['sack', 13, -13], ['sack', 13.9, -12.6], ['basket', 25.9, -10.1], ['jar', 24, -14.8], ['crate', 16.2, -14.4], ['rugs', 21.4, -13.6], ['barrel', 12, -18.6], ['date', 26, -25], ['cart', 18.8, -23.6],
  // Place du puits.
  ['well', 0, -3], ['stall', -7.6, -7.8], ['stall', -8.6, -1.2], ['stallv', 7.6, -7], ['rugs', -5.6, -1], ['basket', -6.4, -6.6], ['jar', -9, -7.6], ['sack', 6.8, -5.2], ['date', 5.2, 2.2], ['date', -4.4, 3.6], ['crate', 8.4, 0.8], ['pot', 10.65, 6.2], ['fire', 3.6, 6.4],
  // Palmeraie : murets, bassin, dattiers.
  ['basin', -10, 18.2], ['low', -15.2, 14.6], ['low', -4.4, 14.6], ['lowv', -16.6, 22.6], ['low', -8.6, 24.4], ['lowv', -1.8, 21],
  ['date', -15.6, 17.4], ['date', -4.6, 17], ['date', -13.8, 21], ['date', -6.2, 21.4], ['date', -11.6, 26.4], ['date', -17.8, 26.6], ['date', -3.4, 26.4], ['date', -19.6, 18.4], ['date', -23.8, 17.6], ['date', 9.8, 10.2], ['date', 10.6, 20.4], ['date', -29.6, 5.8], ['date', 29.6, 9.8], ['date', 29.6, -6],
  ['jar', -7.8, 16.2], ['basket', -13.8, 15.2], ['rubble', 5.2, 23.6], ['rubble', 12.2, 26.2], ['sack', 11.6, 12.6], ['jar', 22.4, 14], ['crate', 22.4, 20.8], ['cart', 17.4, 22.4], ['pot', 7, 18.6], ['barrel', 29.6, 22.2],
]);
const ksarTops = ksarProps.filter((p) => p.k === 'date' || p.k === 'tent' || p.k === 'stall' || p.k === 'jeep');
export const KASBAH = {
  w: 60, d: 60, wallH: 4.4, wall: 5, blocks: ksarBlocks, props: ksarProps, lamps: placeLamps(60, 60, ksarBlocks.filter((b) => b[4] !== 'm'), 11),
  // Ce qui fait de l'ombre : remparts, bâtiments (à leur vraie hauteur), palmes et tentes.
  casters: [
    [-32, -31, -30, 31, 0, 5], [-31, -32, -2.6, -30, 0, 5], [2.6, -32, 31, -30, 0, 5], [-2.6, -32, 2.6, -30, 3.8, 5.6],
    ...ksarBlocks.map(([x0, y0, x1, y1, , h]) => [x0, y0, x1, y1, 0, h]),
    ...ksarTops.map(({ k, x, y, w, d, h }) => (k === 'date' ? [x - 1.5, y - 1.5, x + 1.5, y + 1.5, 4.9, 5.7] : [x - w / 2, y - d / 2, x + w / 2, y + d / 2, k === 'stall' ? h - 0.3 : 0, h])),
  ],
  spot: { x: 0, y: -27.4 },
};

// L'Atlas enneigé, 60 × 60 m, au petit matin : arrivée au sud, chalets à l'ouest, cédraie au sud-est,
// place du brasero au centre, hôtel à l'est, lac gelé et télésiège au nord.
// Genres : s chalet de pierre, h hôtel, g gare du télésiège. Hauteur = bas du toit.
const atlasBlocks = [
  [-25.5, -25.5, -16.5, -19, 's', 3.5], [-12.6, -24.4, -6, -17.6, 's', 3.3], [-26, -14.4, -17.8, -8, 's', 3.7], [-13.4, -13, -6.6, -7, 's', 3.4], [-26.4, -3.6, -18.8, 2.6, 's', 3.4],
  [9, 1.4, 25.4, 10.6, 'h', 6.6], [20.6, -9.6, 27, -3.6, 's', 3.5],
  [11.6, 17.4, 20, 23, 'g', 4.4], [-4, 21.6, 4.8, 27.2, 's', 3.8], [-27, 12.4, -21.4, 17.4, 's', 3], [23.8, 17.6, 27.4, 25.6, 's', 3.2],
];
const atlasProps = place([
  // Arrivée : la navette bloquée par la neige.
  ['bus', 4.4, -22.4], ['car', -2.6, -19.6], ['barricade', 0.6, -16.4], ['crate', 2, -25.6], ['barrel', -3.6, -25.2], ['fence', 9.6, -28], ['fence', -9.4, -27.4],
  // Chalets.
  ['logs', -14.6, -18.4], ['logsv', -16.9, -11], ['carv', -20.8, -16.7], ['snowman', -14.9, -5.4], ['barrel', -14.1, -10.2], ['crate', -5.9, -9], ['skis', -10, -6.5], ['logs', -22.6, 3.5], ['fencev', -16.4, -1], ['sack', -18.2, -0.6], ['cedar', -28.2, -17], ['cedar', -28, -6], ['cedar', -14.4, -27.2], ['cedar', -28, 6],
  // Cédraie.
  ['cedar', 10.6, -24.4], ['cedar', 14.4, -27], ['cedar', 18.2, -23.6], ['cedar', 23, -26.6], ['cedar', 27.4, -22.6], ['cedar', 13.4, -20], ['cedar', 21.6, -18.8], ['cedar', 26.6, -15.6], ['cedar', 10.2, -14.6], ['cedar', 16.8, -15.2], ['cedar', 12.4, -9.6], ['cedar', 17.4, -10.4], ['cedar', 23.6, -12.8], ['cedar', 28.3, -10.4],
  ['rock', 16.2, -19.4], ['rock', 24.6, -19.2], ['rock', 12.8, -12.8], ['rock', 8.8, -18.4], ['logs', 20.2, -14.4], ['logsv', 25.2, -24.4],
  // Place du brasero.
  ['fire', 0, -3], ['bench', 0, -5.4], ['bench', 0, -0.6], ['low', -5.4, 1.6], ['low', 5.2, -8.6], ['crate', 6.6, -1.8], ['crate', 7.4, -1.2], ['rock', -4.2, 6.6], ['cedar', 5.8, 5.6], ['cedar', -9.6, 0.4], ['snowman', 3.4, 1.8],
  // Hôtel.
  ['skis', 12, 0.6], ['car', 16.4, -3.2], ['bench', 20.4, 0.6], ['crate', 26.6, 1.8], ['barrel', 8.3, 9.4], ['logs', 14.2, 11.6], ['fence', 21.4, 13.4], ['cedar', 28, 12.8], ['cedar', 8.4, 13.6],
  // Lac gelé et télésiège.
  ['pylon', 7.4, 20.2], ['pylon', -7, 20.2], ['pylon', -21, 20.2], ['rock', -19.6, 9], ['rock', -6.4, 15.8], ['fence', -12.8, 5.4], ['cedar', -17, 23], ['cedar', -11.4, 25.4], ['cedar', -24.4, 24.8], ['cedar', -28, 21.6], ['cedar', 8.6, 27.4], ['cedar', 20.4, 27.6], ['cedar', -24, 7.2], ['logs', -18.4, 26.6], ['skis', 15.6, 16.9], ['bench', 9.8, 17.4], ['snowman', -3.4, 18.6], ['crate', 22.2, 19.4], ['barrel', 6, 24.6],
]);
export const ATLAS = {
  w: 60, d: 60, wallH: 4.4, wall: 1.9, blocks: atlasBlocks, props: atlasProps, lamps: placeLamps(60, 60, atlasBlocks, 10),
  lake: { x: -13.4, y: 12.4, r: 6.2 }, lift: { y: 20.2, h: 7.6, x0: -30, x1: 12 },
  // Ombres : chalets avec leur toit en deux étages, houppiers des cèdres, navette et voitures.
  casters: [
    ...atlasBlocks.flatMap(([x0, y0, x1, y1, , h]) => { const ew = x1 - x0 >= y1 - y0, s = Math.min(x1 - x0, y1 - y0), q = s / 4; return [[x0 - 0.4, y0 - 0.4, x1 + 0.4, y1 + 0.4, 0, h + 0.2], ew ? [x0, y0 + q, x1, y1 - q, h, h + s * 0.24] : [x0 + q, y0, x1 - q, y1, h, h + s * 0.24]]; }),
    ...atlasProps.flatMap(({ k, x, y, w, d, h }) => (k === 'cedar' ? [[x - 0.25, y - 0.25, x + 0.25, y + 0.25, 0, 2.6], [x - 1.5, y - 1.5, x + 1.5, y + 1.5, 2.6, 4.6], [x - 0.8, y - 0.8, x + 0.8, y + 0.8, 4.6, 7]] : ['bus', 'car', 'rock', 'logs'].includes(k) ? [[x - w / 2, y - d / 2, x + w / 2, y + d / 2, 0, h * 0.9]] : [])),
  ],
  spot: { x: 0, y: -27.4 },
};

export const MAPS = {
  medina: { id: 'medina', name: 'La médina', plan: MEDINA, load: () => import('./medina.js') },
  port: { id: 'port', name: 'Le port de Tanger', plan: PORT, load: () => import('./port.js') },
  kasbah: { id: 'kasbah', name: 'La kasbah du désert', plan: KASBAH, load: () => import('./kasbah.js') },
  atlas: { id: 'atlas', name: 'L\'Atlas enneigé', plan: ATLAS, load: () => import('./atlas.js') },
};

export function mapArena(id) {
  if (!Object.hasOwn(MAPS, id)) return null;
  const M = MAPS[id].plan, F = M.fountain;
  return buildArena({
    kind: 'indoor', cell: 0.25, quality: 100, source: id, spot: M.spot,
    poly: rectPoly(M.w, M.d),
    obstacles: [
      ...M.blocks.map(([x0, y0, x1, y1]) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, d: y1 - y0, h: M.wallH, r: 0 })),
      ...(F ? [{ x: F.x, y: F.y, w: F.r * 2, d: F.r * 2, h: F.h, r: 0 }] : []),
      ...M.props.map(({ x, y, w, d, h }) => ({ x, y, w, d, h, r: 0 })),
    ],
  });
}
export const medinaArena = () => mapArena('medina');
export const builtinMap = (arena) => (arena && Object.hasOwn(MAPS, arena.source) ? MAPS[arena.source] : null);
