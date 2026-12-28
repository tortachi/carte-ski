/*
 * Surveillance du site en ligne, lancée par .github/workflows/surveillance.yml : contrôle le site
 * (tools/controle-site.mjs) et tient à jour un seul ticket GitHub, ouvert à la première panne, complété si elle
 * dure, fermé quand tout remarche.
 *
 *   node tools/surveillance.mjs [--url https://…/] [--essai]
 *
 * --essai : affiche ce qui serait fait, sans toucher aux tickets.
 * Un contrôle raté est refait deux fois, à 2 minutes d'écart : une coupure passagère n'ouvre pas de ticket.
 * Code de sortie : celui du dernier contrôle (0 bien, 1 problème, 2 contrôle impossible).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TITRE = 'Site en ligne : problème détecté';
const ESSAIS = 3,
  PAUSE = 120000;

/**
 * Que faire du ticket, selon le résultat du contrôle ? Contrôle impossible : rien, on ne sait pas si le site va mal
 * (la tâche GitHub, elle, échoue, et GitHub prévient par courriel).
 * @type {(code: number, ouvert: number | null) => 'ouvrir' | 'completer' | 'fermer' | 'rien'}
 */
export function actionTicket(code, ouvert) {
  if (code === 1) return ouvert ? 'completer' : 'ouvrir';
  return code === 0 && ouvert ? 'fermer' : 'rien';
}

/** Contrôle le site, au plus trois fois : { code, rapport } */
async function controler(url) {
  const dossier = mkdtempSync(join(tmpdir(), 'surveillance-')),
    fichier = join(dossier, 'rapport.md'),
    outil = join(dirname(fileURLToPath(import.meta.url)), 'controle-site.mjs');
  let code = 2,
    rapport = '';
  try {
    for (let essai = 1; essai <= ESSAIS; essai++) {
      const r = spawnSync(process.execPath, [outil, '--rapport', fichier, ...(url ? ['--url', url] : [])], {
        stdio: 'inherit'
      });
      code = r.status ?? 2;
      try {
        rapport = readFileSync(fichier, 'utf8');
      } catch {
        rapport = '# Contrôle du site : interrompu\n';
      }
      if (code === 0) break;
      if (essai < ESSAIS) await new Promise(ok => setTimeout(ok, PAUSE));
    }
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
  return { code, rapport };
}

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();
// seulement un ticket ouvert par cette automatisation : le titre seul pourrait être celui de quelqu'un d'autre
function ticketOuvert() {
  const liste = JSON.parse(
    gh('issue', 'list', '--state', 'open', '--limit', '200', '--json', 'number,title,author') || '[]'
  );
  return liste.find(t => t.title === TITRE && t.author?.is_bot)?.number ?? null;
}

async function main() {
  const args = process.argv.slice(2),
    url = args.includes('--url') ? args[args.indexOf('--url') + 1] : '';
  const { code, rapport } = await controler(url);
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env,
    lien = GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : '',
    corps = `${rapport}\n${lien ? `Détail : ${lien}\n` : ''}`;
  if (args.includes('--essai')) {
    console.log(`Essai : code ${code}, sans ticket ouvert → ${actionTicket(code, null)}`);
    process.exit(code);
  }
  const n = ticketOuvert(),
    action = actionTicket(code, n);
  if (action === 'ouvrir')
    gh('issue', 'create', '--title', TITRE, '--body', corps + '\nCe ticket se fermera seul quand tout remarchera.');
  if (action === 'completer') gh('issue', 'comment', String(n), '--body', corps);
  if (action === 'fermer') gh('issue', 'close', String(n), '--comment', 'Tout remarche.\n\n' + corps);
  console.log('Ticket : ' + action);
  process.exit(code);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
