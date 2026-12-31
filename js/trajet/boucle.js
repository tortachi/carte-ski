// @ts-check
/*
 * « Proposer une boucle » : partir et revenir au même endroit en une ou deux heures, par une piste pas encore faite.
 */
import { signaler } from '../base/evenements.js';
import { NOM_COULEUR, OUVERTURE } from '../base/constantes.js';
import { $, avertir, dureeTexte, enMinutes, estHeure, heureTexte, html, squelette } from '../base/outils.js';
import { faites, MA_POSITION, parId, PISTES, REGLAGES } from '../etat.js';
import { positionFiable } from '../logique/gps.js';
import { durees, noeudsDuLieu, reseauAbsent, reseauOuNul } from './calcul.js';
import { resumerTrajet } from './etapes.js';
import { trajetEtape } from './journee-calcul.js';
import { afficherTrajet, coordonneesTrajet } from './trace.js';
/** @typedef {import('./etapes.js').Trajet} Trajet */
/** @typedef {{ p: import('../etat.js').Element, dep: number, fin: number, R: Trajet[] }} Boucle */
const ESSAIS = 24, // pistes calculées en entier, les plus prometteuses
  RANGS = { v: 1, b: 1, r: 2, n: 3 };
/** @type {Boucle[]} */
let trouvees = [];
/** @type {import('./etapes.js').Reseau | null} */
let G = null;
/** @type {(voulu: number) => Promise<void>} */
async function chercher(voulu) {
  const out = $('#bOut');
  out.innerHTML = squelette('Recherche d’une boucle…', 2);
  G = await reseauOuNul();
  if (!G) return void reseauAbsent(out, () => chercher(voulu));
  const de = positionFiable(MA_POSITION) ? 'gps:' : $('#rFrom').value || 'home:',
    src = noeudsDuLieu(G, de, true),
    dep = Math.max(OUVERTURE, estHeure($('#rDep').value) ? enMinutes($('#rDep').value) : OUVERTURE);
  if (!src.length || (de === 'gps:' && !positionFiable(MA_POSITION)))
    return void (out.innerHTML = html`<p class="warn">Choisissez un départ dans le formulaire du dessus.</p>`);
  const g = G,
    D = durees(g, src, dep, REGLAGES.lvl),
    vues = new Set();
  const candidats = PISTES.filter(p => {
    const rang = RANGS[/** @type {'v'} */ (p.c)];
    if (!p.n || !rang || rang > REGLAGES.lvl || p.nat || p.L < 500 || faites.has(p.id) || vues.has(p.n)) return false;
    vues.add(p.n);
    return true;
  })
    .map(p => ({ p, t: D[noeudsDuLieu(g, 'pt:' + p.id)[0]] / 60 }))
    .filter(x => x.t < voulu * 0.8)
    .sort((a, b) => Math.abs(a.t - voulu / 2) - Math.abs(b.t - voulu / 2))
    .slice(0, ESSAIS);
  trouvees = [];
  const limite = enMinutes(REGLAGES.close) + 30;
  for (const { p } of candidats) {
    const lieux = [de, 'pt:' + p.id, 'pb:' + p.id, de];
    let m = dep;
    /** @type {Trajet[]} */
    const R = [];
    for (let i = 1; i < lieux.length; i++) {
      const r = trajetEtape(g, lieux[i - 1], lieux[i], m, { noBus: true });
      if (!r) break;
      R.push(r);
      m += r.t / 60;
    }
    if (R.length === 3 && m <= limite && m - dep <= voulu * 1.25) trouvees.push({ p, dep, fin: m, R });
  }
  trouvees.sort((a, b) => Math.abs(a.fin - dep - voulu) - Math.abs(b.fin - dep - voulu));
  trouvees = trouvees.slice(0, 3);
  out.innerHTML = trouvees.length
    ? html`${trouvees.map(
          (b, i) =>
            html`<div class="pad10 card">
              <p>
                <b>${b.p.n}</b>, ${NOM_COULEUR[b.p.c].toLowerCase()} · ${dureeTexte((b.fin - b.dep) * 60)}, retour
                ${heureTexte(b.fin)}
              </p>
              <div class="row">
                <button class="btn ghost" type="button" data-bvoir="${i}">Voir sur la carte</button
                ><button class="btn ghost" type="button" data-bjour="${i}">Ajouter à ma journée</button>
              </div>
            </div>`
        )}
        <p class="small">Départ à ${heureTexte(dep)}, sans navette. Vérifiez les ouvertures avant de partir.</p>`
    : html`<p class="warn">
        Aucune boucle de cette durée d’ici à votre niveau. Essayez l’autre durée ou un autre départ.
      </p>`;
}
/** @param {Boucle} b */
function voir(b) {
  const g = G;
  if (!g) return;
  afficherTrajet({
    title: 'Boucle par ' + b.p.n,
    sub: `${dureeTexte((b.fin - b.dep) * 60)} · retour ${heureTexte(b.fin)}`,
    segs: b.R.flatMap(R => coordonneesTrajet({ G: g, R })),
    steps: b.R.flatMap(R => (R.path.length ? resumerTrajet(g, R).steps : [])),
    num: true
  });
}
export function initialiserBoucle() {
  $('#bDet').addEventListener('click', (/** @type {any} */ e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.boucle) chercher(+b.dataset.boucle);
    else if (b.dataset.bvoir) voir(trouvees[+b.dataset.bvoir]);
    else if (b.dataset.bjour) {
      const { p } = trouvees[+b.dataset.bjour];
      if (parId[p.id]) signaler('etape-choisie', 'pt:' + p.id, p.n);
      else avertir('Piste inconnue');
    }
  });
}
