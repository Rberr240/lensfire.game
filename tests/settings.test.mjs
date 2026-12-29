// Réglages du joueur et règles de partie : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SETTINGS, CATS, DEFAULTS, PRESETS, BY_ID, THEMES, cleanValue, loadOpt, opt, changedOpt, cleanRules, fullRules, rulesFrom, rulesText, RULE_DEFAULTS, encodeOpt, decodeOpt, searchOpt, showValue, tone } from '../js/settings.js';
import { DICT } from '../js/lang.js';
import { t, setLang } from '../js/i18n.js';
import { HostGame } from '../js/host.js';
import { ZOMBIE, ITEMS, RULES } from '../js/config.js';

test('plus de 100 réglages, tous bien formés', () => {
  assert.ok(SETTINGS.length > 100, `${SETTINGS.length}`);
  assert.equal(new Set(SETTINGS.map((s) => s.id)).size, SETTINGS.length);
  assert.equal(new Set(SETTINGS.map((s) => s.name)).size, SETTINGS.length, 'deux réglages du même nom');
  for (const s of SETTINGS) {
    assert.ok(Object.hasOwn(CATS, s.cat), s.id);
    assert.deepEqual(cleanValue(s, s.def), s.def, `${s.id} : valeur d'origine refusée`);
    if (s.type === 'num') for (const v of [s.min, s.max]) assert.equal(cleanValue(s, v), v, `${s.id} ${v}`);
  }
  for (const c of Object.keys(CATS)) assert.ok(SETTINGS.some((s) => s.cat === c), c);
  for (const p of Object.values(PRESETS)) for (const [k, v] of Object.entries(p.set)) assert.equal(cleanValue(BY_ID[k], v), v, k);
});

test('aucun réglage factice : chacun est lu quelque part dans le jeu', () => {
  const dir = new URL('../js/', import.meta.url);
  const code = readdirSync(dir).filter((f) => f.endsWith('.js') && !/^settings(-lang)?\.js$/.test(f)).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  const host = readFileSync(new URL('host.js', dir), 'utf8') + readFileSync(new URL('main.js', dir), 'utf8');
  const ui = readFileSync(new URL('settingsui.js', dir), 'utf8'), css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const src = readFileSync(new URL('settings.js', dir), 'utf8');
  for (const s of SETTINGS) {
    const rule = new RegExp(`rule\\('${s.id}', '(\\w+)'\\)`).exec(src);
    if (rule) { assert.match(host, new RegExp(`(rules(\\(\\))?|\\bR)\\.${rule[1]}\\b`), s.id); continue; }
    if (new RegExp(`(HIDE|ON) = \\[[^\\]]*'${s.id}'`).test(ui)) { if (!new RegExp(`opt\\.${s.id}\\b`).test(code)) assert.match(css, new RegExp(`body[^{]*(no|is)-${s.id}\\b`), s.id); continue; }
    if (s.id === 'colors') { assert.match(src, /TONES\[opt\.colors\]/); continue; }
    assert.match(code, new RegExp(`(opt\\.${s.id}\\b|(:|\\|\\|) '${s.id}'|^  ${s.id}: \\[)`, 'm'), `${s.id} ne sert à rien`);
  }
});

test('valeurs abîmées ou dangereuses : ramenées à une valeur sûre', () => {
  loadOpt({ sens: 99, look: '__proto__', assist: 'toString', invY: 'oui', xSize: NaN, fov: '80', inconnu: 1, mapSize: 71 });
  assert.equal(opt.sens, 2); assert.equal(opt.look, 'touch'); assert.equal(opt.assist, 'light');
  assert.equal(opt.invY, false); assert.equal(opt.xSize, 100); assert.equal(opt.fov, 80); assert.equal(opt.mapSize, 70);
  assert.equal(opt.inconnu, undefined);
  for (const bad of [null, undefined, [], 'x', 3]) { loadOpt(bad); assert.deepEqual({ ...opt }, DEFAULTS); }
  // Réglages d'avant la v2.4.
  loadOpt({ look: 'gyro', assist: 'off', sens: 1.3, quality: 'low', fps: true });
  assert.deepEqual(changedOpt(), { look: 'gyro', sens: 1.3, assist: 'off', fps: true, quality: 'low' });
  loadOpt(null);
});

test('code à partager : aller-retour, et code abîmé refusé', () => {
  loadOpt({ xColor: 'pink', rZhp: 200, sens: 0.7 });
  const code = encodeOpt();
  assert.deepEqual(decodeOpt(`Mes réglages : ${code} !`), { sens: 0.7, xColor: 'pink', rZhp: 200 });
  loadOpt(null);
  for (const bad of ['', null, 'LF1.', 'LF1.@@@@', 'LF1.AAAA', `LF1.${btoa('[1]')}`, `LF1.${btoa('5')}`]) assert.equal(decodeOpt(bad), null, String(bad));
  assert.deepEqual(decodeOpt(`LF1.${btoa('{"sens":500,"__proto__":{"x":1}}')}`), { sens: 2 });
});

test('recherche sans accent ni majuscule, et dans la langue du joueur', () => {
  assert.ok(searchOpt('EPAISSEUR').some((s) => s.id === 'xThick'));
  assert.ok(searchOpt('zombies vie').some((s) => s.id === 'rZhp'));
  assert.deepEqual(searchOpt('  '), []);
  setLang('ar'); assert.ok(searchOpt('الرادار', t).length > 5); setLang('fr');
});

test('chaque texte des réglages est traduit en darija et en arabe', () => {
  const texts = [...Object.values(CATS), ...SETTINGS.flatMap((s) => [s.name, s.hint, ...(s.type === 'one' ? Object.values(s.values) : [])]), ...Object.values(PRESETS).flatMap((p) => [p.name, p.hint])];
  for (const x of texts) if (x && /[a-zà-ÿ]{2}/i.test(x) && !/^\d+p$/.test(x)) assert.ok(Object.hasOwn(DICT, x), x);
});

test('affichage des valeurs, couleurs adaptées et thèmes', () => {
  assert.equal(showValue(BY_ID.sens, 1.2), '1.2×'); assert.equal(showValue(BY_ID.fov, 80), '80\u00a0°'); assert.equal(showValue(BY_ID.rMax, 12), '12');
  for (const c of Object.keys(BY_ID.colors.values)) { loadOpt({ colors: c }); assert.match(tone('bad'), /^#/); assert.notEqual(tone('bad'), tone('good')); }
  loadOpt(null);
  assert.deepEqual(Object.keys(THEMES).sort(), Object.keys(BY_ID.theme.values).sort());
});

// ---------- Règles ----------
test('règles : seules les valeurs valides et changées partent', () => {
  assert.equal(rulesFrom(), null); assert.equal(cleanRules(null), null); assert.equal(cleanRules('x'), null);
  assert.deepEqual(cleanRules({ zhp: 9999, zspeed: 'vite', ammo: 'inf', boss: 3, pirate: 1, max: 12 }), { zhp: 300, ammo: 'inf', boss: '3' });
  assert.equal(fullRules({ zhp: 200 }).zhp, 200); assert.equal(fullRules(null).max, 12);
  assert.deepEqual(rulesText({ zhp: 200, oneLife: true }), [['Une seule vie', 'Oui'], ['Vie des zombies', '200\u00a0%']]);
});

test('règles d\'origine = valeurs du jeu avant la v2.4', () => {
  const R = RULE_DEFAULTS;
  assert.equal(R.max, ZOMBIE.maxAlive); assert.equal(R.gap * 1000, ZOMBIE.spawnGap); assert.equal(R.pause * 1000, ZOMBIE.wavePause);
  assert.equal(+R.boss, ZOMBIE.bossEvery); assert.equal(R.respawn * 1000, ZOMBIE.respawn); assert.equal(R.drop / 100, ITEMS.dropChance);
  assert.equal(R.item * 1000, ITEMS.groundEvery); assert.equal(R.itemLife * 1000, ITEMS.life); assert.equal(R.shield, RULES.shieldMax); assert.equal(R.heals, RULES.healsStart);
});

function game(rules, set = {}) {
  const g = new HostGame(() => {});
  g.destroy(); // pas de minuteurs
  g.join('a', 'A', [255, 0, 0], true);
  g.setSettings({ mode: 'zombie', hide: 0, duration: 600, hp: 100, diff: 'normal', rules, ...set });
  g.start(null); g.destroy(); g.s.phase = 'playing';
  return g;
}

test('règles : départ, vague, vie des zombies, boss, dégâts et tête', () => {
  const base = game(null), g = game({ shield: 20, heals: 5, first: 4, zhp: 300, zcount: 200, boss: 1, headOnly: true, max: 4, gap: 0.5 });
  const p = g.s.players.a;
  assert.deepEqual([p.shield, p.heals, base.s.players.a.shield, base.s.players.a.heals], [20, 5, 50, 2]);
  g.nextWave = 0; g.zTick(); assert.equal(g.s.wave, 4); assert.ok(g.s.zombies.some((z) => z.kind === 'boss'), 'colosse à chaque vague');
  for (let i = 0; i < 40; i++) { g.nextSpawn = 0; g.zTick(); }
  assert.ok(g.s.zombies.filter((z) => !z.dead).length <= 4, 'pas plus de 4 à la fois');
  base.s.wave = 1; g.s.wave = 1; g.s.zombies = []; base.spawnZombie(Date.now()); g.spawnZombie(Date.now());
  const z = g.s.zombies.at(-1); assert.ok(Math.abs(z.max / base.s.zombies.at(-1).max - 3) < 0.05, `${z.max}`);
  g.handle('a', { t: 'zhit', zid: z.id, dmg: 20, head: false, weapon: 'pistol' }); assert.equal(z.hp, z.max, 'corps ignoré');
  g.handle('a', { t: 'zhit', zid: z.id, dmg: 20, head: true, weapon: 'pistol' }); assert.ok(z.hp < z.max);
});

test('règles : une seule vie, retour plus rapide, vie qui remonte, zombies sans dégâts', () => {
  const one = game({ oneLife: true }), quick = game({ respawn: 3 }), reg = game({ regen: 5 });
  one.eliminate('a', null, 'zombie'); assert.equal(one.s.players.a.respawnAt, 0); assert.equal(one.s.phase, 'ended');
  quick.join('b', 'B', [0, 0, 255]); quick.eliminate('a', null, 'zombie');
  assert.ok(quick.s.players.a.respawnAt - Date.now() <= 3000);
  reg.s.players.a.hp = 50; reg.tickCoop(Date.now()); assert.equal(reg.s.players.a.hp, 55);
  reg.s.players.a.hp = 98; reg.tickCoop(Date.now()); assert.equal(reg.s.players.a.hp, 100);
  assert.equal(game({ zdmg: 0 }).rules.zdmg, 0);
});

test('règles : l\'hôte vérifie, et elles ne touchent pas les autres modes', () => {
  const g = game({ zspeed: 1e9, pirate: 'x' }); assert.deepEqual(g.s.settings.rules, { zspeed: 150 });
  assert.equal(g.zspeed(), g.diff().speed * 1.5);
  g.s.settings.mode = 'br'; assert.equal(g.rules, RULE_DEFAULTS);
  const guest = game(null); guest.toLobby(); guest.join('b', 'B', [0, 0, 255]);
  guest.handle('b', { t: 'settings', rules: { zhp: 25 } }); assert.equal(guest.s.settings.rules, null, 'un invité ne change pas les règles');
});
