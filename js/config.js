// Réglages du jeu. Tout ce qui touche à l'équilibrage se trouve ici.

export const VERSION = '2.6.0';

// Joueur à distance (il joue dans la carte de l'hôte avec un joystick) : vitesse de marche, m/s.
export const REMOTE_SPEED = 1.6;
// Cartes intégrées (js/maps.js) : on court plus vite, et on ramasse les objets de près.
export const BUILTIN = { ids: ['medina', 'port', 'kasbah', 'atlas'], speed: 2.8, pickup: 1.6, spawnMax: 17 };
export const isBuiltin = (arena) => !!arena && BUILTIN.ids.includes(arena.source);
export const moveSpeed = (arena) => (isBuiltin(arena) ? BUILTIN.speed : REMOTE_SPEED);

// Préfixe des identifiants PeerJS (évite les collisions avec d'autres applis).
export const PEER_PREFIX = 'lensfire-v1-';

// Serveurs ICE pour WebRTC. Ajoute un serveur TURN ici si des joueurs
// n'arrivent pas à se connecter en 4G/5G (voir README).
export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

// Deux modèles MediaPipe Pose : « full » est plus précis (meilleur de loin et de
// profil), « lite » est plus rapide. Le jeu démarre en « full » et bascule tout
// seul en « lite » si le téléphone ne suit pas.
export const MODELS = {
  full: new URL('../vendor/models/pose_landmarker_full.task', import.meta.url).href,
  lite: new URL('../vendor/models/pose_landmarker_lite.task', import.meta.url).href,
};
export const DETECTION = {
  slowMs: 95,        // au-delà de ce temps moyen par image, on passe au modèle lite
  slowFrames: 25,    // nombre d'images mesurées avant de décider
  minConfidence: 0.4,
  keepMs: 350,       // durée pendant laquelle un corps perdu reste affiché
  zoomFrom: 1.25,    // en visée, on analyse seulement le centre de l'image
};
export const WASM_URL = new URL('../vendor/tasks-vision/wasm', import.meta.url).href;

export const MAX_PLAYERS = 10;
export const MAX_BODIES = 5;

// spread : dispersion en fraction de la hauteur de l'image (divisée par 2 en visée).
export const WEAPONS = {
  pistol: { name: 'Pistolet', dmg: 14, mag: 12, reserve: Infinity, rate: 260, reload: 1200, auto: false, spread: 0.012, zoom: 1.3, scope: false, sound: 'pistol' },
  rifle: { name: 'Fusil', dmg: 10, mag: 30, reserve: 90, rate: 110, reload: 2000, auto: true, spread: 0.028, zoom: 1.6, scope: false, sound: 'rifle' },
  sniper: { name: 'Sniper', dmg: 60, mag: 5, reserve: 15, rate: 1300, reload: 2800, auto: false, spread: 0.06, zoom: 3.5, scope: true, sound: 'sniper' },
  // Mode zombies uniquement : 8 plombs, très fort de près, faible de loin.
  shotgun: { name: 'Fusil à pompe', dmg: 9, pellets: 8, falloff: [6, 22], mag: 6, reserve: 24, rate: 900, reload: 2600, auto: false, spread: 0.075, zoom: 1.3, scope: false, sound: 'shotgun', coopOnly: true },
};
// Ordre du bouton « changer d'arme » (PvP : les 3 armes d'origine).
export const WEAPON_ORDER = ['rifle', 'sniper', 'pistol'];
// Mode zombies : ordre et niveau requis pour débloquer chaque arme (XP gardée dans le téléphone).
export const COOP_WEAPON_ORDER = ['pistol', 'rifle', 'shotgun', 'sniper'];
export const WEAPON_UNLOCK = { pistol: 1, rifle: 2, shotgun: 3, sniper: 5 };

export const HIT_MULT = { head: 2, torso: 1, limb: 0.6 };

export const RULES = {
  shieldMax: 50,
  healAmount: 50,
  healTime: 4000,        // ms sans tirer pour se soigner
  healsStart: 2,
  healsMax: 3,
  killShield: 25,        // bouclier rendu par élimination
  killAmmo: { rifle: 30, sniper: 3, shotgun: 6 },
  supplyEvery: 90000,    // ravitaillement général
  supplyAmmo: { rifle: 30, sniper: 3, shotgun: 6 },
  zoneMin: 12,           // rayon final de la zone (m)
  zoneDps: 5,
  stormDps: 4,
  stormDelayWithZone: 60000,
  maxDmgPerHit: 130,
  // Radar : révèle les ennemis (position GPS) sur la minimap et dans la caméra.
  radarStart: 1,         // charges au départ
  radarMax: 2,
  radarTime: 8000,       // durée d'un scan (ms)
  radarRange: 80,        // rayon de la minimap (m) ; au-delà, flèche au bord
};

// Modes de jeu. Les modes à objectif se jouent en deux équipes, avec réapparition.
export const MODES = {
  br: { name: 'Battle royale', short: 'Battle royale', teams: false },
  ctf: { name: 'Capture du drapeau', short: 'Drapeau', teams: true },
  koth: { name: 'Roi de la colline', short: 'Colline', teams: true },
  // Coopération contre des zombies virtuels affichés en réalité augmentée.
  zombie: { name: 'Zombies · coopération', short: 'Zombies', teams: false, coop: true },
};

// =====================================================================
// ÉQUILIBRAGE DU MODE ZOMBIES : tout ce qui se règle après un test dehors
// est regroupé ici (ZOMBIE, DIFFICULTY, ITEMS, MISSIONS, BASE, GPS_FILTER).
// =====================================================================

// Difficulté choisie par l'hôte dans le salon (multiplicateurs).
//   hp : PV des zombies · speed : vitesse · dmg : dégâts · count : zombies par vague
export const DIFFICULTY = {
  easy: { name: 'Facile', hp: 0.7, speed: 0.75, dmg: 0.6, count: 0.75 },
  normal: { name: 'Normal', hp: 1, speed: 1, dmg: 1, count: 1 },
  hard: { name: 'Difficile', hp: 1.4, speed: 1.25, dmg: 1.4, count: 1.4 },
};

// Positions GPS trop imprécises ignorées (m). Dehors, la précision habituelle
// est de 3 à 15 m ; à l'intérieur, souvent plus de 50 m.
export const GPS_FILTER = { maxAccuracy: 45, deadZone: 2.5 };

// Mode zombies. Les positions sont en mètres autour du point de départ de
// l'hôte (GPS). Sans GPS, tous les joueurs sont considérés au même point.
export const ZOMBIE = {
  tickMs: 250,           // pas de simulation des zombies sur l'hôte
  pushEvery: 2,          // l'état est envoyé tous les 2 pas (0,5 s)
  maxAlive: 12,
  firstWave: 4,          // zombies de la vague 1, +2 par vague
  perWave: 2,
  spawnGap: 1800,        // ms entre deux apparitions
  wavePause: 9000,       // ms entre deux vagues
  spawnMin: 14,          // m : distance d'apparition autour d'un joueur
  spawnMax: 30,
  attackRange: 2.5,      // m : distance d'attaque
  attackEvery: 1400,     // ms entre deux coups
  windup: 800,           // ms entre l'arrivée au contact et le premier coup
  respawn: 15000,        // ms avant de revenir en jeu
  corpseMs: 2200,        // durée de l'animation de mort
  kinds: {
    walker: { name: 'Zombie', hp: 40, speed: 0.75, dmg: 9, xp: 10, scale: 1, tint: null },
    runner: { name: 'Coureur', hp: 28, speed: 1.35, dmg: 6, xp: 15, scale: 0.92, tint: [1.25, 0.55, 0.5] },
    brute: { name: 'Brute', hp: 140, speed: 0.5, dmg: 18, xp: 35, scale: 1.45, tint: [0.65, 0.75, 1.2] },
    boss: { name: 'Colosse', hp: 420, speed: 0.62, dmg: 24, xp: 150, scale: 1.75, tint: [0.7, 0.3, 0.28] },
    // Vole, tient ses distances et tire au laser après l'avoir annoncé. Le toucher, ou se cacher, annule son tir.
    drone: { name: 'Drone', hp: 22, speed: 1.9, dmg: 7, xp: 20, scale: 1, fly: true, range: 11, keep: 6, every: 3200, charge: 1100 },
  },
  droneWave: 3, droneShare: 0.16, droneMax: 3, // à partir de cette vague : part des apparitions, et nombre en vol
  bossEvery: 5,          // un Colosse toutes les 5 vagues (en plus des autres)
  hpPerWave: 6,          // PV ajoutés à chaque vague
  headXp: 5,             // bonus d'XP pour un tir à la tête mortel
};

// Joueur seul contre les zombies (solo, ou dernier joueur de la partie) : départ plus doux.
// front : demi-angle d'apparition devant le joueur, vague par vague (degrés) ;
// ensuite les zombies viennent de partout.
export const SOLO = {
  firstWave: 2,          // zombies de la vague 1, +1 par vague
  perWave: 1,
  spawnMin: 18,          // m
  spawnMax: 26,
  front: [12, 45, 100],
  dmg: 0.5,              // multiplicateur des dégâts reçus
};

// Parties à deux ou trois (menu « Jouer ») : nombre de zombies et dégâts reçus selon la taille de l'équipe.
export const SQUADS = {
  1: { name: 'Solo' },
  2: { name: 'Duo', firstWave: 3, perWave: 1.5, dmg: 0.65 },
  3: { name: 'Trio', firstWave: 4, perWave: 2, dmg: 0.8 },
};

// Objets au sol.
export const ITEMS = {
  pickupRadius: 5,       // m : ramassage automatique en marchant dessus
  aimPickup: 12,         // m : ramassage en visant l'objet + bouton « Ramasser »
  dropChance: 0.35,      // probabilité qu'un zombie lâche un objet
  groundEvery: 25000,    // ms entre deux objets posés au sol autour des joueurs
  groundMin: 8, groundMax: 22,
  life: 75000,           // ms avant disparition
  max: 8,
  kinds: {
    ammo: { name: 'Munitions', color: [255, 194, 71], ammo: { rifle: 30, sniper: 3, shotgun: 6 } },
    medkit: { name: 'Trousse de soin', color: [61, 220, 132], hp: 35 },
    shield: { name: 'Bouclier', color: [74, 168, 255], shield: 25 },
    xp: { name: 'Cristal d\'XP', color: [200, 110, 255], xp: 25 },
  },
};

// Missions du mode zombies, enchaînées. n est compté depuis le début de la mission.
export const MISSIONS = [
  { kind: 'kill', n: 10, text: 'Tue 10 zombies', xp: 100 },
  { kind: 'pick', n: 3, text: 'Ramasse 3 objets', xp: 60 },
  { kind: 'head', n: 5, text: 'Tue 5 zombies d\'un tir à la tête', xp: 80 },
  { kind: 'kill', n: 25, text: 'Tue 25 zombies', xp: 200 },
];

// Expérience : niveau L atteint à 50 × L × (L − 1) XP (100, 300, 600, 1000…).
export const xpForLevel = (L) => 50 * L * (L - 1);
export function levelOf(xp) {
  let L = 1;
  while (xpForLevel(L + 1) <= xp) L++;
  return L;
}

// Base : point GPS posé par le joueur et gardé dans le téléphone.
export const BASE = {
  radius: 12,            // m : on est « à la base » en dessous de cette distance
  healPerSec: 3,         // PV rendus par seconde à la base (mode zombies)
  ammoEvery: 30000,      // ms entre deux recharges de munitions à la base
  ammo: { rifle: 30, sniper: 3, shotgun: 6 },
};

export const TEAMS = [
  { name: 'Rouge', fem: 'Rouge', color: [235, 64, 52] },
  { name: 'Bleu', fem: 'Bleue', color: [45, 125, 245] },
];

export const OBJ = {
  respawn: 10000,        // ms avant de revenir en jeu (modes à objectif)
  flagRadius: 12,        // m : distance pour ramasser / déposer un drapeau
  flagReturn: 30000,     // ms avant qu'un drapeau tombé retourne à sa base
  flagCaptures: 3,       // captures pour gagner
  flagSpacing: 60,       // m : écart base / centre si les drapeaux n'ont pas été posés
  hillRadius: 15,        // m : rayon de la colline
  hillTarget: 120,       // points (1 par seconde de contrôle) pour gagner
};

// Seuil de ressemblance des couleurs (0 = identique, 1+ = très différent).
export const COLOR_MATCH_MAX = 0.45;

// Histoire : la mission secrète est réussie en atteignant cette vague
// sans être éliminé ni retourner à sa base après l'avoir quittée.
export const STORY = { secretWave: 3 };
