// @ts-check
/*
 * Nouveautés : liste de Séjour › Nouveautés, et annonce unique après une mise à jour.
 * Le contenu est dans js/base/nouveautes.js. Chaque téléphone retient la date de la dernière nouveauté vue
 * (CLE_NOUVEAUTES) : si une version plus récente arrive, un message le signale une fois. Au tout premier
 * lancement, rien n'est annoncé (tout est nouveau).
 */
import { NOUVEAUTES } from '../base/nouveautes.js';
import { $, avertir, html } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';

const CLE_NOUVEAUTES = 'tvi3.nouv',
  PREMIERES = 6; // points visibles d'emblée

/** Espaces insécables du français : ni « » » ni « : » seuls en début de ligne. @type {(t: string) => string} */
const insecable = t => t.replace(/ ([»:;?!])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
/** @type {(jour: string) => string} */
const dateTexte = jour =>
  new Date(jour + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

function afficherNouveautes() {
  const el = $('#nouvListe');
  if (!el) return;
  /** @type {(points: string[]) => any} */
  const liste = points =>
    html`<ul class="small">
      ${points.map(p => html`<li>${insecable(p)}</li>`)}
    </ul>`;
  /** @type {(titre: string, points: string[]) => any} */
  const repliee = (titre, points) =>
    html`<details class="more">
      <summary>${titre}</summary>
      ${liste(points)}
    </details>`;
  // le dernier jour : l'essentiel, le reste replié ; les jours d'avant, repliés
  const [{ jour, points }, ...avant] = NOUVEAUTES,
    reste = points.slice(PREMIERES);
  el.innerHTML = html`<h4 class="sub">${dateTexte(jour)}</h4>
    ${liste(points.slice(0, PREMIERES))}${
      reste.length ? repliee(`${reste.length} autre${reste.length > 1 ? 's' : ''} ce jour-là`, reste) : ''
    }${avant.map(n => repliee(dateTexte(n.jour), n.points))}`;
}

// À appeler une fois l'appli démarrée : annonce les nouveautés arrivées depuis la dernière visite
export function annoncerNouveautes() {
  const derniere = NOUVEAUTES[0].jour,
    vue = lire(CLE_NOUVEAUTES, null);
  ecrire(CLE_NOUVEAUTES, derniere);
  if (typeof vue === 'string' && vue < derniere) avertir('Appli mise à jour : voir Séjour › Nouveautés');
}

afficherNouveautes();
