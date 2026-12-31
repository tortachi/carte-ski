// @ts-check
/*
 * Calcul d'itinéraire (Dijkstra), sans affichage ni état global : tout ce qu'il utilise est passé en
 * paramètre, dont donnees = { pistes, remontees, reglages } (en pratique PISTES, REMONTEES et REGLAGES de js/etat.js).
 * Il se teste directement dans Node (tests/logique.test.mjs). Le réseau G vient de js/logique/reseau.js.
 *
 * Dijkstra cherche le trajet le plus rapide à partir d'une heure de départ : le coût d'une arête dépend de
 * l'heure à laquelle on y arrive (attente, ouverture et fermeture des remontées, horaires des navettes et du
 * train), du niveau (pistes trop difficiles ignorées) et du rythme du skieur.
 */
import {
  FERMETURES,
  FERMETURES_PIETONS,
  FIN_NAVETTES,
  OUVERTURE,
  rangPiste,
  REMONTEES_LIAISON
} from '../base/constantes.js';
import { cle, enMinutes } from '../base/outils.js';
import { SAISON } from '../base/saison.js';
import { estPlat, poids } from './gouts.js';
import { PENALITE_INCERTAINE } from './ouvertures.js';
/**
 * Piste de data.json (seuls les champs utiles au calcul sont décrits).
 * @typedef {object} Piste
 * @property {string} id identifiant, ex. « p:chardons »
 * @property {string} n nom
 * @property {'v'|'b'|'r'|'n'|'f'|'h'} c couleur : verte, bleue, rouge, noire, naturide, hors-piste
 * @property {number} L longueur en mètres
 * @property {string} [sun] ensoleillement, un chiffre par demi-heure de 8 h à 18 h
 * @property {boolean} [nat] noire non damée d'après le plan officiel
 */
/**
 * Remontée de data.json.
 * @typedef {object} Remontee
 * @property {string} id identifiant, ex. « l:tcd10 des boisses »
 * @property {string} n nom
 * @property {string} t genre : « Télésiège », « Téléski », « Tapis »…
 * @property {number} v vitesse en m/s
 * @property {boolean} [hide] fermée cette saison ou réservée (plan officiel)
 * @property {'val'|'tig'} [beg] conseillée aux débutants pour rentrer de ce côté (plan officiel)
 * @property {{ fond: boolean, pieton: boolean, note: string, montee: boolean }} [acc] accès en ski de fond et à pied ; montee : à pied, en montée seulement
 * @property {boolean} [descP] redescente ajoutée pour les piétons (reparerReseau), pas pour les skieurs
 */
/**
 * Réglages du skieur (js/etat.js, enregistrés sous « tvi3.set »).
 * @typedef {object} Reglages
 * @property {number} lvl niveau : 1 bleues, 2 rouges, 3 noires
 * @property {number} pace rythme : 0,65 tranquille, 1 normal, 1,4 rapide
 * @property {number} wait attente moyenne aux remontées, en minutes
 * @property {string} close heure de fermeture des remontées, « HH:MM »
 * @property {string} link heure de fermeture des liaisons Val ↔ Tignes, « HH:MM »
 * @property {boolean} [nobus] sans navette ni train
 * @property {number} [tard] minutes ajoutées aux heures relevées remontée par remontée (fermetures de printemps)
 * @property {'ski'|'fond'|'pieton'} [mode] façon de se déplacer (ski par défaut)
 */
/**
 * @typedef {object} Donnees
 * @property {Piste[]} pistes
 * @property {Remontee[]} remontees
 * @property {Reglages} reglages
 * @property {import('./ouvertures.js').MasqueRemontees | null} [ouv] ouvertures réelles (js/logique/ouvertures.js) ;
 *   absent : seules les heures des réglages comptent
 */
/**
 * Horaires des navettes, par arête : départs (minutes) et durée du parcours ; continu : service sans horaire, de telle
 * à telle heure ; dernier : dernier départ de la nuit ; ligne : nom de la ligne ; incomplet : d'autres départs existent.
 * @typedef {{ departs: number[], duree: number, ligne: string, dernier: number, continu?: number[], incomplet?: boolean }} HoraireNavette
 * @typedef {Map<number, HoraireNavette>} HorairesNavettes
 */
/**
 * Trajet trouvé : durée en secondes, arêtes suivies, heure de départ (minutes), durées vers chaque nœud ;
 * navettes : horaires utilisés ; marche : à pied avant et après (js/logique/marche.js), comprise dans t ; fin : nœud d'arrivée.
 * @typedef {{ sec: number, pts: number[] }} Marche
 * @typedef {{ t: number, path: number[], dep: number, dist: Float64Array, navettes?: HorairesNavettes | null, fin?: number, marche?: { avant: Marche | null, apres: Marche | null } }} Trajet
 */
/** @typedef {import('./reseau.js').Reseau} Reseau */

// Vitesse moyenne à skis selon la couleur de la piste, en km/h (multipliée par le rythme choisi)
export const VITESSES = { v: 15, b: 20, r: 20, n: 14, f: 10, h: 10 };
// Départs du train violet en minutes : [0] Tignes 1800 → Val d'Isère, [1] Val d'Isère → Tignes 1800
export const TRAIN_VIOLET = [SAISON.trainViolet.versVal.map(enMinutes), SAISON.trainViolet.versTignes.map(enMinutes)];

// Remontée utilisable dans ce mode : t = 1 montée, 3 descente. À skis, tout sauf les redescentes ajoutées pour
// les piétons ; en ski de fond ou à pied, seulement les remontées permises (ACCES_REMONTEES), et à pied pas
// de descente sur celles ouvertes en montée seulement.
/**
 * @param {Remontee} l
 * @param {string | undefined} mode
 * @param {number} t
 * @param {boolean} [redescendre] à skis aussi, les redescentes ouvertes aux piétons
 */
function remonteePermise(l, mode, t, redescendre = false) {
  if (l.hide) return false;
  if (!mode || mode === 'ski') return !(t === 3 && l.descP && !redescendre);
  return !!(l.acc && l.acc[/** @type {'fond' | 'pieton'} */ (mode)] && !(t === 3 && mode === 'pieton' && l.acc.montee));
}
/** Attente prévue au départ, en secondes : aucune au tapis, deux minutes au plus au téléski. @type {(l: Remontee, wait: number) => number} */
export const attenteRemontee = (l, wait) => (l.t === 'Tapis' ? 0 : l.t === 'Téléski' ? Math.min(wait, 120) : wait);
// Heure de fermeture d'une remontée, en minutes : celle des réglages (liaisons ou autres), ou plus tôt si la station
// l'a publiée : finPubliee (état du jour, -1 sans information), à défaut l'heure de la saison (js/base/saison.js).
/**
 * @param {{ id: string, n: string }} l
 * @param {{ link: string, close: string, tard?: number }} ST
 * @param {number} [finPubliee]
 * @param {string} [mode] avec 'pieton', dernier accès des piétons, parfois plus tôt que celui des skieurs
 * @returns {number}
 */
export function heureFermeture(l, ST, finPubliee = -1, mode = 'ski') {
  const reglage = enMinutes(REMONTEES_LIAISON.has(cle(l.n)) ? ST.link : ST.close),
    // heures relevées en début de saison, décalées par le réglage ; l'heure du jour publiée, elle, ne bouge pas
    decaler = (/** @type {number | undefined} */ h) => (h === undefined ? undefined : h + (ST.tard || 0)),
    station = finPubliee >= 0 ? finPubliee : decaler(FERMETURES.get(l.id)),
    pietons = mode === 'pieton' ? decaler(FERMETURES_PIETONS.get(l.id)) : undefined;
  return Math.min(reglage, station ?? reglage, pietons ?? reglage);
}
// Secondes pour prendre une navette quand on est à l'arrêt à clock (minutes), attente comprise ; Infinity : plus de
// départ. moyenne : durée du trajet en minutes pendant le service continu, avec 5 min d'attente.
/** @type {(n: HoraireNavette, clock: number, moyenne: number) => number} */
function dureeNavette(n, clock, moyenne) {
  const [debut, fin] = n.continu ?? [Infinity, -Infinity];
  if (clock >= debut && clock <= fin) return moyenne * 60 + 300;
  // départ à la minute où l'on arrive permis : c'est le même bus qui continue
  const depart = n.departs.find(x => x >= clock - 0.01) ?? Infinity;
  return Math.round(Math.min(depart - clock + n.duree, clock < debut ? debut - clock + moyenne : Infinity) * 60);
}
/** Marche entre le point exact et le nœud n (retour : du nœud au point). @type {(G: Reseau, N: import('./marche.js').Noeuds, n: number, retour?: boolean) => Marche | null} */
function marcheVers(G, N, n, retour = false) {
  const p = N.vers?.get(n) ?? N.point,
    sec = N.marche?.get(n) ?? 0;
  if (!p || !sec) return null;
  const a = [p.x, p.y],
    b = [G.X[2 * n], G.X[2 * n + 1]];
  return { sec, pts: retour ? [...b, ...a] : [...a, ...b] };
}
// opt.full : renvoie toutes les durées (arbre depuis src) ; opt.noBus : sans navette ni train (par défaut, le
// réglage « Sans navette ni train ») ; opt.noTrain : sans le train violet. Les options passent en paramètre :
// le réglage ST.nobus n'est plus modifié le temps d'un calcul. opt.vent : scénario « le vent ferme les
// remontées exposées » : celles marquées dans opt.vent.exposees ne se prennent plus après opt.vent.des.
// opt.gout : préférence (js/logique/gouts.js) ; le trajet choisi n'est alors plus le plus rapide, ses heures restent
// vraies. opt.evites : pistes et remontées à ne pas prendre.
/**
 * @param {Reseau} G
 * @param {Donnees} donnees
 * @param {import('./marche.js').Noeuds} src nœuds de départ, avec leur temps de marche s'il y en a
 * @param {import('./marche.js').Noeuds} dst nœuds d'arrivée, de même
 * @param {number} dep heure de départ, en minutes depuis minuit
 * @param {number} maxr rang de piste le plus difficile permis (voir rangPiste)
 * @param {{ full?: boolean, noBus?: boolean, noTrain?: boolean, sansPiste?: boolean, navettes?: HorairesNavettes | null, vent?: { des: number, exposees: Uint8Array }, gout?: import('./gouts.js').Gout, evites?: import('./gouts.js').Evites | null }} [opt] sansPiste : le soir, pistes fermées (dameuses) ; navettes : horaires (js/trajet/horaires.js) ; sans horaire connu, durée moyenne et 5 min d'attente jusqu'à FIN_NAVETTES
 * @returns {any} Trajet, ou null sans trajet ; avec opt.full, les durées vers chaque nœud (Float64Array)
 */
export function plusCourtChemin(G, { pistes: PI, remontees: LI, reglages: ST, ouv }, src, dst, dep, maxr, opt = {}) {
  const N = G.N,
    dist = new Float64Array(N).fill(Infinity),
    gout = opt.gout === 'rapide' ? undefined : opt.gout,
    // durée réelle jusqu'à chaque nœud ; dist est ce qu'on cherche à réduire : la même chose, sauf avec une préférence
    temps = gout ? new Float64Array(N).fill(Infinity) : dist,
    pe = new Int32Array(N).fill(-1),
    T = new Set(dst);
  /** @type {[number, number][]} tas : durée, nœud */
  const h = [];
  /** @type {(d: number, u: number) => void} */
  const push = (d, u) => {
    h.push([d, u]);
    let i = h.length - 1;
    while (i) {
      const p = (i - 1) >> 1;
      if (h[p][0] <= h[i][0]) break;
      [h[p], h[i]] = [h[i], h[p]];
      i = p;
    }
  };
  const pop = () => {
    const t = h[0],
      l = /** @type {[number, number]} */ (h.pop());
    if (h.length) {
      h[0] = l;
      let i = 0;
      for (;;) {
        const a = 2 * i + 1,
          b = a + 1;
        let m = i;
        if (a < h.length && h[a][0] < h[m][0]) m = a;
        if (b < h.length && h[b][0] < h[m][0]) m = b;
        if (m === i) break;
        [h[m], h[i]] = [h[i], h[m]];
        i = m;
      }
    }
    return t;
  };
  src.forEach(s => {
    dist[s] = src.marche?.get(s) ?? 0;
    temps[s] = dist[s];
    push(dist[s], s);
  });
  const noBus = opt.noBus ?? !!ST.nobus,
    noTrain = noBus || !!opt.noTrain,
    pace = ST.pace,
    wait = ST.wait * 60,
    mode = ST.mode || 'ski',
    ski = mode === 'ski',
    vent = opt.vent,
    evites = opt.evites;
  // meilleure arrivée trouvée, marche finale comprise
  let hit = -1,
    cout = Infinity;
  while (h.length) {
    const [d, u] = pop();
    if (d > dist[u]) continue;
    if (d >= cout) break;
    if (T.has(u)) {
      const reste = dst.marche?.get(u) ?? 0;
      if (d + reste < cout) [hit, cout] = [u, d + reste];
      if (!reste) break;
    }
    const clock = dep + temps[u] / 60;
    for (let j = G.off[u]; j < G.off[u + 1]; j++) {
      const t = G.ty[j],
        r = G.rf[j],
        L = G.ln[j];
      let c;
      if (t === 0 || t === 5) {
        const p = PI[r];
        if (!ski || opt.sansPiste || rangPiste(p) > maxr || evites?.pistes.has(r)) continue;
        c = t === 0 ? L / ((VITESSES[p.c] * pace) / 3.6) : L / ((8 * pace) / 3.6);
      } else if (t === 1 || t === 3) {
        const l = LI[r];
        if (!remonteePermise(l, mode, t, gout === 'peuski') || (ouv && ouv.fermee[r]) || evites?.remontees.has(r))
          continue;
        // heures du jour publiées par la station : ouverture plus tardive, fermeture plus tôt que d'habitude
        const ouvre = ouv && ouv.debut[r] >= 0 ? Math.max(OUVERTURE, ouv.debut[r]) : OUVERTURE;
        let cl = heureFermeture(l, ST, ouv ? ouv.fin[r] : -1, mode);
        if (vent && vent.exposees[r]) cl = Math.min(cl, vent.des);
        let w = attenteRemontee(l, wait);
        if (clock < ouvre) w += (ouvre - clock) * 60;
        if (clock + w / 60 > cl) continue;
        c = L / l.v + w + (ouv && ouv.incertaine[r] ? PENALITE_INCERTAINE : 0);
      } else if (t === 4) {
        if (noBus) continue;
        const n = opt.navettes?.get(j);
        c = n ? dureeNavette(n, clock, r) : clock > FIN_NAVETTES ? Infinity : r * 60 + 300;
        if (c === Infinity) continue;
      } else if (t === 6) {
        if (noTrain) continue;
        const nx = TRAIN_VIOLET[r].find(x => x >= clock + 1);
        if (nx === undefined) continue;
        c = (nx - clock) * 60 + 600;
      } else if (t === 7 && ski) continue;
      else c = L / 1.2;
      const nd =
          d +
          poids(
            gout,
            t,
            c,
            clock,
            t ? undefined : PI[r].sun,
            t ? undefined : PI[r].c,
            gout === 'plats' && estPlat(G, j)
          ),
        v = G.to[j];
      if (nd < dist[v]) {
        temps[v] = temps[u] + c;
        dist[v] = nd;
        pe[v] = j;
        push(nd, v);
      }
    }
  }
  if (opt.full) return temps;
  if (hit < 0) return null;
  const path = [];
  let u = hit;
  while (pe[u] >= 0) {
    path.push(pe[u]);
    u = G.fr[pe[u]];
  }
  path.reverse();
  return {
    t: temps[hit] + (dst.marche?.get(hit) ?? 0),
    path,
    dep,
    dist: temps,
    navettes: opt.navettes,
    fin: hit,
    marche: { avant: marcheVers(G, src, u), apres: marcheVers(G, dst, hit, true) }
  };
}
// Points d'où un retour vers les nœuds « arrivees » existe à ce niveau (remontées et navettes comprises, sans
// tenir compte des horaires) : tableau de 0 et de 1 indexé par nœud. On remonte le réseau à l'envers.
/**
 * @param {Reseau} G
 * @param {Donnees} donnees
 * @param {number} lvl rang de piste le plus difficile permis
 * @param {number[]} arrivees
 * @returns {Uint8Array}
 */
export function retourPossible(G, { pistes: PI, remontees: LI, reglages: ST, ouv }, lvl, arrivees) {
  if (!G.rin) {
    const cnt = new Int32Array(G.N + 1);
    for (let j = 0; j < G.to.length; j++) cnt[G.to[j] + 1]++;
    for (let i = 0; i < G.N; i++) cnt[i + 1] += cnt[i];
    const ix = new Int32Array(G.to.length),
      f = cnt.slice(0, G.N);
    for (let j = 0; j < G.to.length; j++) ix[f[G.to[j]]++] = j;
    G.rin = { cnt, ix };
  }
  const ok = new Uint8Array(G.N),
    q = [...arrivees],
    mode = ST.mode || 'ski';
  q.forEach(n => (ok[n] = 1));
  while (q.length) {
    const v = q.pop();
    for (let a = G.rin.cnt[v]; a < G.rin.cnt[v + 1]; a++) {
      const j = G.rin.ix[a],
        t = G.ty[j];
      if ((t === 0 || t === 5) && (mode !== 'ski' || rangPiste(PI[G.rf[j]]) > lvl)) continue;
      if ((t === 1 || t === 3) && (!remonteePermise(LI[G.rf[j]], mode, t) || (ouv && ouv.fermee[G.rf[j]]))) continue;
      if ((t === 4 || t === 6) && ST.nobus) continue;
      if (t === 7 && mode === 'ski') continue;
      const u = G.fr[j];
      if (!ok[u]) {
        ok[u] = 1;
        q.push(u);
      }
    }
  }
  return ok;
}
