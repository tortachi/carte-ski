/*
 * Mode essai : faire comme si on était pendant le séjour.
 */
import { $, fmt, html, isDay, obj, showIn, toast, toMin } from '../base/outils.js';
import { cles, ecrireBrut, lireBrut, load, save, supprimer } from '../base/stockage.js';
import { addDays, dayOf, nowMin, nowT, parisTime, SIM, todayStr, TZ } from '../base/temps.js';
import { go } from '../ecrans/navigation.js';
import { STAY } from '../etat.js';
import { REC } from '../gps/suivi.js';
/*
 * Données et fonctionnement de fond : mode essai, sauvegarde (export / import), onglets multiples,
 * bouton « retour », journal des erreurs, place prise par les données, fenêtres (clavier, lecteur d'écran).
 */
/* ================= Mode essai : faire comme si on était pendant le séjour =================
 * L'horloge décalée est dans js/base/temps.js (SIM, nowT). Au lancement, on garde une copie des données
 * (sauf traces GPS, météo et journal des erreurs) ; à l'arrêt, on la remet : rien de l'essai ne reste. */
const SIM_KEY = 'tvi3.sim',
  SIM_BK = 'tvi3.simBk',
  SIM_OUT = k2 => k2.startsWith('tvi3.trk.') || ['tvi3.wx', 'tvi3.err', 'tvi3.rec', SIM_KEY, SIM_BK].includes(k2);
function simKeys() {
  const ks = [];
  for (const k2 of cles()) if (k2.startsWith('tvi3.') && !SIM_OUT(k2)) ks.push(k2);
  return ks;
}
// d = « AAAA-MM-JJ », m = minutes depuis minuit, heure de la station
export function simStart(d, m) {
  if (!isDay(d) || !Number.isFinite(m)) return;
  if (REC) {
    toast("Arrêtez d'abord l'enregistrement GPS");
    return;
  }
  // la copie n'est faite qu'au premier lancement : changer de jour pendant l'essai garde l'état d'avant l'essai
  if (!SIM) {
    const bk = {};
    simKeys().forEach(k2 => (bk[k2] = lireBrut(k2)));
    if (!save(SIM_BK, bk)) {
      toast("Mémoire pleine : impossible de lancer l'essai");
      return;
    }
  }
  if (!save(SIM_KEY, { off: parisTime(d, m * 60) - Date.now() })) return;
  save('tvi3.todaySeen', '');
  location.reload();
}
export function simStop(quiet) {
  const bk = obj(load(SIM_BK, null));
  if (lireBrut(SIM_BK) !== null) {
    simKeys().forEach(k2 => {
      if (!(k2 in bk)) supprimer(k2);
    });
    for (const [k2, v] of Object.entries(bk)) if (typeof v === 'string') ecrireBrut(k2, v);
  }
  supprimer(SIM_BK);
  supprimer(SIM_KEY);
  save('tvi3.todaySeen', '');
  if (!quiet) toast('Essai terminé : tout est comme avant');
  setTimeout(() => location.reload(), quiet ? 0 : 600);
}
const simLbl = () =>
  new Date(nowT()).toLocaleDateString('fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }) +
  ' ' +
  fmt(nowMin());
// version courte pour le bandeau, qui doit tenir à côté du titre sur un petit écran : « 21/03 12:30 »
const simShort = () => todayStr().slice(8, 10) + '/' + todayStr().slice(5, 7) + ' ' + fmt(nowMin());
function renderSim() {
  const b = $('#simB');
  b.hidden = !SIM;
  document.body.classList.toggle('sim', !!SIM);
  if (SIM) {
    b.textContent = 'Essai · ' + simShort();
    b.setAttribute('aria-label', `Mode essai : l'appli se croit le ${simLbl()}. Toucher pour l'arrêter.`);
  }
  $('#simStop').hidden = !SIM;
  $('#simGo').textContent = SIM ? "Changer l'heure de l'essai" : "Lancer l'essai";
  const d2 = addDays(STAY.from, 1);
  const Q = [
    [addDays(STAY.from, -3), 600, 'Trois jours avant'],
    [d2, 510, '2e jour · 8 h 30'],
    [d2, 750, '2e jour · 12 h 30'],
    [d2, 960, '2e jour · 16 h'],
    [d2, 1170, '2e jour · 19 h 30'],
    [STAY.to, 960, 'Dernier jour · 16 h']
  ];
  $('#simQuick').innerHTML = html`${Q.map(
    ([d, m, t]) => html`<button class="btn ghost" data-simd="${d}" data-simm="${m}">${t}</button>`
  )}`;
  if (!$('#simD').value) {
    $('#simD').value = SIM ? todayStr() : d2;
    $('#simH').value = SIM ? fmt(nowMin()) : '12:30';
  }
}
export function initSim() {
  // garde-fou : le vrai séjour a commencé, l'essai s'arrête tout seul
  if (SIM && dayOf(Date.now()) >= STAY.from) {
    simStop(true);
    return true;
  }
  renderSim();
  if (SIM) setInterval(() => ($('#simB').hidden ? 0 : ($('#simB').textContent = 'Essai · ' + simShort())), 30000);
  $('#simQuick').onclick = e => {
    const b = e.target.closest('[data-simd]');
    if (b) simStart(b.dataset.simd, +b.dataset.simm);
  };
  $('#simGo').onclick = () => {
    const m = toMin($('#simH').value);
    if (!isDay($('#simD').value) || m === null) {
      toast('Choisissez un jour et une heure');
      return;
    }
    simStart($('#simD').value, m);
  };
  $('#simStop').onclick = () => simStop();
  $('#simB').onclick = () => {
    go('vMe');
    setTimeout(() => showIn($('#sSim')), 60);
  };
  return false;
}
