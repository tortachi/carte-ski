// Partie fixe du service worker, recopiée telle quelle dans sw.js par build-sw.mjs (qui place au-dessus les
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

// Fichiers indispensables : seuls ceux qui ont changé sont téléchargés, les autres sont recopiés de l'ancien cache.
// Un fichier reçu dont le contenu ne correspond pas à son empreinte (EMPREINTES) fait échouer l'installation : juste après
// une publication, le serveur peut encore donner l'ancien, et une version aux fichiers mélangés ne démarre plus du tout.
// L'ancienne version reste en place et le navigateur réessaie à une ouverture suivante.
//
// Fonds de carte : EMPREINTES donne l'empreinte attendue de chaque fichier ; sous la clé CLE_EMPREINTES, le
// cache garde celle des fichiers qu'il contient vraiment. À la mise à jour, un fond inchangé est recopié de l'ancien
// cache (rien à télécharger), et un fond qui n'arrive pas garde son ancienne image : sur un réseau faible, la carte
// hors ligne ne perd rien. Ce qui manque est repris au lancement suivant (message « completer »).

const CLE_EMPREINTES = 'sw-empreintes';
const SKIP_MSG = 'sw-skip-msg';
const TUILES_IGN = 'https://data.geopf.fr/wmts';
const CACHE_TUILES = 'tvi-tiles-rt';
const MAX_TUILES = 2500;
// Une tuile qui ne répond pas est abandonnée au bout de 10 s (la carte garde le fond hors ligne). Sans cette
// limite, une requête bloquée par un réseau de montagne retenait aussi la mise à jour de l'appli : Chromium
// n'active pas la nouvelle version tant que l'ancienne a une requête en cours.
const DELAI_TUILE = 10000;
// Un fond (fichier entier, plusieurs centaines de Ko) : au-delà, on le laisse et on passe au suivant. Sans cette
// limite, un fond qui pend bloquait toute la mise à jour (et « completer » restait marqué « en cours »).
const DELAI_FOND = 30000;
// Les fichiers indispensables sont demandés tous ensemble : sur un réseau faible, le dernier attend tous les autres.
const DELAI_INDISPENSABLE = 180000;

// Progression du premier téléchargement, envoyée aux pages ouvertes : { type: 'sw-progres', fait, total }.
// L'appli l'affiche (« Carte hors ligne : 40 % ») ; sans page ouverte, le message est simplement perdu.
async function annoncerProgres(fait, total) {
  const pages = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  for (const p of pages) p.postMessage({ type: 'sw-progres', version: V, fait, total });
}

// empreintes des fonds d'un cache ({} pour une version d'avant ce mécanisme)
async function lireEmpreintes(cache) {
  try {
    return await (await cache.match(CLE_EMPREINTES)).json();
  } catch {
    return {};
  }
}

// Début du SHA-256 d'un contenu, écrit comme dans EMPREINTES
async function empreinte(contenu) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', contenu));
  return Array.from(h.slice(0, 5), o => o.toString(16).padStart(2, '0')).join('');
}

// Demande un fichier du site. À la première visite, d'abord ce que le navigateur vient de recevoir pour la page, sans
// réseau : tout était téléchargé deux fois. Ensuite la page est servie par l'ancien cache : le navigateur n'a rien de
// neuf, et WebKit interroge le serveur même avec 'only-if-cached'. À défaut, ou si ce contenu n'est pas celui attendu,
// le fichier est demandé au serveur (cache:'reload'). « conforme » : le contenu rendu a bien l'empreinte attendue.
async function telecharger(u, delai, premiereVisite) {
  const estConforme = async r => (await empreinte(await r.clone().arrayBuffer())) === EMPREINTES[u],
    signal = AbortSignal.timeout(delai);
  if (premiereVisite) {
    const garde = await fetch(u, { cache: 'only-if-cached', mode: 'same-origin', signal }).catch(() => null);
    if (garde?.ok && (await estConforme(garde))) return { res: garde, conforme: true };
  }
  const res = await fetch(u, { cache: 'reload', signal });
  if (!res.ok) throw new Error(u);
  return { res, conforme: await estConforme(res) };
}

// Télécharge un fond entier dans le cache, dans la limite de DELAI_FOND ; une réponse en erreur lève une exception
async function telechargerFond(cache, u, premiereVisite) {
  const { res } = await telecharger(u, DELAI_FOND, premiereVisite);
  await cache.put(u, res);
}

// Télécharge les fonds absents ou restés à l'ancienne image ; s'arrête à la première erreur (réseau encore faible)
let complementEnCours = false;
async function completer() {
  if (complementEnCours) return;
  complementEnCours = true;
  try {
    const cache = await caches.open(V),
      presents = await lireEmpreintes(cache);
    for (const u of REST) {
      if (presents[u] === EMPREINTES[u]) continue;
      await telechargerFond(cache, u, false);
      presents[u] = EMPREINTES[u];
      await cache.put(CLE_EMPREINTES, new Response(JSON.stringify(presents)));
    }
  } catch {
    // nouvel essai au prochain lancement
  } finally {
    complementEnCours = false;
  }
}

// Range un fichier indispensable dans le cache : copie de l'ancien s'il n'a pas changé, sinon téléchargement
async function rangerIndispensable(cache, u, avant, presents) {
  const attendue = EMPREINTES[u];
  for (const a of avant) {
    const r = a.e[u] === attendue && (await a.c.match(u));
    if (!r) continue;
    await cache.put(u, r);
    presents[u] = attendue;
    return;
  }
  const { res, conforme } = await telecharger(u, DELAI_INDISPENSABLE, !avant.length);
  if (!conforme) throw new Error('contenu inattendu : ' + u);
  await cache.put(u, res);
  presents[u] = attendue;
}

async function installer() {
  // Une ancienne version sans la marque SKIP_MSG ne sait pas envoyer 'skip' : on ne l'attendra pas.
  const anciens = (await caches.keys()).filter(k => /^ski-/.test(k) && k !== V);
  let ancienneSansSkip = false;
  for (const k of anciens) if (!(await (await caches.open(k)).match(SKIP_MSG))) ancienneSansSkip = true;

  const cache = await caches.open(V);
  const total = CORE.length + REST.length;

  const avant = [];
  for (const k of anciens) {
    const c = await caches.open(k);
    avant.push({ c, e: await lireEmpreintes(c) });
  }
  const presents = {};

  // Fichiers indispensables : si l'un manque, l'installation échoue (l'ancienne version reste en place).
  const rangements = CORE.map(u => rangerIndispensable(cache, u, avant, presents));
  try {
    await Promise.all(rangements);
  } catch (e) {
    // cache incomplet effacé : la version suivante le prendrait pour une ancienne version sans SKIP_MSG. On attend que tous
    // les fichiers aient fini (sinon l'un d'eux y écrirait encore) ; un cache déjà complet (même version) est gardé.
    await Promise.allSettled(rangements);
    if (!(await cache.match(SKIP_MSG))) await caches.delete(V);
    throw e;
  }
  let fait = CORE.length;
  await annoncerProgres(fait, total);

  // Fonds de carte et calques de soleil : une erreur sur l'un d'eux n'empêche pas l'installation.
  for (const u of REST) {
    const copier = async a => {
      const r = a && (await a.c.match(u));
      if (!r) return false;
      await cache.put(u, r);
      presents[u] = a.e[u] || '';
      return true;
    };
    if (!(await copier(avant.find(a => a.e[u] === EMPREINTES[u]))))
      try {
        await telechargerFond(cache, u, !avant.length);
        presents[u] = EMPREINTES[u];
      } catch {
        // fichier manquant ou réseau coupé : l'ancienne image, s'il y en a une
        for (const a of avant) if (await copier(a)) break;
      }
    fait++;
    if (fait % 10 === 0 || fait === total) await annoncerProgres(fait, total);
  }

  await cache.put(CLE_EMPREINTES, new Response(JSON.stringify(presents)));
  await cache.put(SKIP_MSG, new Response('1'));
  if (ancienneSansSkip) await self.skipWaiting();
}

async function activer() {
  // Efface les caches des versions précédentes (ski-…), et eux seuls : les tuiles IGN (tvi-tiles-…) sont gardées, et
  // un autre site à la même adresse (tortachi.github.io) peut avoir les siens.
  const noms = await caches.keys();
  await Promise.all(noms.filter(k => /^ski-/.test(k) && k !== V).map(k => caches.delete(k)));
  await self.clients.claim();
}

self.addEventListener('install', e => e.waitUntil(installer()));
self.addEventListener('activate', e => e.waitUntil(activer()));

self.addEventListener('message', e => {
  if (e.data === 'skip') self.skipWaiting();
  else if (e.data === 'completer') e.waitUntil(completer());
  else if (e.data === 'ver' && e.ports[0]) e.ports[0].postMessage(V);
});

// Tuile IGN en direct : depuis le cache si on l'a déjà, sinon depuis le réseau (et gardée pour la suite).
let tuilesAjoutees = 0;
async function tuile(url) {
  const enCache = await caches.match(url);
  if (enCache) return enCache;
  const res = await fetch(url, { mode: 'cors', signal: AbortSignal.timeout(DELAI_TUILE) });
  if (res.ok) {
    // rangée en arrière-plan : la page reçoit la tuile dès qu'elle arrive, sans attendre son enregistrement
    const copie = res.clone();
    caches
      .open(CACHE_TUILES)
      .then(async cache => {
        await cache.put(url, copie);
        // toutes les 50 tuiles, on retire les plus anciennes au-delà de MAX_TUILES
        if (++tuilesAjoutees % 50 === 0) {
          const cles = await cache.keys();
          for (let i = 0; i < cles.length - MAX_TUILES; i++) await cache.delete(cles[i]);
        }
      })
      .catch(() => {});
  }
  return res;
}

// Fichier du site : depuis le cache de cette version ; à défaut, depuis le réseau (et gardé).
// Hors réseau, une page demandée (navigation) reçoit l'accueil « ./ ».
async function fichierDuSite(req) {
  const cache = await caches.open(V);
  // sans la partie « ?… » : un lien de partage (?pt=…&n=…) ne laisse pas une copie de plus dans le cache
  const cle = new URL(req.url);
  cle.search = '';
  const enCache = await cache.match(cle.href);
  if (enCache) return enCache;
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(cle.href, res.clone()).catch(() => {}); // place pleine : pas de copie, sans bruit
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
