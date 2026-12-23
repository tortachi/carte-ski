// Ouvertures des remontées et vent, sans navigateur : validation du fichier publié, priorité des sources,
// signalements, masque du calcul de trajet (petit réseau inventé puis vrai réseau : liaisons Tignes ↔ Val
// d'Isère, train violet), risque de vent, lecture du bulletin Lumiplan et fabrication du fichier publié.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readJSON, ROOT } from './aide.mjs';
import { FERMETURES, REMONTEES_EXPOSEES, REMONTEES_LIAISON } from '../js/base/constantes.js';
import { pistesSupposees } from '../js/logique/etat-pistes.js';
import { cle, nomSur } from '../js/base/outils.js';
import { corrigerAvecPlan } from '../js/base/plan-officiel.js';
import { heureFermeture, plusCourtChemin, retourPossible, TRAIN_VIOLET } from '../js/logique/itineraire.js';
import {
  ajouterSignalement,
  etatFrais,
  etatsRetenus,
  FRAIS_EN_LIGNE,
  FRAIS_HORS_LIGNE,
  lireSignalements,
  masqueRemontees,
  PENALITE_INCERTAINE,
  retirerSignalement,
  validerEtat
} from '../js/logique/ouvertures.js';
import { compacterReseau, noeudsVillage, reparerReseau } from '../js/logique/reseau.js';
import { masqueExposees, MARGE_VENT, risqueVent, SEUIL_FORT, SEUIL_MODERE } from '../js/logique/vent.js';
import { assembler } from '../tools/etat/assembler.mjs';
import { lireBulletin } from '../tools/etat/lumiplan.mjs';

const D = readJSON('data.json');
corrigerAvecPlan(D.pistes, D.lifts, D.pois);
const G = compacterReseau(reparerReseau(readJSON('graph.json'), D.pistes, D.lifts));
const IDS = new Set(D.lifts.map(l => l.id));
const MAINTENANT = Date.parse('2027-03-22T10:00:00+01:00');
const REGLAGES = { pace: 1, wait: 6, close: '16:45', link: '16:15', nobus: false };
const village = v => noeudsVillage(G, D.lifts, v);
const masque = (s, auto = null) =>
  masqueRemontees(
    D.lifts,
    etatsRetenus({ auto, sig: { jour: 'j', s }, essai: false, maintenantMs: MAINTENANT, enLigne: true })
  );
const fermer = ids => Object.fromEntries(ids.map(id => [id, { e: 'f', a: 600 }]));
const LIAISONS = D.lifts.filter(l => REMONTEES_LIAISON.has(cle(l.n))).map(l => l.id);
const chemin = (src, dst, dep, ouv, reglages = {}, opt = {}) =>
  plusCourtChemin(
    G,
    { pistes: D.pistes, remontees: D.lifts, reglages: { ...REGLAGES, ...reglages }, ouv },
    src,
    dst,
    dep,
    3,
    opt
  );
const remonteesPrises = R => new Set(R.path.filter(j => G.ty[j] === 1).map(j => D.lifts[G.rf[j]].id));
const etat = (remontees, genere = '2027-03-22T09:50:00+01:00') => ({
  v: 1,
  genere,
  sources: {
    tignes: { ok: true, lu: genere, n: Object.keys(remontees).length },
    val: { ok: false, erreur: 'pas de source' }
  },
  remontees
});

/* ---------- Fichier publié ---------- */
test('état publié : un fichier correct est accepté et recopié sans champ inconnu', () => {
  const r = validerEtat(
    { ...etat({ 'l:toviere': { e: 'f', nom: '<script>' }, 'l:tufs': { e: 'p', h: '09:15', fin: '16:30' } }), x: 1 },
    IDS,
    MAINTENANT
  );
  assert.ok(r.ok);
  assert.deepEqual(JSON.parse(JSON.stringify(r.etat.remontees)), {
    'l:toviere': { e: 'f' },
    'l:tufs': { e: 'p', h: '09:15', fin: '16:30' }
  });
  assert.equal('x' in r.etat, false);
});

test('état publié : la moindre anomalie fait refuser tout le fichier', () => {
  const bon = etat({ 'l:toviere': { e: 'f' } });
  const cas = {
    'pas un objet': [[], null, 'texte', 3],
    'format inconnu': [{ ...bon, v: 2 }],
    'date absente': [
      { ...bon, genere: 'demain' },
      { ...bon, genere: undefined }
    ],
    'date dans le futur': [{ ...bon, genere: '2027-03-22T10:11:00+01:00' }],
    'remontée inconnue': [
      etat({ 'l:inventee': { e: 'f' } }),
      JSON.parse('{"v":1,"genere":"2027-03-22T09:50:00+01:00","sources":{},"remontees":{"__proto__":{"e":"f"}}}')
    ],
    état: [etat({ 'l:toviere': { e: '<b>' } }), etat({ 'l:toviere': 'f' })],
    heure: [
      etat({ 'l:toviere': { e: 'p', h: '<img src=x onerror=alert(1)>' } }),
      etat({ 'l:toviere': { e: 'p', fin: '25:00' } })
    ],
    source: [
      { ...bon, sources: { tignes: { ok: 'oui' } } },
      { ...bon, sources: { val: { ok: false, erreur: 'x'.repeat(81) } } }
    ],
    'trop de remontées': [etat(Object.fromEntries([...Array(401)].map((_, i) => ['l:' + i, { e: 'o' }])))]
  };
  for (const [raison, l] of Object.entries(cas))
    for (const j of l) {
      const r = validerEtat(j, IDS, MAINTENANT);
      assert.equal(r.ok, false, raison);
      if (raison !== 'trop de remontées') assert.equal(r.raison, raison, JSON.stringify(j).slice(0, 80));
    }
});

test('état publié : une source au nom piégé reste une simple donnée', () => {
  const r = validerEtat({ ...etat({}), sources: { constructor: { ok: true } } }, IDS, MAINTENANT);
  assert.ok(r.ok);
  assert.equal(Object.getPrototypeOf(r.etat.sources), null);
});

test('fraîcheur : 45 min avec du réseau, 3 h sans', () => {
  const e = genereIlYa => etat({}, new Date(MAINTENANT - genereIlYa * 60e3).toISOString());
  assert.ok(etatFrais(e(FRAIS_EN_LIGNE - 1), MAINTENANT, true));
  assert.ok(!etatFrais(e(FRAIS_EN_LIGNE + 1), MAINTENANT, true));
  assert.ok(etatFrais(e(FRAIS_HORS_LIGNE - 1), MAINTENANT, false));
  assert.ok(!etatFrais(e(FRAIS_HORS_LIGNE + 1), MAINTENANT, false));
  assert.ok(!etatFrais(null, MAINTENANT, true));
});

/* ---------- Priorité des sources et signalements ---------- */
test('priorité : mon signalement, puis l’état publié récent, puis rien ; état publié ignoré en mode essai', () => {
  const auto = etat({ 'l:toviere': { e: 'f' }, 'l:tufs': { e: 'p', h: '09:15', fin: '16:30' } });
  const sig = { jour: '2027-03-22', s: { 'l:toviere': { e: 'o', a: 600 } } };
  const p = { auto, sig, essai: false, maintenantMs: MAINTENANT, enLigne: true };
  const m = etatsRetenus(p);
  assert.deepEqual(m.get('l:toviere'), { e: 'o', source: 'sig' });
  assert.deepEqual(m.get('l:tufs'), { e: 'p', h: '09:15', fin: '16:30', source: 'auto' });
  // trop ancien : seul le signalement compte
  assert.deepEqual([...etatsRetenus({ ...p, maintenantMs: MAINTENANT + 2 * 3600e3 }).keys()], ['l:toviere']);
  // mode essai : l'état réel (un autre jour) n'est jamais utilisé
  assert.deepEqual([...etatsRetenus({ ...p, essai: true }).keys()], ['l:toviere']);
  assert.equal(etatsRetenus({ ...p, sig: { jour: 'j', s: {} }, essai: true }).size, 0);
});

test('signalements : oubliés le lendemain, entrées invalides ignorées, objets jamais modifiés', () => {
  const s = ajouterSignalement(lireSignalements(null, '2027-03-22', IDS), '2027-03-22', 'l:toviere', 'f', 612.7);
  assert.deepEqual(s, { jour: '2027-03-22', s: { 'l:toviere': { e: 'f', a: 612 } } });
  assert.deepEqual(lireSignalements(s, '2027-03-23', IDS).s, {});
  assert.deepEqual(
    lireSignalements(
      {
        jour: '2027-03-22',
        s: { 'l:toviere': { e: 'x', a: 1 }, 'l:x': { e: 'f', a: 1 }, 'l:tufs': { e: 'f', a: 2000 } }
      },
      '2027-03-22',
      IDS
    ).s,
    {}
  );
  const s2 = retirerSignalement(s, 'l:toviere');
  assert.deepEqual(s2.s, {});
  assert.ok(s.s['l:toviere'], 'l’ancien objet reste intact (annulation possible)');
  // un nouveau jour repart de zéro
  assert.deepEqual(Object.keys(ajouterSignalement(s, '2027-03-23', 'l:tufs', 'o', 600).s), ['l:tufs']);
});

test('masque : f, s et x ferment ; heures publiées ; ? et « retardée » sans heure sont douteux', () => {
  const auto = etat({
    'l:toviere': { e: 'f' },
    'l:tufs': { e: 's' },
    'l:fresse': { e: 'x' },
    'l:tommeuses': { e: 'p', h: '09:30', fin: '16:00' },
    'l:borsat': { e: 'r' },
    'l:vanoise': { e: '?' },
    'l:lanches': { e: 'r', h: '10:00' }
  });
  const M = masqueRemontees(
    D.lifts,
    etatsRetenus({
      auto,
      sig: { jour: 'j', s: { 'l:lanches': { e: 'o', a: 0 } } },
      essai: false,
      maintenantMs: MAINTENANT,
      enLigne: true
    })
  );
  const i = id => D.lifts.findIndex(l => l.id === id);
  assert.deepEqual(
    ['l:toviere', 'l:tufs', 'l:fresse', 'l:tommeuses'].map(id => M.fermee[i(id)]),
    [1, 1, 1, 0]
  );
  assert.equal(M.debut[i('l:tommeuses')], 570);
  assert.equal(M.fin[i('l:tommeuses')], 960);
  assert.equal(M.incertaine[i('l:borsat')], 1);
  assert.equal(M.incertaine[i('l:vanoise')], 1);
  // signalée ouverte : plus de retard ni de doute
  assert.equal(M.debut[i('l:lanches')], -1);
  assert.equal(M.incertaine[i('l:lanches')], 0);
});

/* ---------- Calcul de trajet : petit réseau, réponses exactes ---------- */
// 0 →(rouge 1 000 m)→ 3, ou 0 →(bleue 500 m)→ 1 →(télésiège 300 m, 5 m/s)→ 2 →(bleue 500 m)→ 3.
// Au niveau bleu, le télésiège est obligatoire : 90 s + (60 s + 6 min d'attente) + 90 s = 600 s.
const petit = () =>
  compacterReseau({
    n: [0, 0, 1, 0, 2, 0, 3, 0],
    z: [2000, 1900, 2200, 1800],
    e: [0, 3, 0, 0, 1000, 0, 1, 0, 1, 500, 1, 2, 1, 0, 300, 2, 3, 0, 1, 500],
    stitched: 0,
    joins: 0
  });
const PETIT = {
  pistes: [
    { c: 'r', n: 'Rouge' },
    { c: 'b', n: 'Bleue' }
  ],
  remontees: [{ id: 'l:test', n: 'Télésiège test', t: 'Télésiège', v: 5 }],
  reglages: REGLAGES
};
const M1 = champs => ({
  fermee: new Uint8Array(1),
  debut: new Int16Array(1).fill(-1),
  fin: new Int16Array(1).fill(-1),
  incertaine: new Uint8Array(1),
  ...champs
});
const tPetit = (ouv, dep = 600, opt) => {
  const r = plusCourtChemin(petit(), { ...PETIT, ouv }, [0], [3], dep, 1, opt);
  return r && Math.round(r.t);
};

test('trajet (petit réseau) : sans information, rien ne change', () => {
  assert.equal(tPetit(null), 600);
  assert.equal(tPetit(M1()), 600);
});
test('trajet (petit réseau) : remontée fermée, ouverture tardive, fermeture avancée, état douteux', () => {
  assert.equal(tPetit(M1({ fermee: Uint8Array.of(1) })), null);
  // arrivée au télésiège à 10:01:30 (90 s de piste) : 58 min 30 s d'attente en plus
  assert.equal(tPetit(M1({ debut: Int16Array.of(660) })), 600 + 3600 - 90, 'attend l’ouverture de 11:00');
  assert.equal(tPetit(M1({ debut: Int16Array.of(500) })), 600, 'déjà ouverte');
  assert.equal(tPetit(M1({ fin: Int16Array.of(601) })), null, 'fermée avant d’y arriver');
  assert.equal(tPetit(M1({ fin: Int16Array.of(620) })), 600);
  assert.equal(tPetit(M1({ incertaine: Uint8Array.of(1) })), 600 + PENALITE_INCERTAINE);
});
test('trajet (petit réseau) : scénario vent, la remontée exposée ne se prend plus après l’heure dite', () => {
  const exposees = Uint8Array.of(1);
  assert.equal(tPetit(null, 600, { vent: { des: 590, exposees } }), null);
  assert.equal(tPetit(null, 600, { vent: { des: 700, exposees } }), 600);
  assert.equal(tPetit(null, 600, { vent: { des: 590, exposees: Uint8Array.of(0) } }), 600);
});

test('heure de fermeture : réglages, heure de la saison, et état du jour qui la remplace', () => {
  const tov = D.lifts.find(l => l.id === 'l:toviere'),
    borsat = D.lifts.find(l => cle(l.n) === 'borsat'),
    ST = { link: '16:30', close: '16:45' };
  assert.equal(heureFermeture(tov, ST), 990, 'sans état : 16:30, page officielle du 23 décembre');
  assert.equal(heureFermeture(tov, ST, 960), 960, 'état du jour plus tardif : il remplace l’heure de la saison');
  assert.equal(heureFermeture(tov, ST, 1000), 990, 'jamais après l’heure des réglages');
  assert.equal(heureFermeture(tov, { ...ST, link: '15:00' }), 900, 'réglage plus tôt : prioritaire');
  assert.equal(heureFermeture(borsat, ST), 990, 'remontée sans heure propre : réglages');
});

/* ---------- Calcul de trajet : vrai réseau ---------- */
test('Tovière sans état en direct : plus de montée après 15:30', () => {
  const [bas, haut] = G.lift[D.lifts.findIndex(l => l.id === 'l:toviere')];
  const prise = dep => {
    const R = chemin([bas], [haut], dep, null);
    return !!R && remonteesPrises(R).has('l:toviere');
  };
  assert.ok(prise(960));
  assert.ok(!prise(991));
});
test('Tovière à pied : dernier accès à 15:30, une heure avant les skieurs', () => {
  const [bas, haut] = G.lift[D.lifts.findIndex(l => l.id === 'l:toviere')];
  const prise = (dep, mode) => {
    const R = chemin([bas], [haut], dep, null, { mode, nobus: true });
    return !!R && remonteesPrises(R).has('l:toviere');
  };
  assert.ok(prise(900, 'pieton'), '15:00 à pied');
  assert.ok(!prise(931, 'pieton'), '15:31 à pied');
  assert.ok(prise(931, 'ski'), '15:31 à skis');
});
test('état des pistes : une remontée masquée ne garde pas la Grande Motte ouverte', () => {
  const ouvertes = (minutes, masquees) =>
    pistesSupposees(
      G,
      D.lifts.map(l => l.id),
      minutes,
      { ouverture: 525, fermeture: 1005, fermetures: FERMETURES, masquees }
    );
  const glacier = D.pistes.findIndex(p => p.id === 'p:glacier#2'),
    cairn = D.pistes.findIndex(p => p.n === 'Cairn'),
    masquees = new Set(D.lifts.filter(l => l.hide).map(l => l.id));
  assert.ok(masquees.size > 0);
  assert.ok(ouvertes(720, masquees).has(glacier) && ouvertes(720, masquees).has(cairn), 'midi');
  assert.ok(!ouvertes(935, masquees).has(glacier), 'Glacier après 15:30');
  assert.ok(!ouvertes(980, masquees).has(cairn), 'Cairn après 16:15 (dernier accès par les Lanches)');
  assert.ok(ouvertes(980).has(cairn), 'sans les écarter, elle paraîtrait encore ouverte');
});
test('liaisons : Tufs et Tovière fermées, Val Claret → La Daille passe par une autre liaison', () => {
  const R0 = chemin(village('claret'), village('daille'), 600, null);
  const R = chemin(village('claret'), village('daille'), 600, masque(fermer(['l:tufs', 'l:toviere'])));
  assert.ok(R0 && R);
  assert.ok(!remonteesPrises(R).has('l:tufs') && !remonteesPrises(R).has('l:toviere'));
  assert.ok(R.t >= R0.t, 'jamais plus rapide qu’avant les fermetures');
});

test('liaisons toutes fermées : à skis seulement, plus de passage ; sinon train violet ou navette', () => {
  const M = masque(fermer(LIAISONS));
  assert.equal(LIAISONS.length, 5);
  assert.equal(chemin(village('daille'), village('lac'), 600, M, { nobus: true }), null);
  const R = chemin(village('daille'), village('lac'), 600, M);
  assert.ok(R && R.path.some(j => G.ty[j] === 6), 'train violet pris');
  // retour à skis de La Daille vers Le Lac : possible normalement, plus sans liaison
  const dst = village('lac'),
    src = village('daille')[0];
  assert.equal(
    retourPossible(G, { pistes: D.pistes, remontees: D.lifts, reglages: { ...REGLAGES, nobus: true } }, 3, dst)[src],
    1
  );
  assert.equal(
    retourPossible(G, { pistes: D.pistes, remontees: D.lifts, reglages: { ...REGLAGES, nobus: true }, ouv: M }, 3, dst)[
      src
    ],
    0
  );
});

test('train violet : horaires de js/base/saison.js respectés, plus de train après le dernier', () => {
  const M = masque(fermer(LIAISONS));
  const dernierVersTignes = Math.max(...TRAIN_VIOLET[1]),
    dernierVersVal = Math.max(...TRAIN_VIOLET[0]);
  const vt = d => chemin(village('val'), village('1800'), d, M),
    vv = d => chemin(village('1800'), village('val'), d, M);
  const R = vt(dernierVersTignes - 20);
  assert.ok(R && R.path.some(j => G.ty[j] === 6));
  // on attend le train : arrivée après son départ
  assert.ok(R.dep + R.t / 60 > dernierVersTignes);
  assert.equal(vt(dernierVersTignes), null, 'le dernier train vers Tignes est parti');
  assert.ok(vv(dernierVersVal - 30));
  assert.equal(vv(dernierVersVal), null, 'le dernier train vers Val d’Isère est parti');
});

/* ---------- Vent ---------- */
test('vent : seuils, marge, créneau en cours compris, prévision trop vieille ignorée', () => {
  const r = v => () => v;
  assert.deepEqual(risqueVent(r(SEUIL_MODERE - 1), 600, 10), { niveau: 0 });
  assert.equal(risqueVent(r(SEUIL_MODERE), 600, 10).niveau, 1);
  assert.equal(risqueVent(r(SEUIL_FORT - 1), 600, 10).niveau, 1);
  assert.deepEqual(
    risqueVent(h => (h >= 14 ? SEUIL_FORT : 20), 600, 10),
    {
      niveau: 2,
      heure: 840,
      rafale: SEUIL_FORT,
      des: 840 - MARGE_VENT
    }
  );
  // à 14 h 20, le créneau de 14 h compte encore ; à 15 h, il est passé
  assert.equal(risqueVent(h => (h === 14 ? 70 : 20), 860, 10).niveau, 2);
  assert.equal(risqueVent(h => (h === 14 ? 70 : 20), 900, 10).niveau, 0);
  assert.equal(risqueVent(r(90), 600, 300).niveau, 2, 'prévision du matin encore utile');
  assert.equal(risqueVent(r(90), 600, 24 * 60 + 1).niveau, 0, 'prévision de plus d’un jour');
  assert.equal(risqueVent(r(null), 600, 10).niveau, 0, 'valeurs manquantes');
  const m = masqueExposees(D.lifts, REMONTEES_EXPOSEES, cle);
  assert.equal(
    m.reduce((a, b) => a + b, 0),
    REMONTEES_EXPOSEES.size
  );
});

/* ---------- Bulletin Lumiplan et fichier publié ---------- */
const EXEMPLE = readFileSync(join(ROOT, 'tools/etat/exemples/lumiplan-tignes.html'), 'utf8');
const TABLE = readJSON('tools/etat/correspondance.json');

test('Lumiplan : remontées seulement, état et heures lus ; morceaux douteux ignorés', () => {
  const L = lireBulletin(EXEMPLE);
  assert.ok(L.length >= 20);
  assert.ok(L.every(l => /^[ofprsx]$/.test(l.e) && !/SKIING/.test(l.type)));
  assert.deepEqual(
    L.find(l => l.nom === 'TC DE TOVIERE'),
    {
      nom: 'TC DE TOVIERE',
      type: 'GONDOLA',
      e: 'p',
      h: '09:00',
      fin: '16:30'
    }
  );
  const piege =
    '<div class="POI_info"><img src="type/GONDOLA.svg" class="img_type"><span class="nom">A&#99999999;B &egrave;</span>' +
    '<div class="heure"><span>9h</span><span>99:99</span></div><img src="etats/lp_runway_trail_closed.svg"></div>' +
    '<div class="POI_info"><img src="type/GONDOLA.svg" class="img_type"><span class="nom">Sans état</span></div>';
  assert.deepEqual(lireBulletin(piege), [{ nom: 'AB è', type: 'GONDOLA', e: 'f' }]);
  assert.deepEqual(lireBulletin(null), []);
});

test('fichier publié : correspondance complète, doublon le plus restrictif, « ? » pour une absente', () => {
  for (const [src, t] of Object.entries(TABLE))
    if (src[0] !== '_') for (const id of Object.values(t)) assert.ok(id === null || IDS.has(id), `${src} → ${id}`);
  const page =
    EXEMPLE +
    '<div class="POI_info"><img src="type/GONDOLA.svg" class="img_type"><span class="nom">TC Tovière</span>' +
    '<div class="heure"><span>09:00</span><span>15:30</span></div><img src="etats/lp_runway_trail_closed.svg"></div>';
  const { etat: e, inconnus } = assembler({ tignes: page, val: null }, TABLE, new Date(MAINTENANT));
  assert.deepEqual(e.remontees['l:toviere'], { e: 'f', h: '09:00', fin: '15:30' });
  // une remontée de la table absente de l'extrait (réduit) est publiée « inconnue »
  const vus = new Set(lireBulletin(EXEMPLE).map(l => TABLE.tignes[l.nom]));
  const absente = Object.values(TABLE.tignes).find(id => id && !vus.has(id));
  if (absente) assert.deepEqual(e.remontees[absente], { e: '?' });
  assert.deepEqual(e.sources.val, { ok: false, erreur: 'pas de source' });
  assert.deepEqual(inconnus, []);
  assert.ok(validerEtat(e, IDS, MAINTENANT).ok, 'accepté par le téléphone');
});

test('fichier publié : une source en panne ou illisible ne publie rien de faux', () => {
  const { etat: e } = assembler(
    { tignes: new Error('HTTP 503'), val: '<html>Bulletin indisponible</html>' },
    TABLE,
    new Date()
  );
  assert.deepEqual(e.remontees, {});
  assert.deepEqual(e.sources.tignes, { ok: false, erreur: 'HTTP 503' });
  assert.equal(e.sources.val.ok, false);
  const { inconnus } = assembler(
    {
      tignes:
        '<div class="POI_info"><img src="type/GONDOLA.svg" class="img_type"><span class="nom">TC NOUVELLE</span><img src="etats/lp_runway_trail_opened.svg"></div>'
    },
    TABLE,
    new Date()
  );
  assert.deepEqual(inconnus, ['tignes : TC NOUVELLE']);
});

test('fichier publié : bulletin tronqué (page changée), la source est écartée au lieu de tout marquer « ? »', () => {
  const blocs = EXEMPLE.split('<div class="POI_info"');
  // en-tête et 3 remontées seulement sur la vingtaine suivie
  const tronque = blocs.slice(0, 4).join('<div class="POI_info"');
  const { etat: e } = assembler({ tignes: tronque, val: null }, TABLE, new Date(MAINTENANT));
  assert.equal(e.sources.tignes.ok, false);
  assert.match(e.sources.tignes.erreur, /^bulletin incomplet \(\d+\/\d+\)$/);
  assert.deepEqual(e.remontees, {});
});

/* ---------- Noms reçus par lien ou saisis ---------- */
test('noms : contrôles et inversions du sens d’écriture retirés, 40 caractères, valeur par défaut', () => {
  assert.equal(nomSur('Ca\u202Ebanab\u202C  <b>x</b>\n', 40, 'P'), 'Cabanab <b>x</b>');
  assert.equal(nomSur('\u200b\u2066 \u0007', 40, 'Rendez-vous'), 'Rendez-vous');
  assert.equal(nomSur(null, 40, 'Point'), 'Point');
  assert.equal([...nomSur('🎿'.repeat(50), 40, '')].length, 40);
});
