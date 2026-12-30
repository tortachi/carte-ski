// @ts-check
/*
 * « Ma journée » entière sur la carte : tous les trajets, étapes numérotées, heure d'arrivée à chacune.
 */
import { dureeTexte, heureTexte } from '../base/outils.js';
import { afficherTrajet } from './trace.js';
/** @typedef {import('../logique/itineraire.js').Trajet} Trajet */
/** @typedef {{ t: import('../logique/journee.js').Troncon<Trajet>, S: ReturnType<typeof import('./etapes.js').resumerTrajet> }} Partie */
/** @type {(parties: Partie[], segs: ReturnType<typeof import('./trace.js').coordonneesTrajet>) => void} */
export function montrerJournee(parties, segs) {
  const fin = parties[parties.length - 1].t;
  afficherTrajet({
    title: 'Ma journée',
    sub: `${heureTexte(parties[0].t.dep)} → ${heureTexte(fin.arr)}`,
    segs,
    steps: parties.flatMap(({ t, S }) => [
      ...S.steps,
      {
        kind: t.a.v === 'home:' ? 'H' : 'R',
        lab: t.a.n,
        h: heureTexte(t.arr),
        sub: t.a.pause ? dureeTexte(t.a.pause * 60) + ' sur place' : ''
      }
    ]),
    marks: parties.flatMap(({ t, S }, i) => {
      const p = S.steps[S.steps.length - 1]?.pts;
      return p?.length && t.a.v !== 'home:' && !t.a.v.startsWith('pb:')
        ? [
            {
              x: p[p.length - 2],
              y: p[p.length - 1],
              t: String(1 + parties.slice(0, i).filter(q => !q.t.a.v.startsWith('pb:')).length),
              c: '#0e4a5c',
              tc: '#fff'
            }
          ]
        : [];
    })
  });
}
