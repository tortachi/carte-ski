/*
 * Contrôle du site en ligne (GitHub Pages) : ce que les téléphones reçoivent vraiment.
 *
 *   1. Version : le sw.js publié a la même version que celui du dépôt (sinon la publication a échoué ou traîne).
 *   2. Fichiers : chaque fichier listé dans sw.js répond, et ceux du démarrage sont identiques au dépôt.
 *   3. Démarrage : l'appli s'ouvre dans Chromium sans erreur JavaScript ni blocage de la CSP, carte dessinée.
 *   4. Hors ligne : une fois tout mis en cache par le service worker, l'appli redémarre sans réseau.
 *
 *   node tools/controle-site.mjs [--url https://…/] [--rapport fichier.md]
 *
 * Code de sortie : 0 = tout va bien, 1 = problème sur le site, 2 = contrôle impossible (réseau, navigateur).
 * La météo (Open-Meteo) et les tuiles IGN en direct ne sont pas vérifiées : elles sont coupées pendant le contrôle.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = n => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
const URL_SITE = opt('--url') || 'https://tortachi.github.io/carte-ski/';
const DELAI_PUBLI_MIN = 30; // une version différente est normale pendant la publication qui suit un envoi sur main

const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const versionDe = txt => /const V='([^']+)'/.exec(txt)?.[1];
const liste = (txt, nom) => JSON.parse(new RegExp(`const ${nom}=(\\[.*?\\]);`).exec(txt)[1]);
const sha = b => createHash('sha256').update(b).digest('hex');

const problemes = [],
  infos = [];
const UA = { 'User-Agent': 'controle-site/1.0' };

async function lire(chemin) {
  const r = await fetch(new URL(chemin, URL_SITE), {
    headers: UA,
    cache: 'no-store',
    signal: AbortSignal.timeout(60000)
  });
  return { ok: r.ok, status: r.status, buf: Buffer.from(await r.arrayBuffer()) };
}

/* ---------- 1. Version ---------- */
async function controleVersion() {
  const r = await lire('sw.js?controle=' + Date.now());
  if (!r.ok) {
    problemes.push(`sw.js en ligne : HTTP ${r.status}`);
    return false;
  }
  const enLigne = versionDe(r.buf.toString()),
    depot = versionDe(sw);
  if (enLigne === depot) {
    infos.push(`Version en ligne : ${enLigne} (identique au dépôt).`);
    return true;
  }
  const ageMin = (Date.now() / 1000 - +execFileSync('git', ['log', '-1', '--format=%ct'], { cwd: ROOT })) / 60;
  if (ageMin < DELAI_PUBLI_MIN) {
    infos.push(
      `Version en ligne ${enLigne}, dépôt ${depot} : dernier envoi il y a ${Math.round(ageMin)} min, publication sans doute en cours.`
    );
    return false;
  }
  problemes.push(
    `Version en ligne **${enLigne}** ≠ dépôt **${depot}** (dernier commit il y a ${Math.round(ageMin / 60)} h) : ` +
      `la publication GitHub Pages a échoué ou n'est pas à jour (onglet Actions, « pages build and deployment »).`
  );
  return false;
}

/* ---------- 2. Fichiers ---------- */
async function controleFichiers(memeVersion) {
  const core = liste(sw, 'CORE'),
    rest = liste(sw, 'REST');
  const tous = [...core, ...rest];
  const ko = [],
    differents = [];
  let i = 0;
  const travail = async () => {
    while (i < tous.length) {
      const f = tous[i++];
      try {
        const r = await lire(f);
        if (!r.ok) ko.push(`${f} (HTTP ${r.status})`);
        else if (memeVersion && f !== './' && core.includes(f) && sha(r.buf) !== sha(readFileSync(join(ROOT, f))))
          differents.push(f);
      } catch (e) {
        ko.push(`${f} (${e.message})`);
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, travail));
  if (ko.length) problemes.push(`${ko.length} fichier(s) introuvable(s) en ligne : ${ko.slice(0, 10).join(', ')}`);
  if (differents.length) problemes.push(`Fichier(s) en ligne différent(s) du dépôt : ${differents.join(', ')}`);
  if (!ko.length && !differents.length) infos.push(`${tous.length} fichiers en ligne, tous présents.`);
}

/* ---------- 3 et 4. Démarrage et hors ligne ---------- */
async function lancerNavigateur() {
  const { chromium } = await import('playwright');
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const o = proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {};
  try {
    return await chromium.launch(o);
  } catch {
    // version de Playwright différente du Chromium installé (sessions cloud de Claude)
    return await chromium.launch({ ...o, executablePath: '/opt/pw-browsers/chromium' });
  }
}

async function controleAppli() {
  const navigateur = await lancerNavigateur();
  try {
    const ctx = await navigateur.newContext({ viewport: { width: 390, height: 800 }, timezoneId: 'Europe/Paris' });
    const hote = new URL(URL_SITE).host;
    // météo et tuiles IGN coupées : seul le site lui-même est contrôlé
    await ctx.route(
      u => u.host !== hote,
      r => r.abort()
    );
    const page = await ctx.newPage();
    const erreurs = [];
    page.on('pageerror', e => erreurs.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) erreurs.push('CSP : ' + m.text());
    });
    const demarre = async etape => {
      await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 });
      const n = await page.evaluate(() => document.querySelectorAll('#gP .piste').length);
      if (n < 250) problemes.push(`${etape} : seulement ${n} pistes dessinées.`);
      // erreurs gardées par l'appli elle-même (Séjour › Journal des erreurs)
      const journal = await page.evaluate(() => {
        try {
          return Object.keys(localStorage)
            .filter(k => /err/i.test(k))
            .map(k => localStorage.getItem(k))
            .join(' ')
            .slice(0, 300);
        } catch {
          return '';
        }
      });
      return { n, journal };
    };

    await page.goto(URL_SITE, { waitUntil: 'load', timeout: 90000 });
    const a = await demarre('Démarrage');
    if (erreurs.length) problemes.push(`Erreurs JavaScript au démarrage : ${erreurs.slice(0, 5).join(' | ')}`);
    else infos.push(`Démarrage sans erreur, ${a.n} pistes dessinées.`);

    // le service worker met tout en cache (≈ 14 Mo) : on attend qu'il ait fini
    const attendus = liste(sw, 'CORE').length + liste(sw, 'REST').length;
    const enCache = await page.evaluate(async attendus => {
      await navigator.serviceWorker.ready;
      const fin = Date.now() + 180000;
      let n = 0;
      while (Date.now() < fin) {
        n = 0;
        for (const k of await caches.keys()) n = Math.max(n, (await (await caches.open(k)).keys()).length);
        if (n >= attendus) break;
        await new Promise(ok => setTimeout(ok, 2000));
      }
      return n;
    }, attendus);
    if (enCache < attendus) {
      problemes.push(`Hors ligne : seulement ${enCache} fichiers sur ${attendus} mis en cache en 3 minutes.`);
      return;
    }

    erreurs.length = 0;
    await ctx.setOffline(true);
    await page.reload({ waitUntil: 'load', timeout: 60000 });
    const b = await demarre('Hors ligne');
    // hors ligne, les échecs de la météo sont normaux : seules comptent les erreurs du code
    const vraies = erreurs.filter(e => !/fetch|network|Failed to load/i.test(e));
    if (vraies.length) problemes.push(`Erreurs JavaScript hors ligne : ${vraies.slice(0, 5).join(' | ')}`);
    else infos.push(`Hors ligne : ${enCache} fichiers en cache, redémarrage sans réseau réussi (${b.n} pistes).`);
  } finally {
    await navigateur.close();
  }
}

/* ---------- Programme ---------- */
async function main() {
  try {
    const memeVersion = await controleVersion();
    await controleFichiers(memeVersion);
    await controleAppli();
  } catch (e) {
    const txt = `# Contrôle du site : impossible\n\n${URL_SITE}\n\n${e.message}\n`;
    process.stdout.write(txt);
    if (opt('--rapport')) writeFileSync(opt('--rapport'), txt);
    process.exit(2);
  }
  const date = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
  const L = [`# Contrôle du site du ${date}`, '', URL_SITE, ''];
  if (problemes.length) L.push('## Problèmes', '', ...problemes.map(p => '- ' + p), '');
  L.push(problemes.length ? '## Ce qui va bien' : 'Tout va bien.', '', ...infos.map(i => '- ' + i), '');
  const txt = L.join('\n');
  process.stdout.write(txt);
  if (opt('--rapport')) writeFileSync(opt('--rapport'), txt);
  process.exit(problemes.length ? 1 : 0);
}

main();
