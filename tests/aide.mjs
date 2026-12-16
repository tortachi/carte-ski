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

export function serve() {
  return new Promise(resolve => {
    const srv = createServer(async (q, r) => {
      let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      try {
        const body = await readFile(join(ROOT, p));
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

// Ouvre l'appli à une date fixe, sans réseau extérieur (météo, tuiles IGN), et attend la fin du démarrage.
// L'heure est donnée avec son fuseau (+01:00 = heure d'hiver à Paris) pour que les tests donnent le même
// résultat sur n'importe quel ordinateur ; timezoneId simule le fuseau réglé sur le téléphone.
// Renvoie la page et la liste des erreurs JavaScript rencontrées (y compris les blocages de la CSP).
export async function openApp(
  browser,
  url,
  {
    date = '2027-02-08T10:30:00+01:00',
    viewport = { width: 390, height: 800 },
    timezoneId = 'Europe/Paris',
    stay = ['2027-02-06', '2027-02-13']
  } = {}
) {
  const page = await browser.newPage({ viewport, timezoneId });
  // séjour fictif des tests (les vraies dates ne sont pas dans le code) ; stay: null = téléphone sans dates
  if (stay)
    await page.addInitScript(([from, to]) => {
      if (!localStorage.getItem('tvi3.set')) localStorage.setItem('tvi3.set', JSON.stringify({ from, to }));
    }, stay);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (/Content Security Policy/i.test(m.text())) errors.push('CSP : ' + m.text());
  });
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
  const code = files.map(f => readFileSync(join(ROOT, 'js', f + '.js'), 'utf8')).join('\n');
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
  names.push('VILLAGES', 'LINK', 'key', 'toMin', 'OPEN', 'BUS_END', 'IT', 'CN');
  const ctx = vm.createContext({ localStorage: { getItem: () => null, setItem() {} } });
  vm.runInContext(code, ctx);
  return vm.runInContext(`({${names.join(',')}})`, ctx);
}

export const readJSON = f => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
