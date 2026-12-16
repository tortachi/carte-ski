// Partie fixe du service worker, recopiée telle quelle dans sw.js par build-sw.mjs.
// sw.js lui-même n'est jamais mis en cache ici : le bouton « Version » le télécharge avec ?v=<heure>, ce qui
// ajoutait une copie de plus au cache à chaque vérification.
// Les tuiles demandées avec cache:'no-store' (téléchargement « Carte détaillée hors ligne ») vont directement au
// réseau : l'appli les range elle-même dans tvi-tiles-pack, inutile d'en garder une deuxième copie ici.
// Mise à jour : une nouvelle version téléchargée attend (« waiting ») au lieu de prendre la main tout de suite.
// Sinon la page ouverte, qui tourne avec l'ancien code, recevait les fichiers de la nouvelle version qu'elle charge
// plus tard (three.js, vue 3D, calques) alors que l'ancien cache était déjà effacé. C'est la page qui envoie
// 'skip' à un moment sûr (démarrage, passage en arrière-plan, bouton « Version ») puis se recharge aussitôt.
// SKIP_MSG marque les caches dont la page sait envoyer 'skip' : face à une version plus ancienne qui ne le sait
// pas, on prend la main tout de suite, comme avant, sinon la nouvelle version n'arriverait jamais.
// Les fichiers du site sont servis depuis le seul cache de cette version (V) : pendant qu'une nouvelle version
// attend, son cache existe déjà, et la page ouverte ne doit jamais en recevoir un fichier.
// Installation : un fichier dont l'empreinte (H) n'a pas changé est recopié depuis le cache d'une version
// précédente (empreintes gardées sous HK) ; seuls les fichiers modifiés ou nouveaux sont téléchargés.
// Les requêtes avec paramètres (?v=…) ne sont pas gardées : une copie par paramètre remplirait le cache.
const SKIP_MSG='sw-skip-msg',HK='sw-hashes';
self.addEventListener('install',e=>{e.waitUntil((async()=>{const old=(await caches.keys()).filter(k=>/^ski-/.test(k)&&k!==V);let legacy=false;const prev=[];for(const k of old){const oc=await caches.open(k);if(!await oc.match(SKIP_MSG))legacy=true;const m=await oc.match(HK);if(m)try{prev.push([oc,await m.json()])}catch(err){}}const c=await caches.open(V);
 const get=async u=>{for(const [oc,h] of prev)if(h[u]&&h[u]===H[u]){const r=await oc.match(u);if(r)return c.put(u,r)}return c.add(new Request(u,{cache:'reload'}))};
 await Promise.all(CORE.map(get));for(const u of REST){try{await get(u)}catch(err){}}await c.put(HK,new Response(JSON.stringify(H)));await c.put(SKIP_MSG,new Response('1'));if(legacy)await self.skipWaiting()})())});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&!k.startsWith('tvi-tiles')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting();else if(e.data==='ver'&&e.ports[0])e.ports[0].postMessage(V)});
let trimN=0;
async function tile(u){const m=await caches.match(u);if(m)return m;const res=await fetch(u,{mode:'cors'});if(res.ok){const c=await caches.open('tvi-tiles-rt');await c.put(u,res.clone());if(++trimN%50===0){const ks=await c.keys();for(let i=0;i<ks.length-2500;i++)await c.delete(ks[i])}}return res}
self.addEventListener('fetch',e=>{const r=e.request;if(r.method==='GET'&&r.url.startsWith('https://data.geopf.fr/wmts')){if(r.cache==='no-store')return;e.respondWith(tile(r.url).catch(()=>new Response('',{status:504})));return}const u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||u.pathname.endsWith('/sw.js'))return;
 e.respondWith(caches.open(V).then(c=>c.match(r,{ignoreSearch:r.mode==='navigate'}).then(m=>m||fetch(r).then(res=>{if(res.ok&&!u.search)c.put(r,res.clone());return res}).catch(()=>r.mode==='navigate'?c.match('./'):Response.error()))))});
