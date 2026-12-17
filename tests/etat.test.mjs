// État du domaine d'après Lumiplan (tools/etat) : lecture du bulletin et rapprochement avec la carte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Linter } from 'eslint';
import globals from 'globals';
import { ROOT, readJSON } from './aide.mjs';
import { cle, construireEtat, indexCarte, lireBulletin, rapprocher } from '../tools/etat/lumiplan.mjs';

const D = readJSON('data.json'),
  CORR = readJSON('tools/etat/correspondance.json'),
  // noms et types des bulletins du 17 décembre 2026 (sans les états du jour) : [station, k, couleur, nom]
  NOMS = readJSON('tests/donnees-test/lumiplan-noms.json'),
  IDX = indexCarte(D);
const el = ([, k, c, n]) => ({ k, c: c || null, n });

// morceau de page au format Lumiplan (structure relevée en décembre 2026)
const item = (type, nom, h, etat, dam) =>
  `<div class="POI_info"><div class="poi_type_picto"><img src="image/type/${type}.svg" class="img_type" alt="pistes/remontées"></div><div class="poi_content"><div class="nom_heure"><span class="nom">${nom}</span>${h ? `<div class="heure"><span>${h[0]}</span>\n <span> - </span>\n <span>${h[1]} </span></div>` : ''}</div></div><div class="picto"><img src="image/${dam ? 'damage/' + dam : 'type/DEFAULT_IMAGE_TRANSPARENTE'}.svg" class="img_status" alt="statut damage"><img src="image/etats/lp_runway_trail_${etat}.svg" class="img_status" alt="statut ouverture"></div></div>`;
const PAGE = `<span class="intro_maj">Mis à jour le 21/03/2027 à 08:05</span>
<div class="meteo_card"><div class="bloc_title"><h2 class="bloc_title_text">Altitude</h2><h2>- 3000 m</h2></div>
<span class="text">180 cm</span><span class="subtext">Neige damée</span>
<div class="avalanche_score"><span class="bold">3</span>/5</div><img class="avalanche_image" src="x.svg"></div>
<div class="meteo_card"><div class="bloc_title"><h2 class="bloc_title_text">BELLEVARDE</h2></div>
<div class="liaisons">${item('FUNICULAR', 'FUNIVAL', ['08:50', '16:30'], 'opened')}${item('DOWNHILL_SKIING_BLACK', 'FACE', null, 'closed', 'groomed')}${item('DOWNHILL_SKIING_RED', 'OK bas', null, 'delayed', 'not_groomed')}${item('PEDESTRIAN_YELLOW', 'SENTIER D&#039;ESSAI', null, 'out_period')}</div></div>`;

test('lecture d’un bulletin : mise à jour, neige, horaires, états et damage', () => {
  const B = lireBulletin(PAGE);
  assert.equal(B.maj, '2027-03-21T08:05');
  assert.deepEqual(B.neige, [{ n: 'Altitude', alt: 3000, cm: 180, q: 'Neige damée', av: 3 }]);
  assert.deepEqual(
    B.el.map(e => [e.k, e.c, e.n, e.sect, e.st, e.h, e.dam]),
    [
      ['l', null, 'FUNIVAL', 'BELLEVARDE', 'o', ['08:50', '16:30'], null],
      ['p', 'n', 'FACE', 'BELLEVARDE', 'f', null, 1],
      ['p', 'r', 'OK bas', 'BELLEVARDE', 'r', null, 0],
      ['x', null, "SENTIER D'ESSAI", 'BELLEVARDE', 'h', null, null]
    ]
  );
});

test('noms : préfixes, articles, accents et « Express » ne comptent pas', () => {
  assert.equal(cle('TSD DE LA VANOISE'), 'vanoise');
  assert.equal(cle('TSD6 Bollin'), 'bollin');
  assert.equal(cle('TKD1 Col du Palet'), 'colpalet');
  assert.equal(cle('Bellevarde Express'), cle('TSD BELLEVARDE'));
  assert.equal(cle('Œillet'), cle('OEILLET'));
  assert.equal(cle('Épaule du Charvet'), cle('EPAULE CHARVET'));
});

test('rapprochement prudent : pas de nom vide, pas de piste d’une autre couleur', () => {
  // « FUNICULAIRE » une fois le préfixe ôté ne laisse rien : il ne doit pas tomber sur le « Tapis » sans nom
  assert.equal(rapprocher({ k: 'l', n: 'FUNICULAIRE' }, 'tig', IDX, {}), null);
  // la FACE noire de Val d'Isère n'est pas la Face rouge de Tignes
  assert.equal(rapprocher({ k: 'p', c: 'n', n: 'FACE' }, 'vdi', IDX, {}), null);
  assert.deepEqual(rapprocher({ k: 'p', c: 'n', n: 'FACE' }, 'vdi', IDX, CORR), ['p:face de bellevarde']);
  // « OK bas » et « OK haut » : la même piste sur la carte
  assert.deepEqual(rapprocher({ k: 'p', c: 'r', n: 'OK haut' }, 'vdi', IDX, {}), ['p:ok']);
});

test('toutes les remontées et pistes des bulletins sont rapprochées (ou notées sans équivalent)', () => {
  const manque = NOMS.filter(x => x[1] !== 'x' && rapprocher(el(x), x[0], IDX, CORR) === null).map(
    x => `${x[0]} · ${x[3]}`
  );
  assert.deepEqual(manque, [], 'à ajouter dans tools/etat/correspondance.json');
  const lies = k => NOMS.filter(x => x[1] === k && rapprocher(el(x), x[0], IDX, CORR).length).length;
  assert.ok(lies('l') >= 64, `${lies('l')} remontées sur la carte`);
  assert.ok(lies('p') >= 145, `${lies('p')} pistes sur la carte`);
});

test('correspondance.json : seulement des identifiants de la carte et des noms des bulletins', () => {
  const ids = new Set([...D.lifts, ...D.pistes].map(x => x.id)),
    noms = new Set(NOMS.map(x => x[0] + '|' + x[3]));
  for (const st of ['vdi', 'tig'])
    for (const [n, v] of Object.entries(CORR[st])) {
      assert.ok(noms.has(st + '|' + n), `${st} : « ${n} » n'est pas dans les bulletins`);
      for (const id of v) assert.ok(ids.has(id), `${st} : ${id} n'existe pas dans data.json`);
    }
});

test('une page sans remontée (format changé) fait échouer au lieu de publier un état vide', () => {
  assert.throws(
    () => construireEtat([['vdi', lireBulletin('<html>Maintenance</html>')]], D, CORR),
    /aucune remontée lue/
  );
  const E = construireEtat([['vdi', lireBulletin(PAGE)]], D, CORR);
  assert.deepEqual(
    E.el.map(e => [e.n, e.st, e.ids]),
    [
      ['FUNIVAL', 'o', ['l:funival']],
      ['FACE', 'f', ['p:face de bellevarde']],
      ['OK bas', 'r', ['p:ok']],
      ["SENTIER D'ESSAI", 'h', []]
    ]
  );
});

test('relecture ESLint des scripts de tools/etat', () => {
  const dir = join(ROOT, 'tools', 'etat'),
    linter = new Linter();
  for (const f of readdirSync(dir).filter(f => f.endsWith('.mjs'))) {
    const msgs = linter.verify(readFileSync(join(dir, f), 'utf8'), {
      languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals.node },
      rules: { 'no-undef': 'error', 'no-unused-vars': 'error' }
    });
    assert.deepEqual(
      msgs.map(m => `${f}:${m.line} ${m.message}`),
      []
    );
  }
});
