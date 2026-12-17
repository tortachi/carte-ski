// Outil « npm run horaires » (tools/horaires.mjs) : lecture du bulletin, rapprochement avec data.json,
// réécriture de saison.js et fichier d'état du jour, sur un bulletin inventé (sans réseau).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dateDuBulletin,
  ecrireBloc,
  etatDirect,
  horairesDu,
  lireBulletin,
  rapprocher,
  rapprocherPistes,
  simplifier
} from '../tools/horaires.mjs';

const poi = (type, nom, debut, fin, etat = 'opened', damee = false) =>
  `<div class="POI_info"><div class="poi_type_picto"><img src="image/type/${type}.svg"></div><div class="poi_content">` +
  `<div class="nom_heure"><span class="nom">${nom}</span><div class="heure"><span>${debut}</span>` +
  `<span>${fin} </span></div></div></div><div class="picto"><img src="image/etats/lp_runway_trail_${etat}.svg">` +
  `${damee ? '<img src="image/damage/groomed.svg">' : ''}</div></div>`;
const BULLETIN =
  '<p>Mis à jour le 17/12/2026 à 08:45</p><h2 class="bloc_title_text">TOVIERE</h2>' +
  poi('GONDOLA', 'TC DE TOVIERE', '09:00', '16:30') +
  poi('DETACHABLE_CHAIRLIFT', 'TSD  DES TUFS', '09:00', '16:20', 'closed') +
  poi('DOWNHILL_SKIING_BLUE', 'HENRI', '09:00', '16:30', 'opened', true) +
  poi('DOWNHILL_SKIING_BLACK', 'PISTE INCONNUE', '09:00', '16:30', 'closed') +
  poi('SURFACE_LIFT', 'TK INCONNU', '09:00', '16:00', 'on_hold') +
  '<h2 class="bloc_title_text">REMONTEES PIETONS</h2>' +
  poi('GONDOLA', 'TC Tovière', '09:00', '15:30');

test('horaires : lecture du bulletin (remontées et pistes, secteur, état, damage)', () => {
  const b = lireBulletin(BULLETIN, 'tignes');
  assert.deepEqual(
    b.map(x => [x.secteur, x.sorte, x.nom, x.couleur, x.fermeture, x.etat, x.damee]),
    [
      ['TOVIERE', 'r', 'TC DE TOVIERE', '', '16:30', 'o', false],
      ['TOVIERE', 'r', 'TSD  DES TUFS', '', '16:20', 'f', false],
      ['TOVIERE', 'p', 'HENRI', 'b', '16:30', 'o', true],
      ['TOVIERE', 'p', 'PISTE INCONNUE', 'n', '16:30', 'f', false],
      ['TOVIERE', 'r', 'TK INCONNU', '', '16:00', 's', false],
      ['REMONTEES PIETONS', 'r', 'TC Tovière', '', '15:30', 'o', false]
    ]
  );
  assert.equal(dateDuBulletin(BULLETIN), '2026-12-17 08:45');
});

test('horaires : rapprochement avec les noms de data.json, horaires piétons ignorés', () => {
  assert.equal(simplifier('TKD1 Col du Palet'), simplifier('TK DU COL DU PALET'));
  const b = lireBulletin(BULLETIN, 'tignes'),
    remontees = [{ n: 'Tovière' }, { n: 'Tufs' }];
  assert.equal(rapprocher(b, remontees).cibles.size, 2);
  const { horaires, inconnues } = horairesDu(b, remontees);
  assert.deepEqual(horaires, { toviere: ['09:00', '16:30'], tufs: ['09:00', '16:20'] });
  assert.deepEqual(inconnues, ['tignes : TK INCONNU']);
});

test('horaires : pistes rapprochées par nom et couleur (une noire peut être une naturide)', () => {
  const b = lireBulletin(BULLETIN, 'tignes');
  const pistes = [
    { id: 'p:henri', n: 'Henri', c: 'b' },
    { id: 'p:henri2', n: 'Henri', c: 'r' },
    { id: 'p:inconnue', n: 'Piste inconnue', c: 'f' }
  ];
  const { cibles, inconnues } = rapprocherPistes(b, pistes);
  assert.deepEqual(
    [...cibles.values()].map(ids => ids.join()),
    ['p:henri', 'p:inconnue']
  );
  assert.deepEqual(inconnues, []);
});

test('horaires : état du jour au format lu par l’appli', () => {
  const D = JSON.parse(readFileSync(new URL('../data.json', import.meta.url), 'utf8'));
  const { E } = etatDirect({ tignes: BULLETIN, 'val-d-isere': '' }, D, new Date('2026-12-17T08:00:00Z'));
  assert.equal(E.v, 1);
  assert.deepEqual(E.maj, { tignes: '2026-12-17 08:45', 'val-d-isere': '' });
  assert.deepEqual(E.r.toviere, ['o', '09:00', '16:30', 'tignes']);
  assert.deepEqual(E.r.tufs, ['f', '09:00', '16:20', 'tignes']);
  const henri = D.pistes.filter(p => p.n === 'Henri' && p.c === 'b').map(p => p.id);
  assert.ok(henri.length);
  for (const id of henri) assert.deepEqual(E.p[id], ['o', 1, 'tignes']);
});

test('horaires : seul le bloc entre les repères de saison.js est réécrit', () => {
  const src = 'a: 1,\n  // horaires:debut\n  horaires: {},\n  // horaires:fin\n  b: 2\n';
  const out = ecrireBloc(src, { tufs: ['09:00', '16:20'], "vallon de l'iseran": ['09:15', '16:15'] }, '17/12/2026');
  assert.match(out, /^a: 1,\n {2}\/\/ horaires:debut\n/);
  assert.match(out, /tufs: \['09:00', '16:20'\],\n {4}'vallon de l\\'iseran': \['09:15', '16:15'\]\n {2}},/);
  assert.match(out, /\/\/ horaires:fin\n {2}b: 2\n$/);
  assert.throws(() => ecrireBloc('rien', {}, ''));
});
