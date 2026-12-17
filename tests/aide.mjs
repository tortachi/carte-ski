// Outils communs aux tests : petit serveur web local et page de l'appli prête à l'emploi.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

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
export function serve({ rewrite } = {}) {
  return new Promise(resolve => {
    const srv = createServer(async (q, r) => {
      let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      try {
        let body = await readFile(join(ROOT, p));
        if (rewrite) body = rewrite(p, body);
        r.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' });
        r.end(body);
      } catch {
        r.writeHead(404);
        r.end();
      }
    }).listen(0, '127.0.0.1', () =>
      resolve({ url: `http://127.0.0.1:${srv.address().port}/`, close: () => srv.close() })
    );
  });
}

// Garde-fou du gabarit html`…` (js/01-outils.js) : chaque innerHTML, outerHTML ou insertAdjacentHTML de l'appli
// doit recevoir un gabarit html`…` ou raw(…), jamais une chaîne assemblée à la main (où un esc() oublié laisserait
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

// Ouvre l'appli à une date fixe, sans réseau extérieur (météo, tuiles IGN), et attend la fin du démarrage.
// L'heure est donnée avec son fuseau (+01:00 = heure d'hiver à Paris) pour que les tests donnent le même
// résultat sur n'importe quel ordinateur ; timezoneId simule le fuseau réglé sur le téléphone.
// Renvoie la page et la liste des erreurs JavaScript rencontrées (y compris les blocages de la CSP).
export async function openApp(
  browser,
  url,
  { date = '2027-03-22T10:30:00+01:00', viewport = { width: 390, height: 800 }, timezoneId = 'Europe/Paris' } = {}
) {
  const page = await browser.newPage({ viewport, timezoneId });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (/Content Security Policy/i.test(m.text())) errors.push('CSP : ' + m.text());
    if (m.text().startsWith('HTML brut')) errors.push(m.text());
    // js/main.js : un test qui modifie un nom sans fonction setX, ou masqué par un nom du navigateur
    if (m.text().startsWith('test : ')) errors.push(m.text());
  });
  await page.addInitScript(gardeHTML);
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.clock.setFixedTime(new Date(date));
  await page.goto(url);
  await page.waitForSelector('#loading', { state: 'detached', timeout: 20000 });
  await page.evaluate(() => graph());
  return { page, errors };
}

// Charge les modules sans affichage (saison, outils, constantes, plan officiel) dans un bac à sable Node.
export function loadConstants() {
  const files = ['00-saison', '01-outils', '02-constantes', '03-plan-officiel'];
  // modules mis bout à bout, sans leurs import/export (ils ne dépendent que les uns des autres)
  const code = files
    .map(f => readFileSync(join(ROOT, 'js', f + '.js'), 'utf8'))
    .join('\n')
    .replace(/^import .*$/gm, '')
    .replace(/^export (?=const|let|function|class|async function)/gm, '');
  const names = [
    'SAISON',
    'PLAN_COL',
    'PLAN_NAT',
    'PLAN_HIDE',
    'PLAN_HARD',
    'PLAN_BEG',
    'PLAN_LAST',
    'PLAN_JOIN',
    'SERV'
  ];
  names.push('VILLAGES', 'LINK', 'key', 'toMin', 'OPEN', 'BUS_END', 'IT', 'CN', 'parisTime', 'dayOf', 'secOf');
  const ctx = vm.createContext({ localStorage: { getItem: () => null, setItem() {} } });
  vm.runInContext(code, ctx);
  return vm.runInContext(`({${names.join(',')}})`, ctx);
}

export const readJSON = f => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
