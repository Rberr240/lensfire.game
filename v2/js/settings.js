// Réglages du joueur : une seule liste, qui sert à l'écran Réglages, au stockage, aux tests et au jeu.
// Module pur (testé par tests/settings.test.mjs). Le jeu lit `opt.<id>` ; l'affichage est dans js/settingsui.js.
// Pour ajouter un réglage : une ligne ici, sa traduction dans js/settings-lang.js, et son effet là où il agit.

export const CATS = {
  ctl: 'Commandes', aim: 'Visée', hud: 'Affichage', gfx: 'Graphismes', snd: 'Son et vibrations',
  acc: 'Accessibilité', cam: 'Caméra AR', game: 'Jeu', rules: 'Règles zombies',
};

const L = []; let cat = '';
const add = (id, name, def, rest) => L.push({ id, cat, name, def, ...rest });
const yes = (id, name, def, hint) => add(id, name, def, { type: 'bool', hint });
const num = (id, name, def, min, max, step, unit = '', hint) => add(id, name, def, { type: 'num', min, max, step, unit, hint });
const one = (id, name, def, values, hint) => add(id, name, def, { type: 'one', values, hint });

cat = 'ctl';
one('look', 'Visée sur les cartes', 'touch', { touch: 'Au doigt', gyro: 'En bougeant le téléphone' });
num('sens', 'Vitesse du regard au doigt', 1, 0.4, 2, 0.1, '×');
num('sensX', 'Vitesse horizontale', 100, 50, 150, 5, '%');
num('sensY', 'Vitesse verticale', 100, 40, 160, 5, '%');
num('sensAim', 'Vitesse en visant', 100, 30, 150, 5, '%');
yes('invY', 'Inverser haut et bas', false);
yes('invX', 'Inverser gauche et droite', false);
yes('lookAccel', 'Accélération du regard', true, 'Lent pour viser, rapide pour se retourner.');
yes('fireLook', 'Le doigt qui tire tourne aussi la vue', true);
yes('tapFire', 'Toucher l\'écran pour tirer', true);
num('tapMs', 'Durée d\'un toucher bref', 260, 150, 500, 10, 'ms');
yes('autoFire', 'Tir automatique sur la cible', false, 'Tire dès qu\'un zombie est dans le viseur.');
one('aimHold', 'Bouton Viser', 'toggle', { toggle: 'Un appui', hold: 'Maintenir' });
one('joyMode', 'Joystick', 'float', { float: 'Sous le pouce', fixed: 'Fixe' });
num('joySize', 'Taille du joystick', 100, 70, 150, 5, '%');
num('joyDead', 'Zone morte du joystick', 14, 5, 35, 1, '%');
num('joyOpacity', 'Visibilité du joystick', 75, 20, 100, 5, '%');
num('fireSize', 'Taille du bouton FEU', 100, 75, 140, 5, '%');
num('btnSize', 'Taille des autres boutons', 100, 80, 125, 5, '%');
num('btnOpacity', 'Visibilité des boutons', 100, 30, 100, 5, '%');
yes('lefty', 'Mode gaucher', false, 'Tir à gauche, joystick à droite.');
yes('autoReload', 'Recharger tout seul', true);
yes('autoSwitch', 'Changer d\'arme si elle est vide', false);
yes('autoHeal', 'Se soigner tout seul', false, 'Utilise un kit de soin sous 35 % de vie, quand tu ne tires pas.');
yes('autoPick', 'Ramasser en visant, sans bouton', false);

cat = 'aim';
one('assist', 'Aide à la visée', 'light', { off: 'Aucune', light: 'Légère', strong: 'Forte' });
num('pull', 'Force du recentrage', 100, 0, 200, 10, '%');
yes('assistSlow', 'Regard ralenti sur la cible', true);
yes('assistShot', 'Un tir qui frôle touche', true);
yes('snap', 'Viser se tourne vers le zombie', true);
num('snapArc', 'Angle de recherche de la cible', 50, 20, 90, 5, '°');
num('zoom', 'Zoom de visée', 100, 75, 130, 5, '%');
one('xStyle', 'Forme du viseur', 'full', { full: 'Croix et point', cross: 'Croix', dot: 'Point', circle: 'Cercle', none: 'Aucun' });
one('xColor', 'Couleur du viseur', 'white', { white: 'Blanc', green: 'Vert', cyan: 'Cyan', yellow: 'Jaune', pink: 'Rose' });
num('xSize', 'Taille du viseur', 100, 60, 250, 10, '%');
num('xThick', 'Épaisseur du viseur', 2, 1, 5, 0.5, 'px');
num('xGap', 'Écart au centre', 8, 2, 20, 1, 'px');
num('xOpacity', 'Visibilité du viseur', 100, 30, 100, 5, '%');
yes('xOutline', 'Contour noir du viseur', true);
yes('xKick', 'Le viseur s\'ouvre au tir', true);
yes('xHot', 'Viseur rouge sur un ennemi', true);
yes('hitMark', 'Marque quand tu touches', true);
num('hitSize', 'Taille de la marque', 100, 60, 200, 10, '%');
yes('targetLabel', 'Nom de la cible', true);
yes('redDot', 'Point rouge sur l\'arme', true, 'Un vrai viseur à point rouge quand tu vises.');
one('scopeColor', 'Couleur de la lunette', 'black', { black: 'Noir', red: 'Rouge', green: 'Vert' });
num('scopeMask', 'Noir autour de la lunette', 100, 40, 100, 5, '%');

cat = 'hud';
one('theme', 'Couleur du jeu', 'toxic', { toxic: 'Virus', red: 'Sang', sand: 'Sable', blue: 'Majorelle', violet: 'Violet' });
num('hudScale', 'Taille de l\'affichage', 100, 80, 115, 5, '%');
num('hudOpacity', 'Visibilité de l\'affichage', 100, 40, 100, 5, '%');
yes('blur', 'Fond flou des panneaux', true);
yes('mapOn', 'Radar', true);
num('mapSize', 'Taille du radar', 100, 70, 130, 5, '%');
num('mapOpacity', 'Visibilité du radar', 100, 30, 100, 5, '%');
num('mapZoom', 'Zoom du radar', 100, 50, 200, 10, '%');
yes('mapRot', 'Le radar tourne avec toi', true);
yes('mapWalls', 'Murs sur le radar', true);
yes('mapItems', 'Objets sur le radar', true);
yes('mapZombies', 'Zombies sur le radar', true);
yes('hpNum', 'Points de vie en chiffres', true);
yes('xpBar', 'Barre d\'expérience', true);
yes('playerTag', 'Mon pseudo à l\'écran', true);
yes('mission', 'Mission en cours', true);
yes('topBar', 'Vague, temps et score', true);
yes('killfeed', 'Liste des éliminations', true);
yes('dmgNum', 'Dégâts en chiffres', true);
num('dmgSize', 'Taille des dégâts', 100, 70, 180, 10, '%');
one('zBars', 'Barres de vie des zombies', 'hurt', { never: 'Jamais', hurt: 'Blessés', always: 'Toujours' });
num('arrowsN', 'Flèches vers les zombies, par côté', 3, 0, 5, 1);
num('arrowsDist', 'Distance des flèches', 45, 10, 60, 5, 'm');
yes('bossBar', 'Barre de vie du Colosse', true);
yes('teamBox', 'Vie des équipiers', true);
one('ammoShow', 'Munitions affichées', 'gun', { hud: 'En bas de l\'écran', gun: 'Sur l\'arme', both: 'Les deux' });
num('ammoSize', 'Taille des munitions', 100, 80, 150, 5, '%');
num('toastTime', 'Durée des messages', 100, 50, 200, 10, '%');
yes('hints', 'Conseils pendant la partie', true);
yes('fps', 'Images par seconde (FPS)', false);

cat = 'gfx';
one('quality', 'Qualité d\'image', 'auto', { auto: 'Automatique', high: 'Haute', low: 'Basse' }, 'Automatique : l\'image s\'allège si le téléphone rame.');
num('res', 'Netteté', 100, 50, 150, 10, '%', 'Plus bas : plus fluide. Plus haut : plus net, mais plus lourd.');
one('fpsCap', 'Limite d\'images par seconde', '0', { 0: 'Aucune', 60: '60', 30: '30' }, '30 : la batterie dure plus longtemps.');
num('fov', 'Champ de vision', 80, 60, 100, 2, '°');
num('expo', 'Luminosité', 100, 60, 180, 5, '%');
num('contrast', 'Contraste', 100, 80, 140, 5, '%');
num('sat', 'Couleurs', 100, 0, 170, 5, '%');
one('filter', 'Ambiance', 'none', { none: 'Normale', noir: 'Noir et blanc', sepia: 'Vieux film', virus: 'Virus', cold: 'Nuit froide' });
num('fog', 'Brume', 100, 30, 170, 10, '%');
num('dist', 'Distance d\'affichage', 100, 50, 130, 10, '%');
num('torch', 'Lampe torche', 100, 0, 200, 10, '%');
yes('lamps', 'Les lanternes éclairent les zombies', true);
yes('shadows', 'Ombres au sol', true);
yes('softShadow', 'Ombres réelles', false, 'L\'ombre suit les gestes du zombie, aussi sur le vrai sol. Plus lourd.');
num('relief', 'Relief des murs et du sol', 100, 0, 200, 10, '%');
num('shine', 'Pierres mouillées', 60, 0, 200, 10, '%');
num('rim', 'Contour lumineux des zombies', 40, 0, 200, 10, '%');
yes('eyes', 'Yeux brillants des zombies', true);
num('dust', 'Poussière dans l\'air', 100, 0, 200, 20, '%');
one('blood', 'Sang', 'red', { red: 'Rouge', black: 'Noir', green: 'Vert', none: 'Aucun' });
num('bloodN', 'Quantité de sang', 100, 20, 200, 10, '%');
num('grain', 'Grain de l\'image', 100, 0, 250, 10, '%');
num('vignette', 'Bords sombres', 100, 0, 150, 10, '%');
yes('gunShow', 'Arme à l\'écran', true);
one('gunSide', 'Position de l\'arme', 'right', { right: 'Droite', center: 'Centre', left: 'Gauche' });
one('gunSkin', 'Finition des armes', 'steel', { steel: 'Acier', sand: 'Sable', virus: 'Virus', gold: 'Or', blood: 'Rouge', blue: 'Majorelle' });
num('sway', 'Respiration de l\'arme', 100, 0, 200, 20, '%');
num('bob', 'Balancement en marchant', 100, 0, 200, 20, '%');
num('shake', 'Secousses', 100, 0, 200, 20, '%');
yes('muzzle', 'Flamme du tir', true);
yes('gunLight', 'Le tir éclaire le décor', true);
yes('shells', 'Douilles éjectées', true);
yes('smoke', 'Fumée du canon', true);
num('boom', 'Explosions et poussière', 100, 0, 200, 20, '%');
yes('sparks', 'Étincelles sur les murs', true);

cat = 'snd';
num('vol', 'Volume général', 100, 0, 100, 5, '%');
num('volGuns', 'Armes', 100, 0, 150, 5, '%');
num('volZ', 'Zombies', 100, 0, 150, 5, '%');
num('volMe', 'Mon personnage', 100, 0, 150, 5, '%');
num('volUi', 'Messages et objets', 100, 0, 150, 5, '%');
num('volAmb', 'Ambiance du lieu', 60, 0, 150, 5, '%');
num('volStep', 'Bruits de pas', 60, 0, 150, 5, '%');
num('volStory', 'Histoire et cinématique', 100, 0, 150, 5, '%');
num('volVoice', 'Voix des amis', 100, 0, 100, 5, '%');
num('echo', 'Écho', 100, 0, 150, 10, '%');
yes('spatial', 'Son 3D au casque', true, 'On entend d\'où viennent les zombies.');
yes('muffle', 'Sons étouffés derrière toi', true);
num('groans', 'Fréquence des grognements', 100, 30, 200, 10, '%');
yes('hitSnd', 'Son quand tu touches', true);
yes('headSnd', 'Son du tir à la tête', true);
yes('heart', 'Battements de cœur, vie basse', true);
yes('chatSnd', 'Son des messages', true);
yes('droneSnd', 'Bruit des drones', true);
yes('beeps', 'Bips du compte à rebours', true);
yes('vib', 'Vibrations', true, 'L\'iPhone ne permet pas les vibrations.');
num('vibPow', 'Longueur des vibrations', 100, 40, 200, 10, '%');
yes('vibFire', 'Vibrer au tir', true);
yes('vibHurt', 'Vibrer quand tu es touché', true);
yes('vibUi', 'Vibrer pour les messages', true);

cat = 'acc';
num('text', 'Taille des textes', 100, 90, 125, 5, '%');
yes('bold', 'Textes en gras', false);
yes('contrastUi', 'Fort contraste', false);
yes('calm', 'Réduire les animations', false);
num('flashPow', 'Force des flashs', 100, 0, 100, 10, '%', 'Écran rouge et flamme du tir.');
one('colors', 'Couleurs adaptées', 'none', { none: 'Normales', redgreen: 'Rouge et vert', blueyellow: 'Bleu et jaune' }, 'Pour les daltoniens.');
yes('glow', 'Zombies surlignés', false);
yes('captions', 'Sous-titres des sons', false, 'Écrit les bruits importants et leur direction.');
yes('lowFx', 'Alerte rouge quand la vie est basse', true);
num('lowAt', 'Seuil de vie basse', 30, 10, 60, 5, '%');

cat = 'cam';
one('camRes', 'Définition de la caméra', '720', { 480: '480p', 720: '720p', 1080: '1080p' });
one('camFps', 'Images par seconde de la caméra', '30', { 24: '24', 30: '30', 60: '60' });
num('camFov', 'Angle de la caméra', 65, 50, 85, 1, '°', 'À régler si les zombies glissent quand tu tournes.');
num('camLight', 'Luminosité de la caméra', 90, 30, 160, 5, '%');
num('camSat', 'Couleurs de la caméra', 72, 0, 160, 4, '%');
one('camTint', 'Teinte de la caméra', 'film', { film: 'Film', none: 'Naturelle', night: 'Nuit', green: 'Vision nocturne' });
yes('camTorch', 'Allumer la lampe du téléphone', false, 'Android seulement, si le téléphone le permet.');
num('eye', 'Hauteur du téléphone', 145, 90, 190, 5, 'cm');
num('gyroSmooth', 'Stabilisation de la boussole', 50, 0, 100, 5, '%');
num('gpsDead', 'Petits sauts GPS ignorés', 2.5, 0, 8, 0.5, 'm');
num('gpsAcc', 'Précision GPS exigée', 45, 15, 100, 5, 'm');
one('detModel', 'Détection des joueurs', 'auto', { auto: 'Automatique', full: 'Précise', lite: 'Rapide' }, 'Pris en compte au prochain lancement du jeu.');
yes('frames', 'Cadres autour des joueurs', true);

cat = 'game';
yes('fullscreen', 'Plein écran', true);
yes('awake', 'Garder l\'écran allumé', true);
yes('skipIntro', 'Passer l\'intro et le tutoriel', false);
yes('quitConfirm', 'Confirmer avant de quitter', true);
yes('pauseMenu', 'Pause solo dans les réglages', true);
yes('streaks', 'Annonces de série', true, 'Doublé, triplé, carnage.');
yes('chatShow', 'Messages à l\'écran', true);
num('chatTime', 'Durée des messages du chat', 8, 3, 20, 1, 's');
yes('stream', 'Cacher le code du salon', false, 'Pour filmer ou diffuser ta partie.');
yes('homeFx', 'Accueil animé', true);

// Règles choisies par celui qui crée la partie. menu : durée, vie et départ des parties lancées avec « Jouer »
// (le salon libre a ses propres listes). Les autres partent vers l'hôte, qui les vérifie (cleanRules).
cat = 'rules';
const RULE = {};
const rule = (id, key) => { RULE[id] = key; };
num('rTime', 'Durée de la partie', 10, 3, 30, 1, 'min'); num('rHp', 'Points de vie', 100, 20, 300, 10); num('rWait', 'Temps avant le départ', 5, 3, 20, 1, 's');
for (const x of L.slice(-3)) x.menu = true;
num('rShield', 'Bouclier au départ', 50, 0, 50, 5); rule('rShield', 'shield');
num('rHeals', 'Kits de soin au départ', 2, 0, 5, 1); rule('rHeals', 'heals');
num('rRegen', 'Vie qui remonte', 0, 0, 5, 1, 'PV/s'); rule('rRegen', 'regen');
num('rRespawn', 'Temps avant de revenir', 15, 3, 60, 1, 's'); rule('rRespawn', 'respawn');
yes('rOneLife', 'Une seule vie', false); rule('rOneLife', 'oneLife');
num('rWalk', 'Vitesse de marche', 100, 70, 130, 5, '%'); rule('rWalk', 'walk');
num('rDmg', 'Dégâts des armes', 100, 25, 300, 25, '%'); rule('rDmg', 'dmg');
num('rHead', 'Dégâts à la tête', 200, 100, 500, 25, '%'); rule('rHead', 'head');
yes('rHeadOnly', 'Seule la tête compte', false); rule('rHeadOnly', 'headOnly');
one('rAmmo', 'Munitions', 'normal', { half: 'Rares', normal: 'Normales', double: 'Doubles', inf: 'Infinies' }); rule('rAmmo', 'ammo');
num('rReload', 'Temps de rechargement', 100, 40, 200, 10, '%'); rule('rReload', 'reload');
yes('rGuns', 'Toutes les armes tout de suite', false); rule('rGuns', 'guns');
num('rZhp', 'Vie des zombies', 100, 25, 300, 25, '%'); rule('rZhp', 'zhp');
num('rZspeed', 'Vitesse des zombies', 100, 50, 150, 10, '%'); rule('rZspeed', 'zspeed');
num('rZdmg', 'Dégâts des zombies', 100, 0, 300, 25, '%'); rule('rZdmg', 'zdmg');
num('rZcount', 'Nombre de zombies', 100, 50, 250, 25, '%'); rule('rZcount', 'zcount');
num('rMax', 'Zombies en même temps', 12, 4, 20, 1); rule('rMax', 'max');
num('rFirst', 'Vague de départ', 1, 1, 10, 1); rule('rFirst', 'first');
num('rGap', 'Temps entre deux zombies', 1.8, 0.5, 5, 0.1, 's'); rule('rGap', 'gap');
num('rPause', 'Pause entre deux vagues', 9, 2, 45, 1, 's'); rule('rPause', 'pause');
one('rBoss', 'Colosse', '5', { 0: 'Jamais', 1: 'Chaque vague', 3: 'Toutes les 3', 5: 'Toutes les 5', 10: 'Toutes les 10' }); rule('rBoss', 'boss');
num('rBossHp', 'Vie du Colosse', 100, 50, 300, 25, '%'); rule('rBossHp', 'bossHp');
num('rRun', 'Part de Coureurs', 100, 0, 300, 25, '%'); rule('rRun', 'run');
num('rBrute', 'Part de Brutes', 100, 0, 300, 25, '%'); rule('rBrute', 'brute');
num('rDrone', 'Part de Drones', 100, 0, 300, 25, '%'); rule('rDrone', 'drone');
num('rDrop', 'Objets laissés par les zombies', 35, 0, 100, 5, '%'); rule('rDrop', 'drop');
num('rItem', 'Temps entre deux objets', 25, 5, 90, 5, 's'); rule('rItem', 'item');
num('rItemLife', 'Durée de vie des objets', 75, 15, 180, 15, 's'); rule('rItemLife', 'itemLife');

export const SETTINGS = L;
export const BY_ID = Object.fromEntries(L.map((s) => [s.id, s]));
export const DEFAULTS = Object.fromEntries(L.map((s) => [s.id, s.def]));

// Valeur sûre pour un réglage (stockage abîmé, code collé, message réseau).
export function cleanValue(s, v) {
  if (s.type === 'bool') return typeof v === 'boolean' ? v : s.def;
  if (s.type === 'one') return (typeof v === 'string' || typeof v === 'number') && Object.hasOwn(s.values, v) ? String(v) : s.def;
  if (typeof v !== 'number' || !Number.isFinite(v)) return s.def;
  const n = s.min + Math.round((Math.max(s.min, Math.min(s.max, v)) - s.min) / s.step) * s.step;
  return Math.round(Math.min(s.max, n) * 100) / 100;
}

// Réglages en cours, lus en direct par tout le jeu.
export const opt = { ...DEFAULTS };
export function loadOpt(saved) { for (const s of L) opt[s.id] = saved && Object.hasOwn(saved, s.id) ? cleanValue(s, saved[s.id]) : s.def; return opt; }
// Seulement ce qui diffère des valeurs d'origine : c'est ce qui est gardé dans le téléphone.
export const changedOpt = (o = opt) => Object.fromEntries(L.filter((s) => o[s.id] !== s.def).map((s) => [s.id, o[s.id]]));

// ---------- Profils tout faits (les réglages non cités ne changent pas) ----------
export const PRESETS = {
  smooth: { name: 'Fluide', hint: 'Téléphone modeste, batterie', set: { quality: 'low', res: 80, dist: 70, dust: 0, grain: 0, lamps: false, shells: false, smoke: false, blur: false, homeFx: false, softShadow: false, relief: 0, shine: 0, rim: 0, boom: 40 } },
  beauty: { name: 'Beau', hint: 'Téléphone puissant', set: { quality: 'high', res: 130, dist: 130, dust: 140, lamps: true, shadows: true, eyes: true, shells: true, smoke: true, sparks: true, gunLight: true, blur: true, homeFx: true, softShadow: true, relief: 120, shine: 110, boom: 140 } },
  easy: { name: 'Débutant', hint: 'Le jeu t\'aide', set: { assist: 'strong', pull: 130, autoReload: true, autoSwitch: true, autoHeal: true, autoPick: true, hints: true, arrowsN: 5, zBars: 'always', glow: true } },
  pro: { name: 'Expert', hint: 'Sans aide, écran épuré', set: { assist: 'off', snap: false, xStyle: 'dot', xKick: false, hints: false, dmgNum: false, targetLabel: false, arrowsN: 1, glow: false, autoFire: false, bob: 0 } },
  clear: { name: 'Confort', hint: 'Grands textes, moins d\'effets', set: { text: 115, bold: true, contrastUi: true, calm: true, flashPow: 30, captions: true, glow: true, fireSize: 120, btnSize: 115, shake: 0, bob: 0, xSize: 150, xThick: 3 } },
};

// Niveaux d'image, du plus léger au plus beau (page Graphismes).
const LOW = { quality: 'low', res: 80, dist: 70, dust: 0, lamps: false, shadows: true, softShadow: false, relief: 0, shine: 0, rim: 0, boom: 40, shells: false, smoke: false, gunLight: false, grain: 0, blur: false };
const MID = { quality: 'auto', res: 100, dist: 100, dust: 100, lamps: true, shadows: true, softShadow: false, relief: 100, shine: 60, rim: 40, boom: 100, shells: true, smoke: true, gunLight: true, grain: 100, blur: true };
export const LEVELS = {
  low: { name: 'Bas', set: LOW }, mid: { name: 'Moyen', set: MID },
  high: { name: 'Haut', set: { ...MID, quality: 'high', res: 120, softShadow: true, shine: 100, boom: 140 } },
  ultra: { name: 'Ultra', set: { ...MID, quality: 'high', res: 150, dist: 130, dust: 200, softShadow: true, relief: 130, shine: 130, rim: 60, boom: 200 } },
};

// ---------- Règles de partie ----------
const RULES_L = Object.entries(RULE).map(([id, key]) => ({ ...BY_ID[id], key }));
export const RULE_DEFAULTS = Object.fromEntries(RULES_L.map((s) => [s.key, s.def]));
// Message reçu ou réglages → seulement les règles valides qui changent quelque chose, ou null.
export function cleanRules(r) {
  const out = {};
  if (r && typeof r === 'object') for (const s of RULES_L) if (Object.hasOwn(r, s.key)) { const v = cleanValue(s, r[s.key]); if (v !== s.def) out[s.key] = v; }
  return Object.keys(out).length ? out : null;
}
export const rulesFrom = (o = opt) => cleanRules(Object.fromEntries(RULES_L.map((s) => [s.key, o[s.id]])));
export const fullRules = (r) => ({ ...RULE_DEFAULTS, ...cleanRules(r) });
// « Vie des zombies 200 % » : liste lisible pour le salon.
export const rulesText = (r) => RULES_L.filter((s) => cleanRules(r)?.[s.key] !== undefined).map((s) => [s.name, showValue(s, cleanRules(r)[s.key])]);

export function showValue(s, v) {
  if (s.type === 'bool') return v ? 'Oui' : 'Non';
  if (s.type === 'one') return s.values[v];
  return s.unit === '×' ? `${v}×` : s.unit ? `${v}\u00a0${s.unit}` : String(v);
}

// ---------- Partager ses réglages : un code court à copier ----------
export function encodeOpt(o = opt) { return `LF1.${btoa(JSON.stringify(changedOpt(o))).replace(/=+$/, '')}`; }
export function decodeOpt(code) {
  const m = /LF1\.([A-Za-z0-9+/]{2,8000})/.exec(String(code || '')); if (!m) return null;
  try {
    const raw = JSON.parse(atob(m[1])); if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    return Object.fromEntries(L.filter((s) => Object.hasOwn(raw, s.id)).map((s) => [s.id, cleanValue(s, raw[s.id])]));
  } catch { return null; }
}

// ---------- Recherche ----------
const plain = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function searchOpt(q, tr = (x) => x) {
  const words = plain(q).split(/\s+/).filter(Boolean); if (!words.length) return [];
  return L.filter((s) => { const hay = plain([s.name, tr(s.name), s.hint || '', tr(s.hint || ''), CATS[s.cat], tr(CATS[s.cat])].join(' ')); return words.every((w) => hay.includes(w)); });
}

// Couleurs de danger, de soin et d'alerte, selon la vue du joueur.
const TONES = {
  none: { bad: '#ff3b4e', good: '#3ddc84', warn: '#ffc247' },
  redgreen: { bad: '#ff9f1c', good: '#4aa8ff', warn: '#fff07a' },
  blueyellow: { bad: '#ff3b6b', good: '#2ee6c8', warn: '#ffffff' },
};
export const tone = (k) => TONES[opt.colors][k];
export const THEMES = { toxic: '#9be15d', red: '#ff6a5c', sand: '#f0b35f', blue: '#6fa8ff', violet: '#c79bff' };
