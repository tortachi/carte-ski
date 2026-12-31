// @ts-check
/* ================= Sauvegarde : exporter / importer ses données ================= */
import { signaler } from '../base/evenements.js';
import { $, avertir, html, objet, tableau } from '../base/outils.js';
import {
  baseCoupee,
  cles,
  ecrire,
  ecrireBrut,
  ecrituresFinies,
  estDifferee,
  lireBrut,
  lireJson,
  supprimer
} from '../base/stockage.js';
import { aujourdhui } from '../base/temps.js';
import { changerENREGISTREMENT, ecrireTrace, lireTraceStockee, oublierTrace } from '../gps/suivi.js';
// gardés hors des sauvegardes : propres à ce téléphone ou recalculés (mode essai, GPS déjà autorisé…)
export const CLES_NON_SAUVEGARDEES = new Set([
  'tvi3.wx',
  'tvi3.bera',
  // guidage en cours : utile une demi-heure, sur ce téléphone
  'tvi3.guidage',
  // ouvertures des remontées (recalculées) et signalements (valables le jour même seulement)
  'tvi3.ouv',
  'tvi3.sig',
  'tvi3.todaySeen',
  'tvi3.bkT',
  'tvi3.err',
  'tvi3.rec',
  'tvi3.sim',
  'tvi3.simBk',
  'tvi3.gpsOk',
  'tvi3.q3',
  'tvi3.q3run',
  'tvi3.nouv'
]);
export function clesSauvegarde() {
  const ks = [];
  for (const k2 of cles())
    if (k2.startsWith('tvi3.') && !k2.startsWith('tvi3.trkq.') && !CLES_NON_SAUVEGARDEES.has(k2)) ks.push(k2);
  return ks.sort();
}
// Texte à sauvegarder pour une clé. Une trace GPS prend aussi les derniers points encore dans sa file d'attente (iOS a
// fermé l'appli avant qu'ils la rejoignent) : sans eux, la sauvegarde perdait jusqu'à 5 minutes de la journée.
/** @type {(k2: string) => string | null} */
function contenuASauver(k2) {
  const jour = k2.startsWith('tvi3.trk.') ? k2.slice(9) : '';
  return jour && lireBrut('tvi3.trkq.' + jour) !== null ? JSON.stringify(lireTraceStockee(jour)) : lireBrut(k2);
}
/** @type {(data: Record<string, string>) => string} */
function resumeSauvegarde(data) {
  const J = (/** @type {string} */ k2) => lireJson(data[k2]);
  const n = (/** @type {any} */ v) =>
    Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0;
  const days = Object.keys(data).filter(k2 => k2.startsWith('tvi3.trk.')).length;
  return (
    [
      [n(J('tvi3.done')), 'piste faite', 'pistes faites'],
      [n(J('tvi3.fav')), 'favori', 'favoris'],
      [n(J('tvi3.pois')), 'point perso', 'points perso'],
      [days, 'journée GPS', 'journées GPS'],
      [J('tvi3.rdv') ? 1 : 0, 'rendez-vous', 'rendez-vous']
    ]
      .filter(x => x[0])
      .map(([v, a, b]) => `${v} ${Number(v) > 1 ? b : a}`)
      .join(' · ') || 'aucune donnée'
  );
}
// Le fichier de sauvegarde de ce téléphone, prêt à être téléchargé ou partagé
function fichierSauvegarde() {
  /** @type {Record<string, string>} */
  const data = {};
  clesSauvegarde().forEach(k2 => {
    try {
      data[k2] = contenuASauver(k2);
    } catch (e) {}
  });
  const name = `carte-ski-sauvegarde-${aujourdhui()}.json`;
  const blob = new Blob([JSON.stringify({ app: 'carte-ski', v: 1, date: new Date().toISOString(), data })], {
    type: 'application/json'
  });
  return { data, blob, name, f: new File([blob], name, { type: 'application/json' }) };
}
// partage possible avec un fichier (feuille de partage du téléphone)
/** @type {(f: File) => boolean} */
const peutPartager = f => !!(navigator.canShare && navigator.canShare({ files: [f] }));
export async function exporterSauvegarde() {
  ecrireTrace(); // la trace GPS du jour, même les derniers points pas encore écrits
  const { data, blob, name, f } = fichierSauvegarde();
  try {
    if (peutPartager(f)) {
      await navigator.share({ files: [f], title: 'Sauvegarde carte ski' });
      sauvegardeFaite();
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  const u = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30000);
  avertir('Sauvegarde enregistrée : ' + resumeSauvegarde(data));
  sauvegardeFaite();
}
// Partage direct, sans téléchargement : messagerie, e-mail, Fichiers, iCloud Drive…
async function partagerSauvegarde() {
  ecrireTrace();
  const { f } = fichierSauvegarde();
  if (!peutPartager(f)) {
    avertir('Ce téléphone ne permet pas de partager un fichier : utilisez « Exporter mes données ».');
    return;
  }
  try {
    await navigator.share({ files: [f], title: 'Sauvegarde carte ski' });
    sauvegardeFaite();
  } catch (e) {
    if (e.name !== 'AbortError') avertir('Partage impossible : utilisez « Exporter mes données ».');
  }
}
// date de la dernière sauvegarde (écrite à chaque export ou import)
function sauvegardeFaite() {
  ecrire('tvi3.bkT', Date.now());
  signaler('aujourdhui');
}
/** @type {Record<string, string> | null} */
export let sauvegardeEnAttente = null;
/** @type {(file?: File) => Promise<void>} */
export async function choisirSauvegarde(file) {
  if (!file) return;
  // deux semaines de traces GPS approchent 9 Mo
  if (file.size > 40e6) {
    avertir('Fichier trop gros pour une sauvegarde');
    return;
  }
  let o;
  try {
    o = JSON.parse(await file.text());
  } catch (e) {
    avertir("Ce fichier n'est pas une sauvegarde de la carte");
    return;
  }
  if (!o || o.app !== 'carte-ski' || !o.data || typeof o.data !== 'object') {
    avertir("Ce fichier n'est pas une sauvegarde de la carte");
    return;
  }
  /** @type {Record<string, string>} */
  const data = {};
  for (const [k2, v] of Object.entries(o.data))
    if (typeof k2 === 'string' && /^tvi3\.[\w.-]+$/.test(k2) && !CLES_NON_SAUVEGARDEES.has(k2) && typeof v === 'string')
      data[k2] = v;
  if (!Object.keys(data).length) {
    avertir('Sauvegarde vide');
    return;
  }
  sauvegardeEnAttente = data;
  $('#bkInfo').innerHTML = html`<b>${file.name}</b
    ><br />${o.date ? html`Créée le ${new Date(o.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}<br />` : ''}Contient
    : ${resumeSauvegarde(data)}`;
  $('#dlgBk').classList.add('on');
}
// Les traces GPS s'écrivent en différé, et la page peut se fermer à tout instant : une trace est remplacée sur place,
// jamais effacée puis réécrite. Les effacements (traces absentes du fichier, files d'attente) viennent en dernier, une
// fois l'import réussi et enregistré.
const BASE_COUPEE = 'Import impossible pour le moment : fermez puis rouvrez l’appli, puis recommencez';
/** @type {(mode: 'merge' | 'replace') => Promise<void>} */
export async function appliquerSauvegarde(mode) {
  const data = sauvegardeEnAttente;
  if (!data) return;
  // les traces n'iraient qu'en mémoire, et le rechargement à la fin de l'import les perdrait
  if (baseCoupee()) return void avertir(BASE_COUPEE, true);
  const J = lireJson;
  const cur = lireBrut;
  /** @type {(k2: string, v: unknown) => boolean} */
  const put = (k2, v) => ecrireBrut(k2, typeof v === 'string' ? v : JSON.stringify(v));
  ecrireTrace(); // trace GPS en cours : écrite maintenant, pour qu'elle soit fusionnée avec celle du fichier
  // copie de l'état actuel : si la mémoire sature pendant l'import, on remet tout comme avant
  /** @type {Record<string, string>} */
  const snap = {};
  clesSauvegarde().forEach(k2 => {
    const c = contenuASauver(k2);
    if (c !== null) snap[k2] = c;
  });
  let ok = true;
  /** @type {string[]} */
  const aEffacer = [];
  if (mode === 'replace') {
    clesSauvegarde().forEach(k2 => {
      if (!estDifferee(k2)) supprimer(k2);
      else if (!(k2 in data)) aEffacer.push(k2);
    });
    aEffacer.push(...cles().filter(k2 => k2.startsWith('tvi3.trkq.'))); // file d'attente GPS : hors sauvegarde
    for (const [k2, v] of Object.entries(data)) ok = put(k2, v) && ok;
  } else
    for (const [k2, v] of Object.entries(data)) {
      // journée GPS : trace complète et file d'attente de ce téléphone, fusionnées avec celles du fichier
      const c = k2.startsWith('tvi3.trk.') ? JSON.stringify(lireTraceStockee(k2.slice(9))) : cur(k2);
      if (c === null) {
        ok = put(k2, v) && ok;
        continue;
      }
      const a = J(c, null),
        b = J(v, null);
      if (k2 === 'tvi3.done' || k2 === 'tvi3.fav' || k2 === 'tvi3.evite')
        ok = put(k2, [...new Set([...tableau(a), ...tableau(b)])]) && ok;
      else if (['tvi3.doneAt', 'tvi3.notesRestos', 'tvi3.notesPistes', 'tvi3.mots'].includes(k2)) {
        const m = { ...objet(b), ...objet(a) };
        ok = put(k2, m) && ok;
      } else if (k2 === 'tvi3.pois') {
        const ids = new Set(tableau(a).map(p => p && p.id));
        ok = put(k2, [...tableau(a), ...tableau(b).filter(p => p && !ids.has(p.id))]) && ok;
      } else if (k2.startsWith('tvi3.trk.')) {
        const seen = new Set(),
          m = [...tableau(a), ...tableau(b)]
            .filter(p => Array.isArray(p) && !seen.has(p[0]) && seen.add(p[0]))
            .sort((x, y) => x[0] - y[0]);
        ok = put(k2, m) && ok;
        aEffacer.push('tvi3.trkq.' + k2.slice(9));
      }
      // réglages, journée prévue, calques, affaires, rendez-vous : on garde ceux de ce téléphone
    }
  $('#dlgBk').classList.remove('on');
  sauvegardeEnAttente = null;
  if (!ok) {
    clesSauvegarde().forEach(k2 => {
      if (!(k2 in snap) || !estDifferee(k2)) supprimer(k2);
    });
    for (const [k2, v] of Object.entries(snap)) put(k2, v);
    await ecrituresFinies();
    avertir("Mémoire du téléphone pleine : import annulé, vos données n'ont pas changé");
    return;
  }
  // la trace gardée en mémoire ne doit pas écraser la trace importée au rechargement
  changerENREGISTREMENT(false);
  oublierTrace();
  await ecrituresFinies();
  if (baseCoupee()) return void avertir(BASE_COUPEE, true); // fermée pendant l'import : ni effacement, ni rechargement
  aEffacer.forEach(k2 => supprimer(k2));
  await ecrituresFinies();
  avertir(mode === 'replace' ? 'Données remplacées, rechargement…' : 'Données fusionnées, rechargement…');
  setTimeout(() => location.reload(), 900);
}
// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
// Sauvegarde : boutons de Séjour, posés une fois par initialiserSauvegarde() (appelée par js/main.js)
export function initialiserSauvegarde() {
  $('#bkExp').onclick = () => exporterSauvegarde();
  $('#bkShare').onclick = () => partagerSauvegarde();
  $('#bkImp').onclick = () => $('#bkFile').click();
  $('#bkFile').onchange = (/** @type {any} */ e) => {
    choisirSauvegarde(e.target.files[0]);
    e.target.value = '';
  };
  $('#bkMerge').onclick = () => appliquerSauvegarde('merge');
  $('#bkRepl').onclick = () => appliquerSauvegarde('replace');
  $('#bkCancel').onclick = () => {
    $('#dlgBk').classList.remove('on');
    sauvegardeEnAttente = null;
  };
}
