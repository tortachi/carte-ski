/* ================= Sauvegarde : exporter / importer ses données ================= */
import { tdCard, tdSlot } from '../aujourdhui/cartes.js';
import { signaler } from '../base/evenements.js';
import { $, arr, html, obj, toast } from '../base/outils.js';
import { cles, ecrireBrut, lireBrut, load, save, supprimer } from '../base/stockage.js';
import { todayStr } from '../base/temps.js';
import { done, mine } from '../etat.js';
import { setREC, trkFlush, trkForget } from '../gps/suivi.js';
import { trkDays } from '../gps/traces.js';
// gardés hors des sauvegardes : propres à ce téléphone ou recalculés (mode essai, GPS déjà autorisé…)
export const BK_SKIP = new Set([
  'tvi3.wx',
  'tvi3.todaySeen',
  'tvi3.bkT',
  'tvi3.err',
  'tvi3.rec',
  'tvi3.sim',
  'tvi3.simBk',
  'tvi3.gpsOk',
  'tvi3.q3',
  'tvi3.q3run'
]);
export function bkKeys() {
  const ks = [];
  for (const k2 of cles()) if (k2.startsWith('tvi3.') && !BK_SKIP.has(k2)) ks.push(k2);
  return ks.sort();
}
function bkSummary(data) {
  const J = k2 => {
    try {
      return JSON.parse(data[k2]);
    } catch (e) {
      return null;
    }
  };
  const n = v => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0);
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
      .map(([v, a, b]) => `${v} ${v > 1 ? b : a}`)
      .join(' · ') || 'aucune donnée'
  );
}
export async function bkExport(btn) {
  trkFlush(); // la trace GPS du jour, même les derniers points pas encore écrits
  const data = {};
  bkKeys().forEach(k2 => {
    try {
      data[k2] = lireBrut(k2);
    } catch (e) {}
  });
  const blob = new Blob([JSON.stringify({ app: 'carte-ski', v: 1, date: new Date().toISOString(), data })], {
      type: 'application/json'
    }),
    name = `carte-ski-sauvegarde-${todayStr()}.json`,
    f = new File([blob], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      await navigator.share({ files: [f], title: 'Sauvegarde carte ski' });
      bkDone();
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
  toast('Sauvegarde enregistrée : ' + bkSummary(data));
  bkDone();
}
// date de la dernière sauvegarde, pour le rappel du soir dans « Aujourd'hui »
function bkDone() {
  save('tvi3.bkT', Date.now());
  signaler('aujourdhui');
}
export function tdBackup() {
  const has = done.size || mine.length || trkDays().length;
  if (!has) return '';
  const t = +load('tvi3.bkT', 0),
    h = t ? (Date.now() - t) / 3600e3 : Infinity;
  // le soir après 20 h sans sauvegarde, ou à tout moment au-delà de 3 jours
  if (!((tdSlot() === 'eve' && h > 20) || h > 72)) return '';
  return tdCard(
    'Sauvegarder ma journée',
    html`<p>
        ${t ? html`Dernière sauvegarde ${h < 48 ? 'hier' : html`il y a ${Math.floor(h / 24)} jours`}.` : "Aucune sauvegarde pour l'instant."}
        Pistes faites, points et traces GPS ne sont que sur ce téléphone : exportez-les vers Fichiers, iCloud Drive ou
        l'iPad (AirDrop).
      </p>
      <button class="btn acc w100" data-tact="bk">Exporter mes données</button>`
  );
}
export let bkPend = null;
export async function bkPick(file) {
  if (!file) return;
  if (file.size > 8e6) {
    toast('Fichier trop gros pour une sauvegarde');
    return;
  }
  let o;
  try {
    o = JSON.parse(await file.text());
  } catch (e) {
    toast("Ce fichier n'est pas une sauvegarde de la carte");
    return;
  }
  if (!o || o.app !== 'carte-ski' || !o.data || typeof o.data !== 'object') {
    toast("Ce fichier n'est pas une sauvegarde de la carte");
    return;
  }
  const data = {};
  for (const [k2, v] of Object.entries(o.data))
    if (typeof k2 === 'string' && /^tvi3\.[\w.-]+$/.test(k2) && !BK_SKIP.has(k2) && typeof v === 'string') data[k2] = v;
  if (!Object.keys(data).length) {
    toast('Sauvegarde vide');
    return;
  }
  bkPend = data;
  $('#bkInfo').innerHTML = html`<b>${file.name}</b
    ><br />${o.date ? html`Créée le ${new Date(o.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}<br />` : ''}Contient
    : ${bkSummary(data)}`;
  $('#dlgBk').classList.add('on');
}
export function bkApply(mode) {
  const data = bkPend;
  if (!data) return;
  const J = (s, d) => {
    try {
      const v = JSON.parse(s);
      return v ?? d;
    } catch (e) {
      return d;
    }
  };
  const cur = lireBrut;
  const put = (k2, v) => ecrireBrut(k2, typeof v === 'string' ? v : JSON.stringify(v));
  trkFlush(); // trace GPS en cours : écrite maintenant, pour qu'elle soit fusionnée avec celle du fichier
  // copie de l'état actuel : si la mémoire sature pendant l'import, on remet tout comme avant
  const snap = {};
  bkKeys().forEach(k2 => {
    const c = cur(k2);
    if (c !== null) snap[k2] = c;
  });
  let ok = true;
  if (mode === 'replace') {
    bkKeys().forEach(k2 => {
      supprimer(k2);
    });
    for (const [k2, v] of Object.entries(data)) ok = put(k2, v) && ok;
  } else
    for (const [k2, v] of Object.entries(data)) {
      const c = cur(k2);
      if (c === null) {
        ok = put(k2, v) && ok;
        continue;
      }
      const a = J(c, null),
        b = J(v, null);
      if (k2 === 'tvi3.done' || k2 === 'tvi3.fav') ok = put(k2, [...new Set([...arr(a), ...arr(b)])]) && ok;
      else if (k2 === 'tvi3.doneAt') {
        const m = { ...obj(b), ...obj(a) };
        ok = put(k2, m) && ok;
      } else if (k2 === 'tvi3.pois') {
        const ids = new Set(arr(a).map(p => p && p.id));
        ok = put(k2, [...arr(a), ...arr(b).filter(p => p && !ids.has(p.id))]) && ok;
      } else if (k2.startsWith('tvi3.trk.')) {
        const seen = new Set(),
          m = [...arr(a), ...arr(b)]
            .filter(p => Array.isArray(p) && !seen.has(p[0]) && seen.add(p[0]))
            .sort((x, y) => x[0] - y[0]);
        ok = put(k2, m) && ok;
      }
      // réglages, journée prévue, calques, affaires, rendez-vous : on garde ceux de ce téléphone
    }
  $('#dlgBk').classList.remove('on');
  bkPend = null;
  if (!ok) {
    bkKeys().forEach(k2 => {
      supprimer(k2);
    });
    for (const [k2, v] of Object.entries(snap)) put(k2, v);
    toast("Mémoire du téléphone pleine : import annulé, vos données n'ont pas changé");
    return;
  }
  // la trace gardée en mémoire ne doit pas écraser la trace importée au rechargement
  setREC(false);
  trkForget();
  toast(mode === 'replace' ? 'Données remplacées, rechargement…' : 'Données fusionnées, rechargement…');
  setTimeout(() => location.reload(), 900);
}
$('#bkExp').onclick = e => bkExport(e.currentTarget);
$('#bkImp').onclick = () => $('#bkFile').click();
$('#bkFile').onchange = e => {
  bkPick(e.target.files[0]);
  e.target.value = '';
};
$('#bkMerge').onclick = () => bkApply('merge');
$('#bkRepl').onclick = () => bkApply('replace');
$('#bkCancel').onclick = () => {
  $('#dlgBk').classList.remove('on');
  bkPend = null;
};

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setBkPend = v => (bkPend = v); // pour les tests
