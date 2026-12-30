// @ts-check
/*
 * Événements de l'appli : un module signale qu'une chose a changé, par exemple signaler('aujourdhui') après
 * avoir modifié la journée prévue ; les écrans qui s'y sont abonnés au chargement, par exemple
 * ecouter('aujourdhui', afficherAujourdhui), se redessinent.
 *
 * Pourquoi : sans cela, la carte ou le GPS devaient importer les écrans pour les redessiner, et les écrans
 * importaient la carte et le GPS : des dépendances circulaires (A importe B qui importe A), fragiles et
 * difficiles à suivre. Avec les événements, les imports vont toujours des écrans vers les couches du
 * dessous (le test « dépendances » de tests/code.test.mjs le vérifie).
 *
 * Liste des événements (nom → qui l'écoute) :
 *  'ecran' (écran affiché, écran demandé) → chaque écran (quandEcran, ecrans/navigation.js) et la carte
 *  'aujourdhui'          → écran « Aujourd'hui », redessiné s'il est affiché (aujourdhui/ecran.js)
 *  'heure-limite'        → carte « Rentrer à la maison » : heure limite recalculée (aujourdhui/cartes.js)
 *  'sejour', 'carnet'    → écran Séjour et son carnet (ecrans/reglages.js, ecrans/carnet.js)
 *  'liste'               → liste « Chercher » (ecrans/chercher.js)
 *  'mes-points'          → un point perso ajouté ou retiré : carte, listes de lieux, Séjour
 *  'fiche' (id)          → ouvre la fiche d'une piste, d'une remontée, d'un point ou de « Ma position »
 *  'carte-bougee'        → après un zoom ou un déplacement : étiquettes, fond, flèches du trajet
 *  'carte-touchee' (événement, élément touché) → fiche, lieu choisi ou point ajouté (carte/toucher-carte.js)
 *  'lieu-choisi' (De/À, x, y) → point touché sur la carte pour un trajet (trajet/lieux.js)
 *  'trajet'              → calculer le trajet (trajet/resultat.js)
 *  'calculer-trajet'     → ouvrir la partie Trajet de l'écran Aujourd'hui, puis calculer (ecrans/itineraire.js)
 *  'preferences'         → préférence de trajet ou pistes évitées changées : options d'« Aller à… », fiche, journée (trajet/)
 *  'etape-choisie' (lieu, nom) → étape ajoutée à la journée (trajet/journee.js)
 *  'guidage-fin'         → guidage arrêté : il n'est plus à reprendre (gps/reprise-guidage.js)
 *  'guidage-arrive' (options du guidage) → étape de la journée atteinte (trajet/journee.js)
 *  'journee'             → journée changée : carte « Prochaine étape » (trajet/prochaine-etape.js)
 *  'journee-recue'       → journée reçue par lien : affichée (trajet/journee.js)
 *  'position'            → nouvelle position GPS : guidage, alerte de retour (gps/)
 *  'gps-arret'           → GPS arrêté : fin du guidage et de l'écran noir (gps/)
 *  'alerte-retour'       → il est temps de rentrer : l'écran noir se rallume (gps/ecran-noir.js)
 *  'trace-en-cours' (reprise) → trace démarrée ou allongée (gps/traces.js) ; reprise : après un rechargement (gps/ecran-noir.js)
 *  'trace-finie'         → enregistrement arrêté : rythme mesuré de nouveau (gps/rythme.js)
 *  'ouvertures'          → état des remontées reçu ou signalé : carte, trajet, guidage (ouvertures/)
 *  'schema'              → plan schématique ouvert : remontées fermées marquées (ouvertures/carte-ouvertures.js)
 */
const abonnes = new Map();

// f sera appelée à chaque signaler(nom, …), avec les mêmes arguments
/**
 * @param {string} nom
 * @param {(...args: any[]) => void} f
 */
export function ecouter(nom, f) {
  if (!abonnes.has(nom)) abonnes.set(nom, []);
  abonnes.get(nom).push(f);
}

// prévient tous les abonnés de nom, dans l'ordre où ils se sont abonnés. Un abonné qui plante ne prive pas les suivants
// (une erreur du guidage faisait taire l'alerte de retour) ; son erreur est relancée à part, pour le journal (erreurs.js)
/**
 * @param {string} nom
 * @param {...any} args
 */
export function signaler(nom, ...args) {
  for (const f of abonnes.get(nom) || [])
    try {
      f(...args);
    } catch (e) {
      queueMicrotask(() => {
        throw e;
      });
    }
}
