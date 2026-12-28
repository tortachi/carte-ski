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

const CLE_NOUVEAUTES = 'tvi3.nouv';

/** @type {(jour: string) => string} */
const dateTexte = jour =>
  new Date(jour + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

function afficherNouveautes() {
  const el = $('#nouvListe');
  if (!el) return;
  el.innerHTML = html`${NOUVEAUTES.map(
    n =>
      html`<h4 class="sub">${dateTexte(n.jour)}</h4>
        <ul class="small">
          ${n.points.map(p => html`<li>${p}</li>`)}
        </ul>`
  )}`;
}

// À appeler une fois l'appli démarrée : annonce les nouveautés arrivées depuis la dernière visite
export function annoncerNouveautes() {
  const derniere = NOUVEAUTES[0].jour,
    vue = lire(CLE_NOUVEAUTES, null);
  ecrire(CLE_NOUVEAUTES, derniere);
  if (typeof vue === 'string' && vue < derniere) avertir('Appli mise à jour : voir Séjour › Nouveautés');
}

afficherNouveautes();
