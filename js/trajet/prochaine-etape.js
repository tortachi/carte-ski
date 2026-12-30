// @ts-check
/*
 * Carte « Prochaine étape » en haut d'Aujourd'hui : le jour prévu, où aller maintenant, en combien de temps, et l'heure
 * de départ quand une heure est voulue. Seul le premier trajet est calculé, une fois par minute au plus (batterie).
 */
import { ecouter } from '../base/evenements.js';
import { $, dureeTexte, heureTexte, html } from '../base/outils.js';
import { aujourdhui, minutesMaintenant } from '../base/temps.js';
import { MA_POSITION, REGLAGES } from '../etat.js';
import { signatureOuvertures } from '../ouvertures/etat-ouvertures.js';
import { reseauOuNul } from './calcul.js';
import { estSoir } from './horaires.js';
import { guiderDIci, ouvrirJournee } from './journee.js';
import { resumerTrajet } from './etapes.js';
import { calculer } from './journee-calcul.js';
import { commencee, lireJournee } from './journee-donnees.js';
import { idsEvites } from './preferences.js';
const JUSTE = 10; // minutes avant l'heure de départ : en dessous, la consigne ressort
let cleAffichee = '';
let seq = 0;
/** @returns {Promise<void>} */
async function afficherProchaine() {
  if (document.hidden || !$('#vToday').classList.contains('on')) return;
  const j = lireJournee(),
    zone = $('#tdEtape'),
    m = minutesMaintenant(),
    n = ++seq;
  if (j.jour !== aujourdhui() || !commencee(j) || estSoir()) {
    zone.innerHTML = cleAffichee = '';
    return;
  }
  // la position ne redemande pas de calcul à chaque pas : seulement à la minute suivante
  const cle = JSON.stringify([j, m, !!MA_POSITION, REGLAGES, idsEvites(), signatureOuvertures()]);
  if (cle === cleAffichee) return;
  const G = await reseauOuNul();
  if (n !== seq || !G) return;
  // avant l'heure prévue, on part du lieu prévu ; ensuite, d'où l'on est
  const avant = m < j.dep,
    de = MA_POSITION && !avant ? 'gps:' : j.de;
  if (de === 'gps:' && !MA_POSITION) return void (zone.innerHTML = '');
  cleAffichee = cle;
  const [t] = calculer(G, { ...j, de, dep: Math.max(m, j.dep), etapes: j.etapes.slice(0, 1) }),
    { h } = t.a,
    ici = !!t.R && !resumerTrajet(G, t.R).steps.length,
    limite = t.R && h !== null ? h - t.R.t / 60 : null;
  zone.innerHTML = html`<div class="card">
    <h3>${t.a.v === 'home:' ? 'Il reste à rentrer' : 'Prochaine étape'}</h3>
    <p class="rdvn">${t.a.v === 'home:' ? 'Maison' : t.a.n}</p>
    ${
      !t.R
        ? html`<div class="warn">Pas de trajet trouvé à cette heure. Ouvrez votre journée pour la changer.</div>`
        : ici
          ? html`<p class="mt0"><b>Vous y êtes.</b></p>`
          : html`<p class="mt0">
              ${avant ? `Départ prévu à ${heureTexte(j.dep)}, a` : 'A'}rrivée vers <b>${heureTexte(t.arr)}</b>
              (${dureeTexte(t.R.t)})
            </p>`
    }
    ${
      limite === null || h === null || ici
        ? ''
        : t.retard >= 1
          ? html`<div class="warn">
              ${dureeTexte(t.retard * 60)} de retard sur ${heureTexte(h)}, même en partant maintenant.
            </div>`
          : html`<p class="${limite - m < JUSTE ? 'warn' : 'small'}">
              Pour y être à ${heureTexte(h)}, partez avant <b>${heureTexte(limite)}</b>.
            </p>`
    }
    <div class="row mt8">
      ${MA_POSITION && t.R ? html`<button class="btn acc" type="button" id="peGuider">${ici ? 'Étape faite' : 'Guider'}</button>` : ''}<button
        class="btn ghost"
        type="button"
        id="peVoir"
      >
        Ma journée
      </button>
    </div>
  </div>`;
}
for (const e of ['ecran', 'journee', 'preferences', 'ouvertures', 'heure-limite', 'aujourdhui', 'position'])
  ecouter(e, () => void afficherProchaine());
// l'heure avance, même sans GPS ; au déverrouillage du téléphone, tout de suite
setInterval(afficherProchaine, 60e3);
document.addEventListener('visibilitychange', afficherProchaine);
// Un seul écouteur : la carte est redessinée. Posé une fois par initialiserProchaine() (appelée par js/main.js)
export function initialiserProchaine() {
  $('#tdEtape').addEventListener('click', (/** @type {any} */ e) => {
    const b = e.target.closest('button');
    if (b?.id === 'peGuider') guiderDIci();
    if (b?.id === 'peVoir') ouvrirJournee();
  });
}
