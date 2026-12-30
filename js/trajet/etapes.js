// @ts-check
/*
 * Résumé d'un trajet calculé : liste des étapes (pistes, remontées, navettes) avec durées et distances.
 */
import { NOM_COULEUR } from '../base/constantes.js';
import { dureeTexte, heureTexte } from '../base/outils.js';
import { PISTES, REGLAGES, REMONTEES } from '../etat.js';
import { VITESSES } from '../logique/itineraire.js';
import { nomArret, reseauNavettes, traceNavette } from './navettes.js';
/**
 * Étape d'un trajet, telle qu'affichée dans la liste et suivie par le guidage.
 * @typedef {object} Etape
 * @property {string} kind « p » piste, « l » remontée, « bus » navette ou train, « w » sentier à pied ;
 *   dans un planning, aussi « R » restaurant et « H » maison
 * @property {string} ref deux étapes de suite de même référence n'en font qu'une
 * @property {string} lab texte affiché
 * @property {number} sec durée, en secondes
 * @property {number} L longueur, en mètres
 * @property {import('../logique/itineraire.js').Piste['c'] | null} c couleur de la piste
 * @property {string | null} id identifiant dans data.json (piste ou remontée)
 * @property {boolean} up remontée prise à la montée
 * @property {number} t type d'arête du réseau (js/logique/reseau.js)
 * @property {string[]} via arrêts de navette traversés
 * @property {string} [depart] navette à l'horaire : « , départ 21:35 », ajouté au texte
 * @property {number} [attente] navette à l'horaire : minutes d'attente à l'arrêt
 * @property {number[]} pts tracé [x0, y0, x1, y1…]
 */
/** Étapes et totaux : mètres à skis, dénivelé descendu, nombre de remontées. @typedef {{ steps: Etape[], ski: number, desc: number, lifts: number }} Resume */
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** @typedef {import('../logique/itineraire.js').Trajet} Trajet */
// Navette prise à l'horaire sur l'arête j, de a à b : ligne, heure de départ, attente à l'arrêt en minutes ; null
// pendant le service continu
/** @type {(R: Trajet, j: number, a: number, b: number) => { ligne: string, depart: number, attente: number, derniere: boolean } | null} */
function departNavette(R, j, a, b) {
  const n = R.navettes?.get(j);
  if (!n) return null;
  const arrivee = R.dep + R.dist[a] / 60, // à l'arrêt
    depart = Math.round(R.dep + R.dist[b] / 60 - n.duree);
  if ((n.continu && arrivee >= n.continu[0] && arrivee <= n.continu[1]) || !n.departs.includes(depart)) return null;
  return {
    ligne: n.ligne,
    depart,
    attente: Math.round(depart - arrivee),
    derniere: !n.incomplet && depart === n.dernier
  };
}
// « , départ 16:45 », avec l'attente quand elle est longue : la durée de l'étape la compte
/** @type {(h: { depart: number, attente: number, derniere: boolean }) => string} */
const texteDepart = h =>
  `, départ ${heureTexte(h.depart)}` +
  (h.derniere ? ' (le dernier de la nuit)' : '') +
  (h.attente >= 20 ? `, après ${dureeTexte(h.attente * 60)} d’attente` : '');
/** Marche dans le village, si elle dure au moins une minute. @type {(m: import('../logique/itineraire.js').Marche, lab: string) => Etape[]} */
const etapeAPied = ({ sec, pts }, lab) =>
  sec < 60
    ? []
    : [
        {
          kind: 'w',
          ref: 'pied',
          lab,
          sec,
          L: Math.hypot(pts[2] - pts[0], pts[3] - pts[1]) * 10,
          c: null,
          id: null,
          up: false,
          t: 7,
          via: [],
          pts
        }
      ];
/**
 * @param {Reseau} G
 * @param {Trajet} R
 * @returns {Resume}
 */
export function resumerTrajet(G, R) {
  /** @type {Etape[]} */
  const st = [];
  let ski = 0,
    desc = 0,
    lifts = 0;
  const pace = REGLAGES.pace;
  let walkBefore = 0;
  for (const j of R.path) {
    const t = G.ty[j],
      r = G.rf[j],
      L = G.ln[j],
      a = G.fr[j],
      b = G.to[j];
    let kind,
      ref,
      lab,
      sec,
      /** @type {ReturnType<typeof departNavette>} */
      horaire = null,
      /** @type {string[]} */
      via = [];
    if (t === 0 || t === 5) {
      const p = PISTES[r];
      kind = 'p';
      ref = p.c + '|' + (p.n || '');
      lab = p.n || 'Piste ' + NOM_COULEUR[p.c].toLowerCase();
      sec = t === 0 ? L / ((VITESSES[p.c] * pace) / 3.6) : L / ((8 * pace) / 3.6);
      ski += L;
      desc += Math.max(0, G.Z[a] - G.Z[b]);
    } else if (t === 1 || t === 3) {
      const l = REMONTEES[r];
      kind = 'l';
      ref = l.id + t;
      lab =
        (t === 3 ? 'Descente en ' : '') + l.t.toLowerCase() + ' ' + l.n + (t === 3 ? ' (si autorisée ce jour-là)' : '');
      sec = L / l.v;
      lifts++;
    } else if (t === 4) {
      kind = 'bus';
      horaire = departNavette(R, j, a, b);
      ref = 'bus' + (horaire ? horaire.ligne + horaire.depart : '');
      // sans attente à l'arrêt et sur la même ligne : c'est le même bus qui continue
      const avant = st[st.length - 1];
      if (horaire && !horaire.attente && avant?.ref.startsWith('bus' + horaire.ligne)) ref = avant.ref;
      const A = nomArret(G, a),
        B = nomArret(G, b);
      lab = `Navette gratuite${A && B ? ' ' + A + ' → ' + B : ''}`;
      sec = r * 60;
      via = (reseauNavettes(G).via.get(a + '-' + b) || [])
        .map((/** @type {number} */ n) => nomArret(G, n))
        .filter(Boolean);
    } else if (t === 7) {
      kind = 'w';
      ref = 'w' + j;
      lab = 'Sentier piéton';
      sec = L / 1.2;
    } else if (t === 6) {
      kind = 'bus';
      ref = 'tr' + j;
      const dp = R.dep + R.dist[b] / 60 - 10;
      lab = `Train violet ${r === 0 ? "Tignes 1800 → Val d'Isère" : "Val d'Isère → Tignes 1800"}, départ ${heureTexte(dp)}`;
      sec = 600;
    } else {
      // passage à pied : rattaché à l'étape précédente, son temps compris (sinon les étapes ne font pas le total)
      const walk = R.dist ? R.dist[b] - R.dist[a] : L / 1.2;
      if (st.length) {
        st[st.length - 1].L += L;
        st[st.length - 1].sec += walk;
        st[st.length - 1].pts.push(G.X[2 * b], G.X[2 * b + 1]);
      } else walkBefore += walk;
      continue;
    }
    if (R.dist) sec = R.dist[b] - R.dist[a]; // attente comprise
    // marche avant la première étape : comptée dans celle-ci
    sec += walkBefore;
    walkBefore = 0;
    const last = st[st.length - 1];
    const bus = t === 4 || t === 6;
    if (last && last.kind === kind && last.ref === ref) {
      last.sec += sec;
      last.L += L;
      if (bus) last.pts.push(...traceNavette(G, a, b).slice(2));
      else last.pts.push(G.X[2 * b], G.X[2 * b + 1]);
      if (kind === 'bus' && ref.startsWith('bus')) {
        // navette qui continue : l'arrêt où l'on est passé devient « via »
        const M = nomArret(G, a),
          B = nomArret(G, b);
        last.via.push(...(M ? [M] : []), ...via);
        if (B) last.lab = last.lab.replace(/→ .*$/, '→ ' + B);
      }
    } else
      st.push({
        kind,
        ref,
        lab,
        sec,
        L,
        c: kind === 'p' ? PISTES[r].c : null,
        id: kind === 'p' ? PISTES[r].id : kind === 'l' ? REMONTEES[r].id : null,
        up: t === 1,
        t,
        via,
        depart: horaire ? texteDepart(horaire) : '',
        attente: horaire?.attente ?? 0,
        pts: bus ? traceNavette(G, a, b).slice() : [G.X[2 * a], G.X[2 * a + 1], G.X[2 * b], G.X[2 * b + 1]]
      });
  }
  // trajet fait seulement de passages à pied
  if (walkBefore && !st.length) {
    const pts = R.path.flatMap(j => [G.X[2 * G.to[j]], G.X[2 * G.to[j] + 1]]),
      a = G.fr[R.path[0]];
    st.push(...etapeAPied({ sec: walkBefore, pts: [G.X[2 * a], G.X[2 * a + 1], ...pts] }, 'À pied'));
  }
  // fusionner les petits tronçons de piste sans nom dans le précédent de même couleur
  /** @type {Etape[]} */
  const out = [];
  for (const s of st) {
    const l = out[out.length - 1];
    // … et une même piste découpée en plusieurs morceaux dans OSM (« Henri » puis « Henri ») n'apparaît qu'une fois
    if (
      l &&
      s.kind === 'p' &&
      l.kind === 'p' &&
      (s.ref === l.ref || ((!s.ref.split('|')[1] || s.L < 80) && l.c === s.c))
    ) {
      l.sec += s.sec;
      l.L += s.L;
      l.pts.push(...s.pts);
    } else out.push(s);
  }
  // moins de dix secondes (raccord entre deux tracés) : compté dans l'étape voisine, au lieu d'annoncer « 1 min »
  for (let i = out.length - 1; i >= 0; i--) {
    const s = out[i],
      v = out[i - 1] || out[i + 1];
    if (s.kind !== 'p' || s.sec >= 10 || !v) continue;
    v.sec += s.sec;
    v.L += s.L;
    v.pts = v === out[i - 1] ? [...v.pts, ...s.pts] : [...s.pts, ...v.pts];
    out.splice(i, 1);
  }
  // un bout sans nom en début de descente (juste après une remontée) : rattaché à la piste qui suit
  for (let i = out.length - 2; i >= 0; i--) {
    const s = out[i],
      n = out[i + 1];
    if (s.kind === 'p' && n.kind === 'p' && !s.ref.split('|')[1] && s.c === n.c) {
      n.sec += s.sec;
      n.L += s.L;
      n.pts = [...s.pts, ...n.pts];
      out.splice(i, 1);
    }
  }
  // navettes : les arrêts traversés, pour ne pas croire à un trajet direct
  for (const s of out) {
    if (s.kind !== 'bus') continue;
    const ends = s.lab.match(/gratuite (.*) → (.*)$/),
      v = [...new Set(s.via)].filter(n => !ends || (n !== ends[1] && n !== ends[2]));
    s.lab += (v.length ? ` (via ${v.join(', ')})` : '') + s.depart;
  }
  if (R.marche?.avant) {
    const { sec, pts } = R.marche.avant;
    // en montagne, la ligne droite jusqu'à la piste n'est pas un chemin sûr : pas de tracé, et le guidage dit « hors trajet »
    if (out[0]?.kind === 'p')
      out.unshift(...etapeAPied({ sec, pts: [...pts.slice(2), ...pts.slice(2)] }, 'Rejoindre la piste'));
    else
      out.unshift(
        ...etapeAPied(
          R.marche.avant,
          'À pied jusqu’à ' + (out[0]?.kind === 'bus' ? 'l’arrêt' : out.length ? 'la remontée' : 'l’arrivée')
        )
      );
  }
  if (R.marche?.apres) out.push(...etapeAPied(R.marche.apres, 'À pied jusqu’à l’arrivée'));
  return { steps: out, ski, desc, lifts };
}

/* lieux */
