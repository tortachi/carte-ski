// Service worker : carte utilisable hors-ligne. Version bd55039cea
// Fichier généré par tools/build-sw.mjs : ne pas modifier à la main.
const V='ski-bd55039cea';
const CORE=["./","css/base.css","css/carte.css","css/ecrans.css","css/etats.css","css/fonts.css","css/fonts/OFL.txt","css/fonts/barlow-condensed-latin-600-normal.woff2","css/fonts/barlow-condensed-latin-700-normal.woff2","css/fonts/barlow-latin-400-normal.woff2","css/fonts/barlow-latin-500-normal.woff2","css/fonts/barlow-latin-600-normal.woff2","css/fonts/barlow-latin-700-normal.woff2","css/ouvertures.css","css/panneaux.css","css/schema.css","css/utilitaires.css","css/vue3d.css","data.json","graph.json","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","js/appli/mise-a-jour.js","js/appli/nouveautes.js","js/aujourdhui/cartes.js","js/aujourdhui/demain.js","js/aujourdhui/ecran.js","js/aujourdhui/installation.js","js/aujourdhui/pret.js","js/aujourdhui/rendez-vous.js","js/base/constantes.js","js/base/erreurs.js","js/base/evenements.js","js/base/nouveautes.js","js/base/outils.js","js/base/plan-officiel.js","js/base/saison.js","js/base/stockage.js","js/base/temps.js","js/carte/calques.js","js/carte/deplacement.js","js/carte/dessin.js","js/carte/fiche.js","js/carte/fonds.js","js/carte/geometrie.js","js/carte/panneau.js","js/carte/relief.js","js/demarrage.js","js/donnees/essai.js","js/donnees/fenetres.js","js/donnees/journal.js","js/donnees/onglets.js","js/donnees/place.js","js/donnees/retour.js","js/donnees/sauvegarde.js","js/ecrans/affaires.js","js/ecrans/carnet.js","js/ecrans/chercher.js","js/ecrans/idees.js","js/ecrans/navigation.js","js/ecrans/reglages.js","js/ecrans/sos.js","js/etat.js","js/gps/alerte-retour.js","js/gps/guidage.js","js/gps/partage.js","js/gps/suivi.js","js/gps/traces.js","js/logique/cache-local.js","js/logique/conditions-locales.js","js/logique/gps.js","js/logique/itineraire.js","js/logique/ouvertures.js","js/logique/reseau.js","js/logique/retour.js","js/logique/schema.js","js/logique/soleil.js","js/logique/vent.js","js/main.js","js/meteo/journee-calcul.js","js/meteo/journee.js","js/meteo/meteo.js","js/meteo/soleil-neige.js","js/ouvertures/carte-ouvertures.js","js/ouvertures/etat-ouvertures.js","js/ouvertures/interface.js","js/ouvertures/recuperation.js","js/ouvertures/trajet-ouvertures.js","js/resume/fraicheur.js","js/resume/image.js","js/schema/dessin-schema.js","js/schema/vue-schema.js","js/ski/derniere-descente.js","js/ski/planning.js","js/ski/plus-proche.js","js/trajet/calcul.js","js/trajet/etapes.js","js/trajet/lieux.js","js/trajet/navettes.js","js/trajet/resultat.js","js/trajet/trace.js","js/vue3d/calques.js","js/vue3d/commun.js","js/vue3d/details.js","js/vue3d/panorama.js","js/vue3d/rendu.js","js/vue3d/scene.js","js/vue3d/survol.js","js/vue3d/toucher.js","js/vue3d/vue-3d.js","manifest.webmanifest","relief.png","vendor/three.js"];
const REST=["fond/ortho_0_0.webp","fond/ortho_0_1.webp","fond/ortho_0_2.webp","fond/ortho_0_3.webp","fond/ortho_1_0.webp","fond/ortho_1_1.webp","fond/ortho_1_2.webp","fond/ortho_1_3.webp","fond/ortho_2_0.webp","fond/ortho_2_1.webp","fond/ortho_2_2.webp","fond/ortho_2_3.webp","fond/ortho_3_0.webp","fond/ortho_3_1.webp","fond/ortho_3_2.webp","fond/ortho_3_3.webp","fond/ortho_3d.webp","fond/ortho_h0_0.webp","fond/ortho_h0_1.webp","fond/ortho_h0_2.webp","fond/ortho_h0_3.webp","fond/ortho_h0_4.webp","fond/ortho_h0_5.webp","fond/ortho_h1_0.webp","fond/ortho_h1_1.webp","fond/ortho_h1_2.webp","fond/ortho_h1_3.webp","fond/ortho_h1_4.webp","fond/ortho_h1_5.webp","fond/ortho_h2_0.webp","fond/ortho_h2_1.webp","fond/ortho_h2_2.webp","fond/ortho_h2_3.webp","fond/ortho_h2_4.webp","fond/ortho_h2_5.webp","fond/ortho_h3_0.webp","fond/ortho_h3_1.webp","fond/ortho_h3_2.webp","fond/ortho_h3_3.webp","fond/ortho_h3_4.webp","fond/ortho_h3_5.webp","fond/ortho_h4_0.webp","fond/ortho_h4_1.webp","fond/ortho_h4_2.webp","fond/ortho_h4_3.webp","fond/ortho_h4_4.webp","fond/ortho_h4_5.webp","fond/ortho_h5_0.webp","fond/ortho_h5_1.webp","fond/ortho_h5_2.webp","fond/ortho_h5_3.webp","fond/ortho_h5_4.webp","fond/ortho_h5_5.webp","fond/ortho_h6_0.webp","fond/ortho_h6_1.webp","fond/ortho_h6_2.webp","fond/ortho_h6_3.webp","fond/ortho_h6_4.webp","fond/ortho_h6_5.webp","fond/ortho_lo.webp","fond/plan_0_0.webp","fond/plan_0_1.webp","fond/plan_0_2.webp","fond/plan_0_3.webp","fond/plan_1_0.webp","fond/plan_1_1.webp","fond/plan_1_2.webp","fond/plan_1_3.webp","fond/plan_2_0.webp","fond/plan_2_1.webp","fond/plan_2_2.webp","fond/plan_2_3.webp","fond/plan_3_0.webp","fond/plan_3_1.webp","fond/plan_3_2.webp","fond/plan_3_3.webp","fond/plan_3d.webp","fond/plan_h0_0.webp","fond/plan_h0_1.webp","fond/plan_h0_2.webp","fond/plan_h0_3.webp","fond/plan_h0_4.webp","fond/plan_h0_5.webp","fond/plan_h1_0.webp","fond/plan_h1_1.webp","fond/plan_h1_2.webp","fond/plan_h1_3.webp","fond/plan_h1_4.webp","fond/plan_h1_5.webp","fond/plan_h2_0.webp","fond/plan_h2_1.webp","fond/plan_h2_2.webp","fond/plan_h2_3.webp","fond/plan_h2_4.webp","fond/plan_h2_5.webp","fond/plan_h3_0.webp","fond/plan_h3_1.webp","fond/plan_h3_2.webp","fond/plan_h3_3.webp","fond/plan_h3_4.webp","fond/plan_h3_5.webp","fond/plan_h4_0.webp","fond/plan_h4_1.webp","fond/plan_h4_2.webp","fond/plan_h4_3.webp","fond/plan_h4_4.webp","fond/plan_h4_5.webp","fond/plan_h5_0.webp","fond/plan_h5_1.webp","fond/plan_h5_2.webp","fond/plan_h5_3.webp","fond/plan_h5_4.webp","fond/plan_h5_5.webp","fond/plan_h6_0.webp","fond/plan_h6_1.webp","fond/plan_h6_2.webp","fond/plan_h6_3.webp","fond/plan_h6_4.webp","fond/plan_h6_5.webp","fond/plan_lo.webp","sun/o0800.png","sun/o0830.png","sun/o0900.png","sun/o0930.png","sun/o1000.png","sun/o1030.png","sun/o1100.png","sun/o1130.png","sun/o1200.png","sun/o1230.png","sun/o1300.png","sun/o1330.png","sun/o1400.png","sun/o1430.png","sun/o1500.png","sun/o1530.png","sun/o1600.png","sun/o1630.png","sun/o1700.png","sun/o1730.png","sun/o1800.png"];
// constantes V = nom du cache de cette version, CORE = fichiers indispensables, REST = fonds et calques).
//
// Rôle : rendre l'appli utilisable sans réseau. À l'installation, tous les fichiers du site sont rangés dans
// le cache de cette version ; ensuite, chaque fichier demandé par la page est servi depuis ce cache.
//
// Mise à jour : une nouvelle version téléchargée attend (état « waiting ») au lieu de prendre la main tout de
// suite. Sinon la page ouverte, qui tourne avec l'ancien code, recevrait les fichiers de la nouvelle version
// qu'elle charge plus tard (three.js, vue 3D, calques) alors que l'ancien cache serait déjà effacé. C'est la
// page qui envoie 'skip' à un moment sûr (démarrage, passage en arrière-plan, bouton « Version ») puis se
// recharge aussitôt (voir la section « Mise à jour » de js/appli/mise-a-jour.js).
//
// SKIP_MSG marque les caches dont la page sait envoyer 'skip' : face à une version plus ancienne qui ne le
// sait pas, on prend la main tout de suite, comme avant, sinon la nouvelle version n'arriverait jamais.
//
// sw.js lui-même n'est jamais mis en cache ici : le bouton « Version » le télécharge avec ?v=<heure>, ce qui
// ajoutait une copie de plus au cache à chaque vérification.
//
// Les tuiles IGN en direct (data.geopf.fr) vont dans un cache à part (tvi-tiles-rt, 2 500 tuiles au plus).
// Celles demandées avec cache:'no-store' (téléchargement « Carte détaillée hors ligne ») vont directement au
// réseau : l'appli les range elle-même dans tvi-tiles-pack, inutile d'en garder une deuxième copie ici.

const SKIP_MSG = 'sw-skip-msg';
const TUILES_IGN = 'https://data.geopf.fr/wmts';
const CACHE_TUILES = 'tvi-tiles-rt';
const MAX_TUILES = 2500;
// Une tuile qui ne répond pas est abandonnée au bout de 10 s (la carte garde le fond hors ligne). Sans cette
// limite, une requête bloquée par un réseau de montagne retenait aussi la mise à jour de l'appli : Chromium
// n'active pas la nouvelle version tant que l'ancienne a une requête en cours.
const DELAI_TUILE = 10000;

// Progression du premier téléchargement, envoyée aux pages ouvertes : { type: 'sw-progres', fait, total }.
// L'appli l'affiche (« Carte hors ligne : 40 % ») ; sans page ouverte, le message est simplement perdu.
async function annoncerProgres(fait, total) {
  const pages = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  for (const p of pages) p.postMessage({ type: 'sw-progres', version: V, fait, total });
}

async function installer() {
  // Une ancienne version sans la marque SKIP_MSG ne sait pas envoyer 'skip' : on ne l'attendra pas.
  const anciens = (await caches.keys()).filter(k => /^ski-/.test(k) && k !== V);
  let ancienneSansSkip = false;
  for (const k of anciens) if (!(await (await caches.open(k)).match(SKIP_MSG))) ancienneSansSkip = true;

  const cache = await caches.open(V);
  // cache:'reload' : on veut les fichiers du serveur, pas une copie gardée par le navigateur
  const requete = u => new Request(u, { cache: 'reload' });
  const total = CORE.length + REST.length;

  // Fichiers indispensables : si l'un manque, l'installation échoue (l'ancienne version reste en place).
  await cache.addAll(CORE.map(requete));
  let fait = CORE.length;
  await annoncerProgres(fait, total);

  // Fonds de carte et calques de soleil : une erreur sur l'un d'eux n'empêche pas l'installation.
  for (const u of REST) {
    try {
      await cache.add(requete(u));
    } catch {
      // fichier manquant ou réseau coupé : la carte s'affichera sans ce morceau de fond
    }
    fait++;
    if (fait % 10 === 0 || fait === total) await annoncerProgres(fait, total);
  }

  await cache.put(SKIP_MSG, new Response('1'));
  if (ancienneSansSkip) await self.skipWaiting();
}

async function activer() {
  // Efface les caches des versions précédentes ; les tuiles IGN (tvi-tiles-…) sont gardées.
  const noms = await caches.keys();
  await Promise.all(noms.filter(k => k !== V && !k.startsWith('tvi-tiles')).map(k => caches.delete(k)));
  await self.clients.claim();
}

self.addEventListener('install', e => e.waitUntil(installer()));
self.addEventListener('activate', e => e.waitUntil(activer()));

self.addEventListener('message', e => {
  if (e.data === 'skip') self.skipWaiting();
  else if (e.data === 'ver' && e.ports[0]) e.ports[0].postMessage(V);
});

// Tuile IGN en direct : depuis le cache si on l'a déjà, sinon depuis le réseau (et gardée pour la suite).
let tuilesAjoutees = 0;
async function tuile(url) {
  const enCache = await caches.match(url);
  if (enCache) return enCache;
  const res = await fetch(url, { mode: 'cors', signal: AbortSignal.timeout(DELAI_TUILE) });
  if (res.ok) {
    const cache = await caches.open(CACHE_TUILES);
    await cache.put(url, res.clone());
    // toutes les 50 tuiles, on retire les plus anciennes au-delà de MAX_TUILES
    if (++tuilesAjoutees % 50 === 0) {
      const cles = await cache.keys();
      for (let i = 0; i < cles.length - MAX_TUILES; i++) await cache.delete(cles[i]);
    }
  }
  return res;
}

// Fichier du site : depuis le cache de cette version ; à défaut, depuis le réseau (et gardé).
// Hors réseau, une page demandée (navigation) reçoit l'accueil « ./ ».
async function fichierDuSite(req) {
  const cache = await caches.open(V);
  const enCache = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
  if (enCache) return enCache;
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return req.mode === 'navigate' ? cache.match('./') : Response.error();
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.url.startsWith(TUILES_IGN)) {
    if (req.cache === 'no-store') return; // téléchargement « Carte détaillée hors ligne » : voir plus haut
    e.respondWith(tuile(req.url).catch(() => new Response('', { status: 504 })));
    return;
  }
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.endsWith('/sw.js')) return;
  e.respondWith(fichierDuSite(req));
});
