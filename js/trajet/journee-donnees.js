// @ts-check
/*
 * « Ma journée » : lecture et enregistrement (tvi3.journee), envoi par lien et journée reçue. Le lien garde la journée
 * après le « # » : le navigateur ne l'envoie pas au serveur du site.
 */
import { signaler } from '../base/evenements.js';
import {
  $,
  avertir,
  EST_IOS,
  estJour,
  heureTexte,
  html,
  installee,
  nomSur,
  objet,
  partager,
  tableau
} from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui, demain } from '../base/temps.js';
import { parId, REMONTEES, trouverElement } from '../etat.js';
import { etapeSure } from '../logique/journee.js';
import { departDemain } from './calcul.js';
/** @typedef {import('../logique/journee.js').EtapeJournee} EtapeJournee */
/** jour : jour prévu (« 2027-03-16 »), pour ne pas rappeler la journée d'hier ; deNom : nom du départ quand c'est une étape déjà faite. @typedef {{ de: string, deNom: string, dep: number, etapes: EtapeJournee[], jour: string }} Journee */
const CLE = 'tvi3.journee',
  LIEN = '#journee=',
  LIEN_MAX = 6000;
export const ETAPES_MAX = 8;
/** Les sommets étaient gardés par leur rang dans data.json, qui change quand les données changent. @type {(v: string) => string} */
const parIdentifiant = v => {
  const [, sorte, rang] = /^(lt|lb):(\d+)$/.exec(v) ?? [];
  return rang && REMONTEES[+rang] ? `${sorte}:${REMONTEES[+rang].id}` : v;
};
/** Un lieu qui n'existe plus ne donne pas d'étape. @type {(v: string) => boolean} */
const lieuConnu = v => {
  const a = v.slice(v.indexOf(':') + 1);
  if (/^(lt|lb|pt|pb):/.test(v)) return !!parId[a];
  if (/^[om]:/.test(v)) return !!trouverElement(a);
  return /^xy:-?[\d.]+,-?[\d.]+$/.test(v) || /^v:[a-z\d]+$/.test(v);
};
/** @type {(x: any) => Journee} */
function journeeSure(x) {
  const j = objet(x),
    etapes = tableau(j.etapes)
      .map(etapeSure)
      .flatMap(e => (e ? [{ ...e, v: parIdentifiant(e.v) }] : []))
      .filter(e => lieuConnu(e.v)),
    depuis = typeof j.de === 'string' ? parIdentifiant(j.de) : '',
    etape = lieuConnu(depuis);
  return {
    de: etape || depuis === 'gps:' ? depuis : 'home:',
    deNom: etape ? nomSur(j.deNom, 60, 'Étape précédente') : '',
    dep: Number.isFinite(j.dep) && j.dep >= 0 && j.dep < 1440 ? Math.round(j.dep) : 540,
    etapes: etapes.slice(0, ETAPES_MAX),
    jour: estJour(j.jour) ? j.jour : ''
  };
}
/** Des étapes à faire, ou seulement le retour. @type {(j: Journee) => boolean} */
export const commencee = j => j.etapes.length > 0 || !!j.deNom || j.de === 'gps:';
export const lireJournee = () => journeeSure(lire(CLE, {}));
/** @type {(j: Journee) => void} */
function enregistrer(j) {
  j.jour = departDemain(j.dep) ? demain() : aujourdhui();
  if (!ecrire(CLE, j)) avertir('Mémoire du téléphone pleine : journée non enregistrée', true);
  signaler('journee');
}
/** @type {(change: (j: Journee) => void) => void} */
export function modifierJournee(change) {
  const j = lireJournee();
  change(j);
  enregistrer(j);
}
/* ================= Envoyer sa journée ================= */
/** Lien vers la journée : un point perso, inconnu de l'autre téléphone, y devient un endroit de la carte. @type {(j: Journee) => string} */
function lienJournee(j) {
  const etapes = j.etapes.map(e => {
      const o = e.v.startsWith('m:') ? trouverElement(e.v.slice(2)) : null;
      return o ? { ...e, v: `xy:${o.x},${o.y}` } : e;
    }),
    // le départ n'est pas envoyé : chacun part de chez soi
    octets = new TextEncoder().encode(JSON.stringify({ dep: j.dep, etapes }));
  return location.origin + location.pathname + LIEN + encodeURIComponent(btoa(String.fromCharCode(...octets)));
}
export async function envoyerJournee() {
  const j = lireJournee(),
    texte = `Journée de ski, départ ${heureTexte(j.dep)} : ${j.etapes.map(e => e.n + (e.h === null ? '' : ' à ' + heureTexte(e.h))).join(', ')}`,
    url = lienJournee(j);
  await partager({ title: 'Ma journée de ski', text: texte, url }, 'Lien de la journée copié');
}
/** @type {Journee | null} */
let recue = null;
/** @type {(j: Journee) => void} */
function adopter(j) {
  enregistrer(j);
  avertir(
    EST_IOS && !installee()
      ? 'Journée reçue dans Safari. Pour l’avoir dans l’appli installée, copiez le message, puis « Coller un lien reçu »'
      : 'Journée reçue : elle est dans Aujourd’hui, « Construire ma journée »'
  );
  signaler('journee-recue');
}
/** Lien ouvert au démarrage, ou collé (donnees/coller-lien.js) : la journée du téléphone n'est remplacée qu'avec un accord. @type {(lien?: string) => void} */
export function lireJourneeRecue(lien = location.hash) {
  if (!lien.startsWith(LIEN)) return;
  const texte = lien.slice(LIEN.length);
  if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
  /** @type {Journee | null} */
  let j = null;
  try {
    if (texte.length <= LIEN_MAX) {
      const octets = Uint8Array.from(atob(decodeURIComponent(texte)), c => c.charCodeAt(0));
      j = journeeSure({ ...JSON.parse(new TextDecoder().decode(octets)), de: 'home:' });
      j.etapes = j.etapes.map(e => ({ ...e, n: nomSur(e.n, 60, 'Étape') }));
    }
  } catch (e) {} // lien coupé ou abîmé : message ci-dessous
  if (!j?.etapes.length) return void avertir('Lien de journée illisible : demandez à l’autre de le renvoyer', true);
  if (!lireJournee().etapes.length) return adopter(j);
  recue = j;
  $('#jrnInTxt').innerHTML = html`Reçue : ${j.etapes.map(e => e.n).join(', ')}. La vôtre sera effacée si vous la
  remplacez.`;
  $('#dlgJrnIn').classList.add('on');
}
/** Boutons de la fenêtre (posés une fois, par initialiserJournee). */
export function initialiserJourneeRecue() {
  $('#jrnInYes').onclick = () => {
    if (recue) adopter(recue);
    recue = null;
    $('#dlgJrnIn').classList.remove('on');
  };
  $('#jrnInNo').onclick = () => {
    recue = null;
    $('#dlgJrnIn').classList.remove('on');
  };
}
