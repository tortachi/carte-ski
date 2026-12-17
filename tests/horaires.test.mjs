// Outil « npm run horaires » (tools/horaires.mjs) : lecture du bulletin, rapprochement avec data.json et
// réécriture de saison.js, sur un bulletin inventé (sans réseau).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ecrireBloc, lireBulletin, rapprocher, simplifier } from '../tools/horaires.mjs';

const poi = (type, nom, debut, fin) =>
  `<div class="POI_info"><div class="poi_type_picto"><img src="image/type/${type}.svg"></div><div class="poi_content">` +
  `<div class="nom_heure"><span class="nom">${nom}</span><div class="heure"><span>${debut}</span>` +
  `<span>${fin} </span></div></div></div><div class="picto"><img src="image/etats/x.svg"></div></div>`;
const BULLETIN =
  '<h2 class="bloc_title_text">TOVIERE</h2>' +
  poi('GONDOLA', 'TC DE TOVIERE', '09:00', '16:30') +
  poi('DETACHABLE_CHAIRLIFT', 'TSD  DES TUFS', '09:00', '16:20') +
  poi('DOWNHILL_SKIING_BLUE', 'HENRI', '09:00', '16:30') +
  poi('SURFACE_LIFT', 'TK INCONNU', '09:00', '16:00') +
  '<h2 class="bloc_title_text">REMONTEES PIETONS</h2>' +
  poi('GONDOLA', 'TC Tovière', '09:00', '15:30');

test('horaires : lecture du bulletin (remontées seulement, avec leur secteur)', () => {
  const b = lireBulletin(BULLETIN, 'tignes');
  assert.deepEqual(
    b.map(x => [x.secteur, x.nom, x.fermeture]),
    [
      ['TOVIERE', 'TC DE TOVIERE', '16:30'],
      ['TOVIERE', 'TSD  DES TUFS', '16:20'],
      ['TOVIERE', 'TK INCONNU', '16:00'],
      ['REMONTEES PIETONS', 'TC Tovière', '15:30']
    ]
  );
});

test('horaires : rapprochement avec les noms de data.json, horaires piétons ignorés', () => {
  assert.equal(simplifier('TKD1 Col du Palet'), simplifier('TK DU COL DU PALET'));
  const { fermetures, inconnues } = rapprocher(lireBulletin(BULLETIN, 'tignes'), [{ n: 'Tovière' }, { n: 'Tufs' }]);
  assert.deepEqual(fermetures, { toviere: '16:30', tufs: '16:20' });
  assert.deepEqual(inconnues, ['tignes : TK INCONNU']);
});

test('horaires : seul le bloc entre les repères de saison.js est réécrit', () => {
  const src = 'a: 1,\n  // horaires:debut\n  fermetures: {},\n  // horaires:fin\n  b: 2\n';
  const out = ecrireBloc(src, { tufs: '16:20', "vallon de l'iseran": '16:15' }, '17/12/2026');
  assert.match(out, /^a: 1,\n {2}\/\/ horaires:debut\n/);
  assert.match(out, /tufs: '16:20',\n {4}'vallon de l\\'iseran': '16:15'\n {2}},/);
  assert.match(out, /\/\/ horaires:fin\n {2}b: 2\n$/);
  assert.throws(() => ecrireBloc('rien', {}, ''));
});
