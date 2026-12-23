// Traductions : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DICT } from '../js/lang.js';
import { t, setLang, detectLang } from '../js/i18n.js';
import { INTRO, CHAPTERS } from '../js/story.js';
import { STEPS } from '../js/tutorial.js';
import { ZOMBIE, WEAPONS, MISSIONS, ITEMS, DIFFICULTY } from '../js/config.js';

test('chaque texte a une version darija et arabe, avec les mêmes valeurs', () => {
  const holes = (s) => (s.match(/\{\}/g) || []).length;
  for (const [fr, tr] of Object.entries(DICT)) {
    assert.equal(tr.length, 2, fr);
    for (const x of tr) { assert.ok(x, fr); assert.equal(holes(x), holes(fr), fr); if (!/XP$|^🔒/.test(fr)) assert.match(x, /[\u0600-\u06ff]/, fr); }
  }
});

test('tutoriel, histoire, armes, zombies, missions et objets sont tous traduits', () => {
  const need = [...STEPS.flatMap((s) => [s.title, s.text]), INTRO.title, ...INTRO.text, ...CHAPTERS.flatMap((c) => [c.title, c.lock, c.next, ...c.text]),
    ...Object.values(ZOMBIE.kinds).map((k) => k.name), ...Object.values(WEAPONS).map((w) => w.name), ...MISSIONS.map((m) => m.text), ...Object.values(ITEMS.kinds).map((k) => k.name), ...Object.values(DIFFICULTY).map((d) => d.name)];
  for (const s of need) assert.ok(Object.hasOwn(DICT, s), s);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['screen-home', 'screen-scores', 'screen-settings', 'screen-end']) {
    const part = html.slice(html.indexOf(`id="${id}"`)).split('</section>')[0].replace(/^[^>]*>/, '').replace(/<svg[\s\S]*?<\/svg>/g, '');
    setLang('ar');
    for (const s of part.replace(/<[^>]*>/g, '\n').split('\n').map((x) => x.trim()).filter((x) => /[a-zà-ÿ]{3}/i.test(x))) {
      if (/^(Français|Lensfire|Lensfire · Zombies AR|par MonsieurIpip · licence MIT)$/.test(s)) continue;
      assert.notEqual(t(s), s, `${id} : ${s}`);
    }
  }
});

test('valeurs, morceaux et texte inconnu', () => {
  setLang('ary');
  assert.equal(t('Vague 3 · 4 zombies arrivent !'), 'الموجة 3 · 4 زومبي جايين!');
  assert.equal(t('Niveau 2 atteint ! Nouvelle arme : Fusil'), 'وصلتي للمستوى 2! سلاح جديد: فوزي');
  assert.equal(t('Survis · 9:55 · 2 zombies'), 'بقا حي · 9:55 · 2 زومبي');
  assert.equal(t('Mission : Tue 10 zombies · 0/10'), 'مهمة: قتل 10 زومبي · 0/10');
  assert.equal(t('Texte jamais vu'), 'Texte jamais vu');
  setLang('fr'); assert.equal(t('Jouer'), 'Jouer');
  setLang('xx'); assert.equal(t('Jouer'), 'Jouer');
  assert.deepEqual([['ar-MA'], ['ar'], ['fr-FR'], ['en-US'], ['en', 'ar']].map(detectLang), ['ary', 'ar', 'fr', 'fr', 'ar']);
});
