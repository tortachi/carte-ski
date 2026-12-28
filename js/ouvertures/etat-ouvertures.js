// @ts-check
/*
 * Ouvertures des remontées dans l'appli : dernier état publié (« tvi3.ouv »), mes signalements du jour
 * (« tvi3.sig »), masque passé au calcul de trajet, et risque de vent du jour. Les calculs sont dans
 * js/logique/ouvertures.js et js/logique/vent.js ; ici, on leur passe les données de l'appli.
 * Prévient par l'événement 'ouvertures' quand quelque chose change.
 */
import { REMONTEES_EXPOSEES } from '../base/constantes.js';
import { signaler } from '../base/evenements.js';
import { cle } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui, DECALAGE_ESSAI, maintenant, minutesMaintenant } from '../base/temps.js';
import { REGLAGES, REMONTEES } from '../etat.js';
import {
  ajouterSignalement,
  ageEtat,
  etatFrais,
  etatsRetenus,
  lireSignalements,
  masqueRemontees,
  retirerSignalement,
  validerEtat
} from '../logique/ouvertures.js';
import { masqueExposees, risqueVent } from '../logique/vent.js';
import { METEO, valeurMeteo } from '../meteo/meteo.js';

/** @typedef {import('../logique/ouvertures.js').EtatPublie} EtatPublie */
/** @typedef {import('../logique/ouvertures.js').EtatRetenu} EtatRetenu */
/** @typedef {import('../logique/ouvertures.js').MasqueRemontees} MasqueRemontees */

const CLE_ETAT = 'tvi3.ouv',
  CLE_SIG = 'tvi3.sig';
const enLigne = () => typeof navigator === 'undefined' || navigator.onLine !== false;
/** @type {Set<string> | null} */
let ids = null;
// identifiants des remontées de data.json (connus une fois data.json lu)
export const idsRemontees = () => {
  if (!ids || ids.size !== REMONTEES.length) ids = new Set(REMONTEES.map(l => l.id));
  return ids;
};

/* ---------------- Dernier état publié ---------------- */
// recu : heure de réception (ms) ; revalidé à la lecture (stockage modifiable à la main)
/** @type {{ recu: number, etat: EtatPublie } | null} */
let auto = null;
let autoLu = false;
function etatPublie() {
  if (!autoLu && REMONTEES.length) {
    autoLu = true;
    const b = lire(CLE_ETAT, null);
    const v = b && validerEtat(b.etat, idsRemontees(), Date.now() + 864e5);
    auto = v && v.ok ? { recu: +b.recu || 0, etat: v.etat } : null;
  }
  return auto;
}
// Nouvel état reçu et déjà validé. Un état plus ancien que celui qu'on a (cache du réseau) est ignoré.
/** @type {(etat: EtatPublie) => boolean} */
export function enregistrerEtatPublie(etat) {
  const avant = etatPublie();
  if (avant && Date.parse(avant.etat.genere) > Date.parse(etat.genere)) return false;
  auto = { recu: Date.now(), etat };
  ecrire(CLE_ETAT, auto);
  changement();
  return true;
}

/* ---------------- Mes signalements du jour ---------------- */
export const signalements = () => lireSignalements(lire(CLE_SIG, null), aujourdhui(), idsRemontees());
// e : 'f' je la vois fermée, 'o' je la vois ouverte
/** @type {(id: string, e: 'f' | 'o') => void} */
export function signalerRemontee(id, e) {
  if (!idsRemontees().has(id) || (e !== 'f' && e !== 'o')) return;
  ecrire(CLE_SIG, ajouterSignalement(signalements(), aujourdhui(), id, e, minutesMaintenant()));
  changement();
}
/** @type {(id: string) => void} */
export function annulerSignalement(id) {
  ecrire(CLE_SIG, retirerSignalement(signalements(), id));
  changement();
}

/* ---------------- État retenu et masque du calcul de trajet ---------------- */
let version = 0;
/** @type {{ cle: string, retenus: Map<string, EtatRetenu>, masque: MasqueRemontees | null, signature: string }} */
let memo = { cle: '', retenus: new Map(), masque: null, signature: '' };
function changement() {
  version++;
  signaler('ouvertures');
}
// réglage changé (Séjour › Réglages) : tout ce qui dépend des ouvertures ou du vent est recalculé
export const ouverturesChangees = changement;
// Recalculé au plus une fois par minute (l'état publié vieillit) ou après un changement.
function calculer() {
  const minute = Math.floor(maintenant() / 60e3),
    k = [version, minute, REMONTEES.length, REGLAGES.ouvLive, !!DECALAGE_ESSAI, enLigne()].join('|');
  if (memo.cle === k) return memo;
  const a = REGLAGES.ouvLive ? etatPublie() : null;
  const retenus = etatsRetenus({
    auto: a && a.etat,
    sig: signalements(),
    essai: !!DECALAGE_ESSAI,
    maintenantMs: Date.now(),
    enLigne: enLigne()
  });
  const masque = retenus.size ? masqueRemontees(REMONTEES, retenus) : null;
  const signature = masque
    ? [masque.fermee.join(''), masque.debut.join(','), masque.fin.join(','), masque.incertaine.join('')].join('|')
    : '';
  // même masque qu'avant : on garde le même objet, les calculs gardés en mémoire restent valables
  memo =
    signature === memo.signature ? { ...memo, cle: k, retenus } : { cle: k, retenus, masque, signature: signature };
  return memo;
}
// Masque pour js/logique/itineraire.js (null : seules les heures des réglages comptent)
export const masqueOuvertures = () => calculer().masque;
// Trajet prévu pour demain matin : les fermetures de ce soir et mes signalements du jour ne comptent plus, seules
// restent les remontées fermées pour la période
export function masqueDemain() {
  const x = new Map([...calculer().retenus].filter(([, r]) => r.e === 'x'));
  return x.size ? masqueRemontees(REMONTEES, x) : null;
}
// Change dès que le masque change : à mettre dans les clés des calculs gardés en mémoire
export const signatureOuvertures = () => calculer().signature;
// État retenu d'une remontée (fiche, carte) : { e, h, fin, source } ou undefined
/** @type {(id: string) => EtatRetenu | undefined} */
export const etatRemontee = id => calculer().retenus.get(id);

// Pour l'en-tête : d'où vient l'état et de quand il date
export function fraicheurOuvertures() {
  if (DECALAGE_ESSAI) return { niveau: 'essai' };
  const a = REGLAGES.ouvLive ? etatPublie() : null;
  if (!a) return { niveau: 'theorie' };
  const age = ageEtat(a.etat, Date.now());
  return {
    niveau: etatFrais(a.etat, Date.now(), enLigne()) ? (age <= 45 ? 'frais' : 'vieux') : 'theorie',
    genere: a.etat.genere,
    age,
    sources: a.etat.sources
  };
}

/* ---------------- Vent ---------------- */
/** @type {Uint8Array | null} */
let exposees = null;
// Risque de vent du jour (logique/vent.js), d'après les rafales prévues aux sommets (point météo 2)
export function risqueVentDuJour() {
  if (!REGLAGES.vent || !METEO) return { niveau: 0 };
  const age = (Date.now() - METEO.t) / 60e3;
  return { ...risqueVent(h => valeurMeteo(2, 'wind_gusts_10m', h * 60), minutesMaintenant(), age), age };
}
// Option du calcul de trajet pour le scénario « le vent ferme les remontées exposées », ou null
export function scenarioVent() {
  /** @type {any} */
  const r = risqueVentDuJour();
  if (r.niveau < 2) return null;
  if (!exposees || exposees.length !== REMONTEES.length) exposees = masqueExposees(REMONTEES, REMONTEES_EXPOSEES, cle);
  return { des: r.des, exposees };
}
