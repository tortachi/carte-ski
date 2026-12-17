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
import { FIN_NAVETTES, OUVERTURE, rangPiste, REMONTEES_LIAISON } from '../base/constantes.js';
import { cle, enMinutes } from '../base/outils.js';
import { SAISON } from '../base/saison.js';
/**
 * Piste de data.json (seuls les champs utiles au calcul sont décrits).
 * @typedef {object} Piste
 * @property {string} id identifiant, ex. « p:chardons »
 * @property {string} n nom
 * @property {'v'|'b'|'r'|'n'|'f'} c couleur : verte, bleue, rouge, noire, naturide
 * @property {number} L longueur en mètres
 * @property {boolean} [nat] noire non damée d'après le plan officiel
 * @property {boolean} [ferme] fermée aujourd'hui (état du jour, etat-direct.js)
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
 * @property {{ h?: string[][], m?: number, g?: number }} [pieton] ouverte aux piétons (SAISON.pietons)
 * @property {boolean} [ferme] fermée aujourd'hui (état du jour, etat-direct.js)
 * @property {string[]} [hd] heures d'ouverture et de fermeture du jour, « HH:MM » (état du jour)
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
 */
/**
 * @typedef {object} Donnees
 * @property {Piste[]} pistes
 * @property {Remontee[]} remontees
 * @property {Reglages} reglages
 */
/**
 * Trajet trouvé : durée en secondes, arêtes suivies, heure de départ (minutes), durées vers chaque nœud.
 * @typedef {{ t: number, path: number[], dep: number, dist: Float64Array }} Trajet
 */
/** @typedef {import('./reseau.js').Reseau} Reseau */

/**
 * Heures d'une remontée aujourd'hui, en minutes : celles de l'état du jour (l.hd, voir etat-direct.js) quand le
 * téléphone l'a reçu, sinon celles du bulletin officiel (SAISON.horaires), sinon « ouverture » ; la fermeture ne
 * dépasse jamais l'heure des réglages (« liaisons » pour les remontées de liaison Val d'Isère ↔ Tignes,
 * « fermeture » sinon).
 * @param {{ n: string, hd?: string[] }} l remontée
 * @param {{ close: string, link: string }} reglages
 * @returns {{ ouverture: number, fermeture: number }}
 */
export function horairesRemontee(l, reglages) {
  const k = cle(l.n);
  const reglage = enMinutes(REMONTEES_LIAISON.has(k) ? reglages.link : reglages.close) ?? 1440;
  const h = l.hd ?? SAISON.horaires?.[k];
  const ouv = enMinutes(h?.[0]),
    ferm = enMinutes(h?.[1]);
  return { ouverture: ouv ?? OUVERTURE, fermeture: ferm === null ? reglage : Math.min(ferm, reglage) };
}
/**
 * Accès d'une remontée pour un piéton, ce jour-là : null si elle n'est pas ouverte aux piétons, sinon première
 * montée, dernière montée et dernière descente (minutes), descente permise, gratuite. Sans heures propres aux
 * piétons (Val d'Isère), celles de la remontée.
 * @param {Remontee} l
 * @param {{ close: string, link: string }} reglages
 * @param {string} jour « AAAA-MM-JJ »
 * @returns {{ premiere: number, derniereMontee: number, derniereDescente: number, descente: boolean,
 *   gratuite: boolean } | null}
 */
export function horairesPieton(l, reglages, jour) {
  const pi = l.pieton;
  if (!pi) return null;
  const { ouverture, fermeture } = horairesRemontee(l, reglages);
  const base = { descente: !pi.m, gratuite: !!pi.g };
  if (!pi.h) return { ...base, premiere: ouverture, derniereMontee: fermeture, derniereDescente: fermeture };
  // période du jour ; avant la première ou après la dernière, la plus proche
  const P = SAISON.pietons?.periodes || [];
  let k = P.findIndex(([du, au]) => jour >= du && jour <= au);
  if (k < 0) k = P.length && jour > P[P.length - 1][1] ? P.length - 1 : 0;
  const h = (pi.h[k] || pi.h[0]).map(enMinutes);
  // l'état du jour (heures du bulletin) peut retarder l'ouverture ou avancer la fermeture
  return {
    ...base,
    premiere: Math.max(h[0], l.hd ? ouverture : 0),
    derniereMontee: Math.min(h[1], l.hd ? fermeture : 1440),
    derniereDescente: h[2]
  };
}
/** Heure de fermeture d'une remontée, en minutes (voir horairesRemontee) */
export const fermetureRemontee = (l, reglages) => horairesRemontee(l, reglages).fermeture;
// Vitesse moyenne à skis selon la couleur de la piste, en km/h (multipliée par le rythme choisi)
export const VITESSES = { v: 15, b: 20, r: 20, n: 14, f: 10 };
// Départs du train violet en minutes : [0] Tignes 1800 → Val d'Isère, [1] Val d'Isère → Tignes 1800
export const TRAIN_VIOLET = [SAISON.trainViolet.versVal.map(enMinutes), SAISON.trainViolet.versTignes.map(enMinutes)];

// opt.pieton : à pied, sans skis (pas de piste, seulement les remontées ouvertes aux piétons, à leurs heures,
// montée et descente ; opt.jour, « AAAA-MM-JJ », choisit la période de ces heures) ;
// opt.full : renvoie toutes les durées (arbre depuis src) ; opt.noBus : sans navette ni train (par défaut, le
// réglage « Sans navette ni train ») ; opt.noTrain : sans le train violet ; opt.sansEtat : sans tenir compte
// des pistes et remontées fermées aujourd'hui (état du jour). Les options passent en paramètre : le réglage
// ST.nobus n'est plus modifié le temps d'un calcul.
/**
 * @param {Reseau} G
 * @param {Donnees} donnees
 * @param {number[]} src nœuds de départ
 * @param {number[]} dst nœuds d'arrivée
 * @param {number} dep heure de départ, en minutes depuis minuit
 * @param {number} maxr rang de piste le plus difficile permis (voir rangPiste)
 * @param {{ full?: boolean, noBus?: boolean, noTrain?: boolean, sansEtat?: boolean, pieton?: boolean,
 *   jour?: string }} [opt]
 * @returns {any} Trajet, ou null sans trajet ; avec opt.full, les durées vers chaque nœud (Float64Array)
 */
export function plusCourtChemin(G, { pistes: PI, remontees: LI, reglages: ST }, src, dst, dep, maxr, opt = {}) {
  const N = G.N,
    dist = new Float64Array(N).fill(Infinity),
    pe = new Int32Array(N).fill(-1),
    T = new Set(dst);
  const h = [];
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
      l = h.pop();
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
    dist[s] = 0;
    push(0, s);
  });
  const noBus = opt.noBus ?? !!ST.nobus,
    noTrain = noBus || !!opt.noTrain,
    pace = ST.pace,
    wait = ST.wait * 60,
    etat = !opt.sansEtat,
    pieton = !!opt.pieton,
    horaires = LI.map(l => horairesRemontee(l, ST)),
    pietons = pieton ? LI.map(l => horairesPieton(l, ST, opt.jour || '')) : [];
  let hit = -1;
  while (h.length) {
    const [d, u] = pop();
    if (d > dist[u]) continue;
    if (T.has(u)) {
      hit = u;
      break;
    }
    const clock = dep + d / 60;
    for (let j = G.off[u]; j < G.off[u + 1]; j++) {
      const t = G.ty[j],
        r = G.rf[j],
        L = G.ln[j];
      let c;
      if (t === 0 || t === 5) {
        if (pieton) continue;
        const p = PI[r];
        if (rangPiste(p) > maxr || (etat && p.ferme)) continue;
        c = t === 0 ? L / ((VITESSES[p.c] * pace) / 3.6) : L / ((8 * pace) / 3.6);
      } else if (t === 1 || t === 3 || t === 7) {
        const l = LI[r];
        if (l.hide || (etat && l.ferme) || (t === 7 && !pieton)) continue;
        let { ouverture, fermeture } = horaires[r];
        if (pieton) {
          const pi = pietons[r];
          if (!pi || (t !== 1 && !pi.descente)) continue;
          ouverture = pi.premiere;
          fermeture = t === 1 ? pi.derniereMontee : pi.derniereDescente;
        }
        let w = l.t === 'Tapis' ? 0 : l.t === 'Téléski' ? Math.min(wait, 120) : wait;
        if (clock < ouverture) w += (ouverture - clock) * 60;
        if (clock + w / 60 > fermeture) continue;
        c = L / l.v + w;
      } else if (t === 4) {
        if (noBus || clock > FIN_NAVETTES) continue;
        c = r * 60 + 300;
      } else if (t === 6) {
        if (noTrain) continue;
        const nx = TRAIN_VIOLET[r].find(x => x >= clock + 1);
        if (nx === undefined) continue;
        c = (nx - clock) * 60 + 600;
      } else c = L / 1.2;
      const nd = d + c,
        v = G.to[j];
      if (nd < dist[v]) {
        dist[v] = nd;
        pe[v] = j;
        push(nd, v);
      }
    }
  }
  if (opt.full) return dist;
  if (hit < 0) return null;
  const path = [];
  let u = hit;
  while (pe[u] >= 0) {
    path.push(pe[u]);
    u = G.fr[pe[u]];
  }
  path.reverse();
  return { t: dist[hit], path, dep, dist };
}
// Points d'où un retour vers les nœuds « arrivees » existe à ce niveau (remontées et navettes comprises, sans
// tenir compte des horaires, mais sans ce qui est fermé aujourd'hui) : tableau de 0 et de 1 indexé par nœud. On remonte le réseau à l'envers.
/**
 * @param {Reseau} G
 * @param {Donnees} donnees
 * @param {number} lvl rang de piste le plus difficile permis
 * @param {number[]} arrivees
 * @returns {Uint8Array}
 */
export function retourPossible(G, { pistes: PI, remontees: LI, reglages: ST }, lvl, arrivees) {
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
    q = [...arrivees];
  q.forEach(n => (ok[n] = 1));
  while (q.length) {
    const v = q.pop();
    for (let a = G.rin.cnt[v]; a < G.rin.cnt[v + 1]; a++) {
      const j = G.rin.ix[a],
        t = G.ty[j];
      if ((t === 0 || t === 5) && (rangPiste(PI[G.rf[j]]) > lvl || PI[G.rf[j]].ferme)) continue;
      if (t === 7 || ((t === 1 || t === 3) && (LI[G.rf[j]].hide || LI[G.rf[j]].ferme))) continue;
      if ((t === 4 || t === 6) && ST.nobus) continue;
      const u = G.fr[j];
      if (!ok[u]) {
        ok[u] = 1;
        q.push(u);
      }
    }
  }
  return ok;
}
