// Outils communs aux tests : petit serveur web local et page de l'appli prête à l'emploi.
import { after, before } from 'node:test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const navigateurs = { chromium, webkit };

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// Navigateur des tests : Chromium par défaut, WebKit (le moteur de Safari, celui des iPhone) avec
// NAVIGATEUR=webkit (npm run test:safari). Les deux tournent à chaque pull request (.github/workflows/tests.yml).
export const NAVIGATEUR = process.env.NAVIGATEUR || 'chromium';
if (!['chromium', 'webkit'].includes(NAVIGATEUR)) throw new Error(`NAVIGATEUR inconnu : ${NAVIGATEUR}`);
// PW_NAVIGATEUR_CHEMIN : chemin d'un navigateur déjà installé, quand celui que Playwright attend n'est pas là
// (cas d'un poste ou d'un bac à sable dont la version du navigateur ne correspond pas à celle du paquet playwright).
// Sans cela, un message clair dit quoi lancer au lieu d'une erreur de Playwright.
export const lancerNavigateur = async () => {
  try {
    return await navigateurs[NAVIGATEUR].launch({ executablePath: process.env.PW_NAVIGATEUR_CHEMIN || undefined });
  } catch (e) {
    if (/Executable doesn't exist/.test(String(e?.message)))
      throw new Error(
        `Navigateur de test « ${NAVIGATEUR} » absent. Lancer « npx playwright install ${NAVIGATEUR} », ` +
          'ou indiquer un navigateur déjà installé avec PW_NAVIGATEUR_CHEMIN.',
        { cause: e }
      );
    throw e;
  }
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json'
};

// rewrite(chemin, contenu) : permet à un test de servir une autre version d'un fichier (ex. sw.js)
// Les chemins qui commencent par /sans-reponse/ ne reçoivent jamais de réponse (serveur qui ne répond plus) ;
// sansReponse() dit combien de ces requêtes sont arrivées.
// gardable : le navigateur peut réutiliser un fichier reçu pendant 10 minutes, comme avec GitHub Pages
export function serve({ rewrite, gardable = false } = {}) {
  let muettes = 0;
  return new Promise(resolve => {
    const srv = createServer(async (q, r) => {
      let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (p.startsWith('/sans-reponse/')) return void muettes++;
      if (p.endsWith('/')) p += 'index.html';
      try {
        let body = await readFile(join(ROOT, p));
        if (rewrite) body = rewrite(p, body);
        r.writeHead(200, {
          'content-type': MIME[extname(p)] || 'application/octet-stream',
          ...(gardable && { 'cache-control': 'max-age=600' })
        });
        r.end(body);
      } catch {
        r.writeHead(404);
        r.end();
      }
    }).listen(0, '127.0.0.1', () =>
      resolve({
        url: `http://127.0.0.1:${srv.address().port}/`,
        close: () => srv.close(),
        // panne franche : plus aucune connexion, même déjà ouverte (téléphone en mode avion)
        couper: () => {
          srv.close();
          srv.closeAllConnections();
        },
        sansReponse: () => muettes
      })
    );
  });
}

// Garde-fou du gabarit html`…` (js/base/outils.js) : chaque innerHTML, outerHTML ou insertAdjacentHTML de l'appli
// doit recevoir un gabarit html`…` ou brut(…), jamais une chaîne assemblée à la main (où un echapper() oublié laisserait
// passer du HTML). Une chaîne vide reste permise (vider un élément). Signalé comme une erreur JavaScript.
export function gardeHTML() {
  const signale = v => {
    if (typeof v === 'string' && v !== '')
      console.error('HTML brut (utiliser html`…`) : ' + v.slice(0, 80) + ' | ' + new Error().stack.split('\n')[3]);
  };
  for (const p of ['innerHTML', 'outerHTML']) {
    const d = Object.getOwnPropertyDescriptor(Element.prototype, p);
    Object.defineProperty(Element.prototype, p, {
      ...d,
      set(v) {
        signale(v);
        d.set.call(this, v);
      }
    });
  }
  const ins = Element.prototype.insertAdjacentHTML;
  Element.prototype.insertAdjacentHTML = function (w, v) {
    signale(v);
    return ins.call(this, w, v);
  };
}

// Modules de l'appli (js/, sous-dossiers compris, sans main.js), chemins relatifs à la racine du site
const MODULES = (function tous(dir) {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(e =>
    e.isDirectory()
      ? tous(`${dir}/${e.name}`)
      : e.name.endsWith('.js') && e.name !== 'main.js'
        ? [`${dir}/${e.name}`]
        : []
  );
})('js');

// Expose les noms exportés par les modules de l'appli sur window, pour que les tests lisent et modifient
// l'état (PISTES, REGLAGES, dijkstra…). Une variable modifiable passe par sa fonction changerX (un import ne se réaffecte
// pas). Lancé dans la page à chaque chargement (addInitScript), une fois l'appli lancée : import() rend les
// mêmes modules que ceux de l'appli (un module n'existe qu'une fois par page). Rien de tout cela n'est dans
// le code publié. window.__exposes passe à true quand c'est fait.
function exposer(modules) {
  addEventListener('DOMContentLoaded', async () => {
    for (const f of modules) {
      // page rechargée ou réseau coupé en route : l'import est abandonné (WebKit le signale comme une panne de la page).
      // Un module qui manque pour de bon reste visible : __exposes ne passe pas à true, et pret() échoue.
      const m = await import(new URL(f, location.href).href).catch(() => null);
      if (!m) return;
      for (const n of Object.keys(m)) {
        const set = m['changer' + n[0].toUpperCase() + n.slice(1)];
        try {
          Object.defineProperty(window, n, {
            configurable: true,
            get: () => m[n],
            set: set ? v => set(v) : () => console.error('test : ' + n + ' ne se modifie pas de l’extérieur')
          });
        } catch {
          console.error('test : ' + n + ' masqué par un nom du navigateur');
        }
      }
    }
    window.__exposes = true;
  });
}

// Attend la fin du démarrage de l'appli (après ouverture ou rechargement) et les noms exposés aux tests
export async function pret(page) {
  await page.waitForSelector('#loading', { state: 'detached', timeout: 20000 });
  await page.waitForFunction(() => window.__exposes);
}

// Ouvre l'appli à une date fixe, sans réseau extérieur (météo, tuiles IGN), et attend la fin du démarrage.
// L'heure est donnée avec son fuseau (+01:00 = heure d'hiver à Paris) pour que les tests donnent le même
// résultat sur n'importe quel ordinateur ; timezoneId simule le fuseau réglé sur le téléphone.
// Renvoie la page et la liste des erreurs JavaScript rencontrées (y compris les blocages de la CSP).
// L'appli n'a pas de dates par défaut : les tests choisissent ce séjour inventé (sejour: null = aucune date choisie)
export const SEJOUR_FICTIF = { from: '2027-03-15', to: '2027-03-28' };
export async function openApp(
  browser,
  url,
  {
    date = '2027-03-22T10:30:00+01:00',
    viewport = { width: 390, height: 800 },
    timezoneId = 'Europe/Paris',
    serviceWorkers = 'allow',
    sejour = SEJOUR_FICTIF
  } = {}
) {
  // serviceWorkers: 'block' pour un test qui sert lui-même des requêtes (page.route) : sous WebKit, Playwright ne
  // voit plus les requêtes d'une page dès que le service worker la contrôle (elles partiraient sur le vrai réseau)
  const page = await browser.newPage({ viewport, timezoneId, serviceWorkers });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (/Content Security Policy/i.test(m.text())) errors.push('CSP : ' + m.text());
    if (m.text().startsWith('HTML brut')) errors.push(m.text());
    // exposer() : un test qui modifie un nom sans fonction changerX, ou masqué par un nom du navigateur
    if (m.text().startsWith('test : ')) errors.push(m.text());
  });
  await page.addInitScript(gardeHTML);
  await page.addInitScript(exposer, MODULES);
  if (sejour)
    await page.addInitScript(s => {
      const r = JSON.parse(localStorage.getItem('tvi3.set') || '{}');
      if (!r.from) localStorage.setItem('tvi3.set', JSON.stringify({ ...r, ...s }));
    }, sejour);
  // sur tout le contexte, pas seulement la page : les requêtes du service worker (tuiles IGN) sont coupées aussi.
  // Avant, elles partaient vers le vrai serveur de l'IGN ; quand il tardait, la mise à jour de l'appli attendait
  // la fin de la requête et le test « nouvelle version » échouait au hasard.
  await page.context().route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.clock.setFixedTime(new Date(date));
  await page.goto(url);
  await pret(page);
  await page.evaluate(() => reseau());
  return { page, errors };
}

// Modules sans affichage (saison, outils, constantes, plan officiel), importés directement dans Node :
// ils ne touchent pas à la page au chargement.
export async function loadConstants() {
  const mods = await Promise.all(
    ['saison', 'outils', 'temps', 'constantes', 'plan-officiel'].map(f => import(`../js/base/${f}.js`))
  );
  return Object.assign({}, ...mods);
}

export const readJSON = f => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));

// Serveur, navigateur et page partagés par tous les tests d'un fichier (chaque fichier tourne dans son propre processus).
// Un fichier de tests appelle preparer() une fois, puis importe browser, server… : ils sont remplis avant le premier test.
export let server, browser, page, errors;
/**
 * avecPage : ouvre aussi une page de l'appli, gardée d'un test à l'autre (page et errors) ; options : celles d'openApp.
 * ensuite : préparation propre au fichier, une fois tout ouvert (un « before » à part démarrerait trop tôt).
 */
export function preparer({ avecPage = false, options = {}, ensuite = async () => {} } = {}) {
  before(async () => {
    server = await serve();
    browser = await lancerNavigateur();
    if (avecPage) ({ page, errors } = await openApp(browser, server.url, options));
    await ensuite();
  });
  after(async () => {
    await browser?.close();
    server?.close();
  });
}
/** Nouvelle page de l'appli, sans service worker : la page peut servir elle-même des requêtes (page.route) */
export const ouvrir = opt => openApp(browser, server.url, { serviceWorkers: 'block', ...opt });
