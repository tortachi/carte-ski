// @ts-check
/*
 * « Carte détaillée hors ligne » (en bas des Calques) : téléchargement des tuiles IGN le long des pistes.
 */
import { METRES_PAR_LAT, METRES_PAR_LON } from '../base/constantes.js';
import { $, avertir, brut, EN_LIGNE_HTTPS, html, largeurBarres } from '../base/outils.js';
import { PISTES, REMONTEES } from '../etat.js';
import { latVersTuile, lonVersTuile, urlTuileIgn } from './tuiles.js';

/* détail hors ligne : plan + courbes au niveau 17 le long des pistes et remontées */
function tuilesHorsLigne() {
  /** @type {Set<string>} */
  const S = new Set();
  const add = (/** @type {number} */ x, /** @type {number} */ y) => {
    const lo = x / METRES_PAR_LON + 6.85,
      la = 45.53 - y / METRES_PAR_LAT;
    S.add(lonVersTuile(lo, 17) + '/' + latVersTuile(la, 17));
  };
  PISTES.forEach(p =>
    p.s.forEach((/** @type {number[]} */ s) => {
      for (let i = 0; i < s.length; i += 2) add(s[i], s[i + 1]);
    })
  );
  REMONTEES.forEach(l => {
    const s = l.s;
    for (let i = 0; i < s.length; i += 2) add(s[i], s[i + 1]);
  });
  return [...S];
}
/** Adresses des images d'une tuile « x/y » : plan et courbes de niveau. @type {(t: string) => string[]} */
const adressesTuile = t => {
  const [x, y] = t.split('/');
  return [urlTuileIgn('plan', 17, x, y), urlTuileIgn('cont', 17, x, y)];
};
// où en est la carte détaillée hors ligne (aussi lu par « Prêt à partir ? » dans Aujourd'hui)
export async function etatHorsLigne() {
  const c = await caches.open('tvi-tiles-pack'),
    recues = new Set((await c.keys()).map(r => r.url)),
    voulues = tuilesHorsLigne().flatMap(adressesTuile),
    tot = voulues.length,
    have = voulues.filter(u => recues.has(u)).length; // les images d'anciennes pistes ne comptent pas
  return { have, tot, mo: Math.round(tot * 0.03), ok: have >= tot * 0.95, pc: Math.round((have / tot) * 100) };
}
// texte du bouton de la carte détaillée hors ligne
/** pc : pourcentage reçu, mo : taille totale en Mo. @type {(ok: boolean, have: number, pc: number, mo: number) => string} */
function texteHorsLigne(ok, have, pc, mo) {
  if (horsLigneEnCours) return 'Téléchargement…';
  if (ok) return 'Mettre à jour';
  if (have) return `Reprendre (${pc} %)`;
  return `Télécharger (${mo} Mo)`;
}
export async function afficherHorsLigne() {
  const b = $('#layOff');
  if (!EN_LIGNE_HTTPS || !('caches' in window)) {
    b.hidden = true;
    return;
  }
  b.hidden = false;
  const { have, mo, ok, pc } = await etatHorsLigne();
  b.innerHTML = html`<h4>Carte détaillée hors ligne ${ok && html`<span class="small">✓ prête</span>`}</h4>
    <p class="small">Plan détaillé le long des pistes, sans réseau. À faire en wifi.</p>
    <div class="row nowrap">
      <button class="btn ${ok ? 'ghost' : 'acc'} f1" id="offDl">${texteHorsLigne(ok, have, pc, mo)}</button
      >${have > 0 && !horsLigneEnCours && html`<button class="btn ghost" id="offRm">Effacer</button>`}
    </div>
    <div class="offbar" ${have && !ok ? '' : brut(' hidden')} id="offBar"><i data-w="${pc}"></i></div>
    <div class="small" id="offP"></div>`;
  largeurBarres(b);
  $('#offDl').onclick = () => telechargerHorsLigne();
  if ($('#offRm'))
    $('#offRm').onclick = async () => {
      if (horsLigneEnCours) return;
      await caches.delete('tvi-tiles-pack');
      afficherHorsLigne();
    };
}
export let horsLigneEnCours = false;
export let DELAI_TUILE = 15000; // une tuile qui ne répond pas en 15 s est comptée en échec (réseau qui « pend »)
const ECHECS_MAX = 12; // échecs de suite : le réseau est perdu, inutile d'attendre 15 s chacune des 1 500 images
// écran allumé pendant le téléchargement : en veille, l'iPhone le coupe
/** @type {WakeLockSentinel | null} */
let verrou = null;
let verrouDemande = false; // une seule demande à la fois : la seconde n'aurait jamais été rendue
async function garderAllume() {
  if (!horsLigneEnCours || verrouDemande || (verrou && !verrou.released)) return;
  verrouDemande = true;
  try {
    verrou = await navigator.wakeLock.request('screen');
    if (!horsLigneEnCours) eteindre(); // fini pendant la demande
  } catch (e) {} // refusé ou inconnu : le téléchargement continue tant que l'écran reste allumé
  verrouDemande = false;
}
function eteindre() {
  if (verrou) verrou.release().catch(() => {});
  verrou = null;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') garderAllume(); // iOS rend le verrou en arrière-plan
});
export async function telechargerHorsLigne(tiles = tuilesHorsLigne()) {
  if (horsLigneEnCours) return;
  horsLigneEnCours = true;
  garderAllume();
  let ok = 0,
    ko = 0,
    deSuite = 0,
    pc = 0,
    full = false,
    perdu = false;
  try {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch (e) {}
    if ($('#offDl')) {
      $('#offDl').disabled = true;
      $('#offDl').textContent = 'Téléchargement…';
    }
    if ($('#offRm')) $('#offRm').disabled = true;
    const c = await caches.open('tvi-tiles-pack');
    const have = new Set((await c.keys()).map(r => r.url));
    /** Adresses à télécharger. @type {string[]} */
    const U = tiles.flatMap(adressesTuile).filter(u => !have.has(u));
    const tot = tiles.length * 2,
      deja = tot - U.length;
    // l'avancement compte ce qui était déjà reçu ; la partie est relue à chaque fois : elle est redessinée si on
    // ferme puis rouvre les Calques
    const avancer = () => {
      pc = Math.floor(((deja + ok) / (tot || 1)) * 100);
      const p = $('#offP'),
        bar = $('#offBar');
      if (p) p.textContent = `${pc} %${ko ? ` · ${ko} échec${ko > 1 ? 's' : ''}` : ''}`;
      if (!bar) return;
      bar.hidden = false;
      bar.firstChild.style.width = pc + '%';
    };
    avancer();
    const job = async () => {
      while (U.length && !full && !perdu) {
        const u = U.shift();
        const ab = new AbortController(),
          to = setTimeout(() => ab.abort(), DELAI_TUILE);
        try {
          // cache: 'no-store' : le service worker laisse passer la requête sans garder sa propre copie
          // (sinon chaque tuile était stockée deux fois)
          const r = await fetch(u, { mode: 'cors', cache: 'no-store', signal: ab.signal });
          // une réponse 200 qui n'est pas une image (page d'erreur, XML) n'est pas gardée hors ligne
          if (r.ok && (r.headers.get('content-type') || '').startsWith('image/')) {
            await c.put(u, r);
            ok++;
            deSuite = 0;
          } else {
            ko++;
            deSuite++;
          }
        } catch (e) {
          if (e && e.name === 'QuotaExceededError') full = true;
          else {
            ko++;
            deSuite++;
          }
        } finally {
          clearTimeout(to);
        }
        if (deSuite >= ECHECS_MAX) perdu = true;
        avancer();
      }
    };
    await Promise.all([job(), job(), job(), job()]);
  } catch (e) {
    ko++;
  } finally {
    // quoi qu'il arrive, le bouton redevient utilisable (relancer ou effacer)
    horsLigneEnCours = false;
    eteindre();
  }
  if (full) avertir('Mémoire du téléphone pleine : téléchargement arrêté. Libérez de la place puis touchez Reprendre');
  else if (perdu) avertir(`Réseau perdu : arrêté à ${pc} %. Ce qui est reçu est gardé, touchez Reprendre plus tard`);
  else if (ko) avertir(`Terminé avec ${ko} échec${ko > 1 ? 's' : ''} : touchez Reprendre avec un meilleur réseau`);
  else avertir('Détail hors ligne enregistré');
  afficherHorsLigne();
}

// Partie des Calques redessinée à leur ouverture (posé une fois par initialiserHorsLigne(), appelée par js/main.js)
export function initialiserHorsLigne() {
  $('#layBtn').addEventListener('click', () =>
    setTimeout(() => {
      if ($('#lay').classList.contains('on')) afficherHorsLigne();
    }, 0)
  );
}
