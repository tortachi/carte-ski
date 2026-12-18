// @ts-check
/*
 * Ouvertures réelles des remontées : validation du fichier publié par l'automatisation « État des remontées »
 * (tools/etat/), signalements faits sur le téléphone, et choix de l'état retenu pour chaque remontée.
 * Sans affichage ni état global : tout est passé en paramètre, testé dans Node (tests/logique.test.mjs).
 *
 * D'où vient l'état d'une remontée, du plus fort au plus faible :
 *  1. mon signalement du jour (« Je la vois fermée / ouverte ») ;
 *  2. l'état publié, s'il est récent (FRAIS_EN_LIGNE minutes avec du réseau, FRAIS_HORS_LIGNE sans) ;
 *  3. sinon rien : le calcul de trajet garde les heures de js/base/saison.js et des réglages.
 * En mode essai, l'état publié est ignoré (il ne correspond pas au jour simulé).
 *
 * Le fichier publié (format 1) :
 *   { v: 1, genere: "2027-03-21T09:42:00+01:00",
 *     sources: { tignes: { ok: true, lu: "…", n: 62 }, val: { ok: false, erreur: "indisponible" } },
 *     remontees: { "l:toviere": { e: "f" }, "l:tsd6 grattalu": { e: "p", h: "09:10", fin: "16:15" } } }
 * Une remontée absente du fichier est inconnue, jamais fermée.
 */
import { enMinutes, estHeure } from '../base/outils.js';

/**
 * o ouverte, f fermée, p prévue (ouvre à h), r retardée, s suspendue (souvent le vent, peut rouvrir),
 * x fermée pour la période, ? suivie par la source mais absente de sa page ce jour-là.
 * @typedef {'o'|'f'|'p'|'r'|'s'|'x'|'?'} CodeEtat
 */
/** @typedef {{ e: CodeEtat, h?: string, fin?: string }} EtatRemontee */
/** @typedef {{ ok: boolean, lu?: string, n?: number, erreur?: string }} EtatSource */
/**
 * @typedef {object} EtatPublie
 * @property {1} v
 * @property {string} genere heure de fabrication (ISO 8601 avec décalage horaire)
 * @property {Record<string, EtatSource>} sources
 * @property {Record<string, EtatRemontee>} remontees clé = id de data.json
 */
/**
 * Signalements du jour, enregistrés sous « tvi3.sig » : jour = AAAA-MM-JJ, a = minutes depuis minuit.
 * @typedef {{ jour: string, s: Record<string, { e: 'f'|'o', a: number }> }} Signalements
 */
/**
 * État retenu pour une remontée.
 * @typedef {{ e: CodeEtat, h?: string, fin?: string, source: 'sig'|'auto' }} EtatRetenu
 */
/**
 * Masque utilisé par le calcul de trajet, indexé comme la liste des remontées.
 * @typedef {object} MasqueRemontees
 * @property {Uint8Array} fermee 1 = inutilisable
 * @property {Int16Array} debut ouverture en minutes (-1 = heure habituelle)
 * @property {Int16Array} fin fermeture en minutes (-1 = heure des réglages)
 * @property {Uint8Array} incertaine 1 = état douteux : petite pénalité pour préférer un trajet sûr
 */

export const CODES_ETAT = /** @type {CodeEtat[]} */ (['o', 'f', 'p', 'r', 's', 'x', '?']);
// codes qui rendent une remontée inutilisable pour le calcul de trajet
export const CODES_FERMES = new Set(['f', 's', 'x']);
// âge maximal de l'état publié, en minutes, pour s'y fier (les tâches planifiées de GitHub ont du retard)
export const FRAIS_EN_LIGNE = 45;
export const FRAIS_HORS_LIGNE = 180;
// pénalité d'une remontée à l'état douteux, en secondes : à durée égale, on préfère un trajet vérifié
export const PENALITE_INCERTAINE = 180;
// au-delà, le fichier est refusé : il en compte une centaine en pratique
const MAX_REMONTEES = 400,
  MAX_SOURCES = 8,
  // un fichier daté de plus de 10 minutes dans le futur est faux (ou l'horloge du téléphone l'est)
  AVANCE_MAX = 10 * 60e3;

const estObjet = o => !!o && typeof o === 'object' && !Array.isArray(o);
const texteCourt = (s, n) => typeof s === 'string' && s.length > 0 && s.length <= n;
const dateIso = s => texteCourt(s, 40) && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(s);

/**
 * Vérifie le fichier publié et en refait une copie propre (seuls les champs connus, aux formats attendus).
 * Une seule anomalie suffit à refuser tout le fichier : on garde alors l'état précédent.
 * @param {unknown} json fichier lu (JSON.parse)
 * @param {Set<string>} idsConnus identifiants des remontées de data.json
 * @param {number} maintenantMs heure du téléphone (Date.now())
 * @returns {{ ok: true, etat: EtatPublie } | { ok: false, raison: string }}
 */
export function validerEtat(json, idsConnus, maintenantMs) {
  if (!estObjet(json)) return { ok: false, raison: 'pas un objet' };
  const o = /** @type {Record<string, any>} */ (json);
  if (o.v !== 1) return { ok: false, raison: 'format inconnu' };
  if (!dateIso(o.genere) || !isFinite(Date.parse(o.genere))) return { ok: false, raison: 'date absente' };
  if (Date.parse(o.genere) > maintenantMs + AVANCE_MAX) return { ok: false, raison: 'date dans le futur' };
  if (!estObjet(o.sources) || !estObjet(o.remontees)) return { ok: false, raison: 'parties manquantes' };
  // objets sans prototype : une clé « constructor » ou « toString » reste une simple donnée
  const sources = /** @type {Record<string, EtatSource>} */ (Object.create(null));
  const ks = Object.keys(o.sources);
  if (ks.length > MAX_SOURCES) return { ok: false, raison: 'trop de sources' };
  for (const k of ks) {
    const s = o.sources[k];
    if (!/^[a-z]{1,12}$/.test(k) || !estObjet(s) || typeof s.ok !== 'boolean') return { ok: false, raison: 'source' };
    /** @type {EtatSource} */
    const c = { ok: s.ok };
    if (s.lu !== undefined) {
      if (!dateIso(s.lu)) return { ok: false, raison: 'source' };
      c.lu = s.lu;
    }
    if (s.n !== undefined) {
      if (!Number.isInteger(s.n) || s.n < 0 || s.n > MAX_REMONTEES) return { ok: false, raison: 'source' };
      c.n = s.n;
    }
    if (s.erreur !== undefined) {
      if (!texteCourt(s.erreur, 80)) return { ok: false, raison: 'source' };
      c.erreur = s.erreur;
    }
    sources[k] = c;
  }
  const remontees = /** @type {Record<string, EtatRemontee>} */ (Object.create(null));
  const ids = Object.keys(o.remontees);
  if (ids.length > MAX_REMONTEES) return { ok: false, raison: 'trop de remontées' };
  for (const id of ids) {
    const r = o.remontees[id];
    if (!idsConnus.has(id) || !Object.hasOwn(o.remontees, id)) return { ok: false, raison: 'remontée inconnue' };
    if (!estObjet(r) || !CODES_ETAT.includes(r.e)) return { ok: false, raison: 'état' };
    /** @type {EtatRemontee} */
    const c = { e: r.e };
    for (const k of /** @type {const} */ (['h', 'fin'])) {
      if (r[k] === undefined) continue;
      if (!estHeure(r[k])) return { ok: false, raison: 'heure' };
      c[k] = r[k];
    }
    remontees[id] = c;
  }
  return { ok: true, etat: { v: 1, genere: o.genere, sources, remontees } };
}

/**
 * Âge de l'état publié, en minutes (0 si daté un peu dans le futur).
 * @param {EtatPublie} etat
 * @param {number} maintenantMs
 */
export const ageEtat = (etat, maintenantMs) => Math.max(0, (maintenantMs - Date.parse(etat.genere)) / 60e3);

/**
 * L'état publié est-il assez récent pour s'y fier ?
 * @param {EtatPublie | null} etat
 * @param {number} maintenantMs
 * @param {boolean} enLigne
 */
export const etatFrais = (etat, maintenantMs, enLigne) =>
  !!etat && ageEtat(etat, maintenantMs) <= (enLigne ? FRAIS_EN_LIGNE : FRAIS_HORS_LIGNE);

/* ---------------- Signalements du jour ---------------- */

/**
 * Relit les signalements enregistrés : ceux d'un autre jour, ou mal formés, sont oubliés.
 * @param {unknown} brut valeur lue dans le stockage
 * @param {string} jour aujourd'hui, AAAA-MM-JJ (heure de Paris, simulée en mode essai)
 * @param {Set<string>} idsConnus
 * @returns {Signalements}
 */
export function lireSignalements(brut, jour, idsConnus) {
  /** @type {Signalements} */
  const vide = { jour, s: {} };
  if (!estObjet(brut)) return vide;
  const b = /** @type {Record<string, any>} */ (brut);
  if (b.jour !== jour || !estObjet(b.s)) return vide;
  for (const [id, v] of Object.entries(b.s))
    if (
      idsConnus.has(id) &&
      estObjet(v) &&
      (v.e === 'f' || v.e === 'o') &&
      Number.isInteger(v.a) &&
      v.a >= 0 &&
      v.a < 1440
    )
      vide.s[id] = { e: v.e, a: v.a };
  return vide;
}

/**
 * Nouveaux signalements avec celui-ci (sans modifier l'ancien objet).
 * @param {Signalements} sig
 * @param {string} jour
 * @param {string} id
 * @param {'f'|'o'} e
 * @param {number} minutes
 * @returns {Signalements}
 */
export function ajouterSignalement(sig, jour, id, e, minutes) {
  const s = sig.jour === jour ? { ...sig.s } : {};
  s[id] = { e, a: Math.max(0, Math.min(1439, Math.floor(minutes))) };
  return { jour, s };
}

/**
 * @param {Signalements} sig
 * @param {string} id
 * @returns {Signalements}
 */
export function retirerSignalement(sig, id) {
  const s = { ...sig.s };
  delete s[id];
  return { jour: sig.jour, s };
}

/* ---------------- État retenu ---------------- */

/**
 * État retenu pour chaque remontée connue (absente du résultat = rien de mieux que les heures habituelles).
 * @param {object} p
 * @param {EtatPublie | null} p.auto dernier état publié valide
 * @param {Signalements} p.sig signalements du jour (déjà relus par lireSignalements)
 * @param {boolean} p.essai mode essai : l'état publié est ignoré
 * @param {number} p.maintenantMs
 * @param {boolean} p.enLigne
 * @returns {Map<string, EtatRetenu>}
 */
export function etatsRetenus({ auto, sig, essai, maintenantMs, enLigne }) {
  /** @type {Map<string, EtatRetenu>} */
  const m = new Map();
  if (!essai && auto && etatFrais(auto, maintenantMs, enLigne))
    for (const [id, r] of Object.entries(auto.remontees)) m.set(id, { ...r, source: 'auto' });
  for (const [id, v] of Object.entries(sig.s)) {
    const avant = m.get(id);
    // « je la vois ouverte » : on garde les heures publiées, seul l'état change
    m.set(id, { ...(avant || {}), e: v.e, source: 'sig' });
  }
  return m;
}

/**
 * Masque pour le calcul de trajet (js/logique/itineraire.js).
 * @param {{ id: string }[]} remontees liste des remontées, dans l'ordre de data.json
 * @param {Map<string, EtatRetenu>} retenus
 * @returns {MasqueRemontees}
 */
export function masqueRemontees(remontees, retenus) {
  const n = remontees.length,
    M = {
      fermee: new Uint8Array(n),
      debut: new Int16Array(n).fill(-1),
      fin: new Int16Array(n).fill(-1),
      incertaine: new Uint8Array(n)
    };
  remontees.forEach((l, i) => {
    const r = retenus.get(l.id);
    if (!r) return;
    if (CODES_FERMES.has(r.e)) M.fermee[i] = 1;
    // signalée ouverte : les heures publiées restent valables, mais pas un éventuel retard
    if (r.h && r.e !== 'o') M.debut[i] = /** @type {number} */ (enMinutes(r.h));
    if (r.fin) M.fin[i] = /** @type {number} */ (enMinutes(r.fin));
    if (r.e === '?' || (r.e === 'r' && !r.h)) M.incertaine[i] = 1;
  });
  return M;
}

/**
 * Le trajet (liste d'arêtes du réseau) passe-t-il par une remontée désormais fermée ? Renvoie l'indice
 * de la première remontée fermée rencontrée à partir de l'étape « depuis », ou -1.
 * @param {{ ty: ArrayLike<number>, rf: ArrayLike<number> }} G réseau (types et références des arêtes)
 * @param {number[]} chemin arêtes du trajet
 * @param {number} depuis indice de l'étape en cours dans chemin
 * @param {MasqueRemontees} M
 */
export function remonteeFermeeSurTrajet(G, chemin, depuis, M) {
  for (let k = Math.max(0, depuis); k < chemin.length; k++) {
    const j = chemin[k],
      t = G.ty[j];
    if ((t === 1 || t === 3) && M.fermee[G.rf[j]]) return G.rf[j];
  }
  return -1;
}
