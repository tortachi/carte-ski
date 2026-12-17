/*
 * État des pistes du jour : remontées et pistes ouvertes ou fermées, horaires des remontées, d'après les bulletins
 * Lumiplan de Val d'Isère et de Tignes. La tâche GitHub « État des pistes » les relève et les rapproche de la
 * carte (tools/etat) ; on lit ici son résultat (SAISON.etatPistes), gardé sur le téléphone pour le hors ligne.
 *
 * Le calcul de trajet (dijkstra, js/06-trajet.js) s'en sert seulement si le bulletin est celui d'aujourd'hui et
 * pendant la journée de ski : la veille au soir, l'état du jour ne dit rien de demain.
 *   - remontée fermée, hors période ou en attente : évitée ; ouverte, prévue ou retardée : prise, à ses horaires ;
 *   - piste fermée : évitée (une piste coupée en « bas » et « haut » dans le bulletin reste permise si une partie
 *     est ouverte : on ne sait pas laquelle correspond à quel tronçon de la carte).
 * Une remontée ou une piste absente du bulletin garde les règles habituelles (heures de Séjour › Réglages).
 */
import { SAISON } from './00-saison.js';
import { HOSTED, dayOf, fmt, load, logErr, nowMin, obj, save, toMin } from './01-outils.js';
import { LI, PI, ST } from './04-etat.js';

const KEY = 'tvi3.etatp';
const ETATS = {
  o: 'ouverte',
  f: 'fermée',
  p: 'ouverture prévue',
  r: 'ouverture retardée',
  a: 'en attente',
  h: 'fermée pour la saison'
};
const FERME = new Set(['f', 'h', 'a']);
const etatOK = e =>
  !!e &&
  typeof e.t === 'string' &&
  !!e.st &&
  typeof e.st === 'object' &&
  Array.isArray(e.el) &&
  e.el.every(x => x && typeof x.n === 'string' && Array.isArray(x.ids));
export let EP = obj(load(KEY, null));
if (!etatOK(EP)) EP = null;

let IX = null; // index par remontée et par piste, recalculé quand EP change
function index() {
  if (IX && IX.ep === EP) return IX;
  const li = new Map(LI.map((l, i) => [l.id, i])),
    pi = new Map(PI.map((p, i) => [p.id, i]));
  const L = new Array(LI.length).fill(null),
    P = new Array(PI.length).fill(null),
    jour = dayOf(),
    actives = new Set(Object.keys(EP.st).filter(s => String((EP.st[s] || {}).maj || '').slice(0, 10) === jour));
  for (const e of EP.el) {
    if (!actives.has(e.s)) continue;
    for (const id of e.ids) {
      const T = li.has(id) ? L : pi.has(id) ? P : null;
      if (!T) continue;
      const i = li.has(id) ? li.get(id) : pi.get(id);
      (T[i] = T[i] || []).push(e);
    }
  }
  // remontée : x = fermée ; o, c = horaires du bulletin (minutes) ; st = état ; e = élément du bulletin
  const lift = L.map(es => {
    if (!es) return null;
    const ok = es.filter(e => !FERME.has(e.st));
    if (!ok.length) return { x: 1, st: es[0].st, e: es[0] };
    const e = ok.find(x => x.h) || ok[0],
      o = e.h ? toMin(e.h[0]) : null,
      c = e.h ? toMin(e.h[1]) : null;
    return { x: 0, st: e.st, e, o, c: o !== null && c !== null && c > o ? c : null };
  });
  const piste = P.map(es => (es ? { x: es.every(e => FERME.has(e.st)) ? 1 : 0, st: es[0].st, e: es[0] } : null));
  IX = { ep: EP, actives, lift, piste, jour };
  return IX;
}
// État du jour pour le calcul de trajet, ou null : pas de bulletin d'aujourd'hui, ou soirée (on prépare demain)
export function etatJour() {
  if (!EP || !LI.length) return null;
  if (nowMin() > toMin(ST.close) + 60) return null;
  const X = index();
  if (X.jour !== dayOf()) {
    IX = null; // minuit passé : on refait l'index du nouveau jour
    return etatJour();
  }
  return X.actives.size ? X : null;
}
// signature pour les calculs gardés en mémoire (heure limite de retour, dernière descente)
export const etatSig = () => {
  const X = etatJour();
  return X ? X.jour + '|' + EP.t : '';
};
// heure de mise à jour des bulletins utilisés, pour l'affichage : « 08:40 » ou « 08:40 et 08:42 »
export function etatHeure() {
  const X = etatJour();
  if (!X) return '';
  return [...new Set([...X.actives].map(s => EP.st[s].maj.slice(11, 16)))].join(' et ');
}
// Ligne d'état pour la fiche d'une remontée ou d'une piste (texte, et classe ok / ko / pr)
export function etatFiche(it) {
  const X = etatJour();
  if (!X) return null;
  const i = it.k === 'l' ? LI.findIndex(l => l.id === it.id) : PI.findIndex(p => p.id === it.id);
  const s = i < 0 ? null : it.k === 'l' ? X.lift[i] : X.piste[i];
  if (!s) return null;
  const h = it.k === 'l' && !s.x && s.o !== null && s.c !== null ? ` · ${fmt(s.o)} – ${fmt(s.c)}` : '';
  return {
    txt: `Aujourd'hui : ${ETATS[s.st] || 'état inconnu'}${h}`,
    cls: s.x ? 'ko' : s.st === 'o' ? 'ok' : 'pr',
    hor: !!h, // horaires du bulletin, suivis par le calcul de trajet
    src: `bulletin des pistes de ${etatHeure()}`
  };
}
// Remontées retardées sur un trajet (indices LI), pour prévenir
export function etatRetards(G, path) {
  const X = etatJour();
  if (!X) return [];
  const out = new Set();
  for (const j of path)
    if (G.ty[j] === 1 || G.ty[j] === 3) {
      const s = X.lift[G.rf[j]];
      if (s && !s.x && s.st === 'r') out.add(LI[G.rf[j]].n);
    }
  return [...out];
}
// Remontées et pistes fermées aujourd'hui sur un trajet calculé sans le bulletin (pour expliquer un échec)
export function etatFermes(G, path) {
  const X = etatJour();
  if (!X) return [];
  const out = new Set();
  for (const j of path) {
    const t = G.ty[j],
      r = G.rf[j];
    if ((t === 1 || t === 3) && X.lift[r] && X.lift[r].x) out.add(LI[r].n);
    if ((t === 0 || t === 5) && X.piste[r] && X.piste[r].x) out.add('piste ' + (PI[r].n || 'sans nom'));
  }
  return [...out];
}

/* ----- Chargement : au démarrage, au retour dans l'appli et toutes les 10 minutes, si le réseau le permet ----- */
let busy = false,
  lastTry = 0;
const ecouteurs = [];
export const onEtat = f => ecouteurs.push(f);
export async function etatFetch(force) {
  if (!HOSTED || !SAISON.etatPistes || busy || !navigator.onLine) return;
  if (!force && Date.now() - lastTry < 9 * 60e3) return;
  busy = true;
  lastTry = Date.now();
  const ab = new AbortController(),
    to = setTimeout(() => ab.abort(), 12000);
  try {
    const r = await fetch(SAISON.etatPistes, { cache: 'no-store', signal: ab.signal });
    if (!r.ok) return; // pas encore publié (404 avant le premier passage de la tâche) ou serveur indisponible
    const e = await r.json();
    if (!etatOK(e)) throw new SyntaxError('format inattendu');
    if (!EP || e.t !== EP.t) {
      setEP(e);
      save(KEY, e, true);
      ecouteurs.forEach(f => f());
    }
  } catch (e) {
    // réseau absent ou lent (TypeError, AbortError) : l'état gardé reste utilisé, s'il est du jour ;
    // seul un fichier illisible est noté dans le journal des erreurs
    if (e.name !== 'TypeError' && e.name !== 'AbortError') logErr('État des pistes : ' + e.message, 'etatFetch');
  } finally {
    clearTimeout(to);
    busy = false;
  }
}
if (typeof document !== 'undefined') {
  setTimeout(() => etatFetch(true), 1500);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') etatFetch();
  });
  window.addEventListener('online', () => etatFetch(true));
  setInterval(() => {
    if (document.visibilityState === 'visible') etatFetch();
  }, 10 * 60e3);
}

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setEP = v => {
  EP = v;
  IX = null;
};
