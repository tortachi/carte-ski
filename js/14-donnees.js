/*
 * Données et fonctionnement de fond : mode essai, sauvegarde (export / import), onglets multiples,
 * bouton « retour », journal des erreurs, place prise par les données, fenêtres (clavier, lecteur d'écran).
 */
import {
  $,
  ERR_KEY,
  SIM,
  TZ,
  addDays,
  arr,
  cut,
  dayOf,
  drop,
  fmt,
  html,
  isDay,
  load,
  nowMin,
  nowT,
  obj,
  onErrLog,
  parisTime,
  save,
  showIn,
  toMin,
  toast
} from './01-outils.js';
import {
  DAY,
  STAY,
  WIDE,
  byId,
  cleanPois,
  done,
  loadDoneAt,
  mine,
  setDONEAT,
  setDone,
  setFav,
  setMine
} from './04-etat.js';
import { closeSheet, drawDone, drawPoi, pickMode, setPickMode } from './05-carte.js';
import { fillPlaces } from './06-trajet.js';
import { renderIt, renderList, renderMe } from './07-vues.js';
import { T3 } from './08-vue-3d.js';
import { renderDayList, todayStr } from './09-meteo-soleil.js';
import { REC, setREC, trkDays, trkFlush, trkForget } from './10-gps.js';
import { go } from './11-carnet.js';
import { renderToday, tdCard, tdSlot } from './12-aujourdhui.js';
/* ================= Mode essai : faire comme si on était pendant le séjour =================
 * L'horloge décalée est dans js/01-outils.js (SIM, nowT). Au lancement, on garde une copie des données
 * (sauf traces GPS, météo et journal des erreurs) ; à l'arrêt, on la remet : rien de l'essai ne reste. */
const SIM_KEY = 'tvi3.sim',
  SIM_BK = 'tvi3.simBk',
  SIM_OUT = k2 =>
    k2.startsWith('tvi3.trk.') || ['tvi3.wx', 'tvi3.etatp', 'tvi3.err', 'tvi3.rec', SIM_KEY, SIM_BK].includes(k2);
function simKeys() {
  const ks = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k2 = localStorage.key(i);
      if (k2 && k2.startsWith('tvi3.') && !SIM_OUT(k2)) ks.push(k2);
    }
  } catch (e) {}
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
    try {
      simKeys().forEach(k2 => (bk[k2] = localStorage.getItem(k2)));
    } catch (e) {
      toast("Stockage indisponible : impossible de lancer l'essai");
      return;
    }
    if (!save(SIM_BK, bk, true)) {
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
  try {
    if (localStorage.getItem(SIM_BK) !== null) {
      simKeys().forEach(k2 => {
        if (!(k2 in bk)) localStorage.removeItem(k2);
      });
      for (const [k2, v] of Object.entries(bk)) if (typeof v === 'string') localStorage.setItem(k2, v);
    }
  } catch (e) {} // stockage bloqué ou plein : on arrête quand même l'essai
  drop(SIM_BK);
  drop(SIM_KEY);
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

/* ================= Sauvegarde : exporter / importer ses données ================= */
// gardés hors des sauvegardes : propres à ce téléphone ou recalculés (mode essai, GPS déjà autorisé…)
const BK_SKIP = new Set([
  'tvi3.wx',
  'tvi3.etatp',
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
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k2 = localStorage.key(i);
      if (k2 && k2.startsWith('tvi3.') && !BK_SKIP.has(k2)) ks.push(k2);
    }
  } catch (e) {}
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
export async function bkExport() {
  trkFlush(); // la trace GPS du jour, même les derniers points pas encore écrits
  const data = {};
  bkKeys().forEach(k2 => {
    try {
      data[k2] = localStorage.getItem(k2);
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
  if ($('#vToday').classList.contains('on')) renderToday();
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
        ${t ? html`Dernière sauvegarde ${dayOf(t) === todayStr() ? "aujourd'hui" : dayOf(t) === addDays(todayStr(), -1) ? 'hier' : html`il y a ${Math.round((Date.parse(todayStr()) - Date.parse(dayOf(t))) / 864e5)} jours`}.` : "Aucune sauvegarde pour l'instant."}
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
  const cur = k2 => {
    try {
      return localStorage.getItem(k2);
    } catch (e) {
      return null;
    }
  };
  const put = (k2, v) => {
    try {
      localStorage.setItem(k2, typeof v === 'string' ? v : JSON.stringify(v));
      return true;
    } catch (e) {
      return false;
    }
  };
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
      try {
        localStorage.removeItem(k2);
      } catch (e) {}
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
      try {
        localStorage.removeItem(k2);
      } catch (e) {}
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
$('#bkExp').onclick = () => bkExport();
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

/* ================= Plusieurs onglets ouverts =================
 * Chaque onglet réécrit toutes les pistes faites, favoris et points : sans resynchronisation,
 * le dernier onglet qui enregistre effacerait ce que l'autre vient d'ajouter. */
let STALE = false;
function syncFromStorage() {
  const ids = v => arr(v).filter(i => typeof i === 'string');
  setDone(new Set(ids(load('tvi3.done', []))));
  setFav(new Set(ids(load('tvi3.fav', []))));
  setMine(cleanPois(load('tvi3.pois', [])));
  setDONEAT(loadDoneAt());
  DAY.list = arr(obj(load('tvi3.day', {})).list)
    .filter(id => byId[id])
    .slice(0, 14);
  drawPoi();
  drawDone();
  renderList();
  renderMe();
  renderIt();
  renderDayList();
  fillPlaces();
  if ($('#vToday').classList.contains('on')) renderToday();
}
window.addEventListener('storage', e => {
  if (!e.key || !e.key.startsWith('tvi3.') || BK_SKIP.has(e.key)) return;
  // onglet en arrière-plan : on recharge tout quand il revient (sauf GPS en cours) ; sinon on resynchronise
  if (document.hidden && !REC) STALE = true;
  else syncFromStorage();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !STALE) return;
  STALE = false;
  location.reload();
});

/* ================= Bouton ou geste « retour » =================
 * L'appli n'a qu'une page : sans cela, « retour » sur Android quitte la carte au lieu de fermer
 * la fiche ouverte. Une entrée d'historique « garde » est remise après chaque retour intercepté. */
function backClose() {
  const d = document.querySelector('.dlg.on');
  if (d) return (d.classList.remove('on'), true);
  if ($('#lay').classList.contains('on')) return ($('#lay').classList.remove('on'), true);
  if ($('#sheet').classList.contains('on')) return (closeSheet(), true);
  if (T3 && T3.pano_on) return (T3.panoOff(), true);
  if ($('#v3d').classList.contains('on')) return ($('#x3d').click(), true);
  if (pickMode) {
    setPickMode(null);
    $('#pickhint').classList.remove('on');
    return true;
  }
  if (!WIDE.matches && document.querySelector('.view.on:not(#vMap)')) return (go('vMap'), true);
  return false;
}
export function backGuard() {
  try {
    history.pushState({ carte: 1 }, '');
  } catch (e) {
    return;
  }
  window.addEventListener('popstate', () => {
    if (backClose()) history.pushState({ carte: 1 }, '');
    else history.back(); // rien à fermer : on laisse vraiment quitter
  });
}

/* ================= Journal des erreurs (affichage) =================
 * Les erreurs sont enregistrées par logErr (js/01-outils.js) ; la section n'apparaît que s'il y en a. */
const errDate = t =>
  new Date(+t || 0).toLocaleString('fr-FR', { timeZone: TZ, dateStyle: 'short', timeStyle: 'medium' });
const errAll = () => arr(load(ERR_KEY, [])).filter(e => e && typeof e.m === 'string');
function errRender() {
  const box = $('#sErr');
  if (!box) return;
  const a = errAll();
  box.hidden = !a.length;
  $('#errList').innerHTML = html`${a
    .slice()
    .reverse()
    .map(e => html`<li>${e.m}<small>${errDate(e.t)}${e.w ? ' · ' + e.w : ''}</small></li>`)}`;
}
const errText = () =>
  errAll()
    .map(e => `${errDate(e.t)} | ${e.m}${e.w ? ' | ' + e.w : ''}`)
    .join('\n') + `\nVersion ${$('#verN').textContent} · ${navigator.userAgent}`;
// Envoyer : feuille de partage du téléphone (Mail, Messages, WhatsApp…), sinon un e-mail prérempli.
// Rien n'est envoyé tout seul : c'est l'utilisateur qui choisit à qui, et voit le texte avant d'envoyer.
$('#errSend').onclick = async () => {
  const txt = "Problèmes rencontrés par la carte Tignes – Val d'Isère :\n\n" + errText();
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Journal des erreurs – carte ski', text: txt });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  location.href =
    'mailto:?subject=' +
    encodeURIComponent('Journal des erreurs – carte ski') +
    '&body=' +
    encodeURIComponent(cut(txt, 1800));
};
$('#errCopy').onclick = async () => {
  const txt = errText();
  try {
    await navigator.clipboard.writeText(txt);
    toast('Journal copié');
  } catch (e) {
    toast('Copie impossible sur ce téléphone');
  }
};
$('#errClr').onclick = () => {
  save(ERR_KEY, []);
  errRender();
  toast('Journal effacé');
};
onErrLog(errRender);
errRender();

/* ================= Place prise par les données =================
 * Safari garde environ 5 millions de caractères dans le stockage local ; une journée GPS en prend environ
 * 100 000. Au-delà, plus rien ne s'enregistre : on prévient dès 80 %. (navigator.storage.estimate()
 * compterait aussi la carte hors ligne, qui est rangée à part et n'a pas cette limite.) */
const MEM_MAX = 5e6;
function memUsed() {
  let n = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k2 = localStorage.key(i);
      n += k2.length + (localStorage.getItem(k2) || '').length;
    }
  } catch (e) {
    return null;
  }
  return n;
}
export function bkMemShow() {
  const o = $('#bkMem'),
    n = memUsed();
  if (!o || n === null) return;
  const pc = Math.min(100, Math.round((n / MEM_MAX) * 100)),
    full = pc >= 80;
  o.hidden = false;
  o.textContent =
    `Place occupée par vos données : ${(n / 1e6).toFixed(1).replace('.', ',')} Mo sur environ 5 Mo (${pc} %)` +
    (full ? '. Presque plein : exportez, puis supprimez une ancienne journée GPS.' : '.');
  o.style.color = full ? 'var(--r)' : '';
  o.style.fontWeight = full ? '700' : '';
}

/* ================= Fenêtres : clavier et lecteur d'écran =================
 * À l'ouverture d'une fenêtre (.dlg.on), le focus y entre ; Tab reste dedans ; à la fermeture, il revient
 * sur le bouton qui l'avait ouverte. Les fenêtres s'ouvrent et se ferment en changeant leur classe « on » :
 * on observe donc ce changement plutôt que de modifier chaque bouton. */
const dlgFrom = new Map();
const dlgFocusables = d =>
  [...d.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')].filter(
    x => !x.disabled && x.offsetParent !== null
  );
const dlgObs = new MutationObserver(ms =>
  ms.forEach(m => {
    const d = m.target,
      on = d.classList.contains('on');
    if (on && !dlgFrom.has(d)) {
      dlgFrom.set(d, document.activeElement);
      requestAnimationFrame(() => {
        if (d.contains(document.activeElement)) return; // un champ a déjà pris le focus
        const box = d.firstElementChild;
        box.setAttribute('tabindex', '-1');
        box.focus();
      });
    } else if (!on && dlgFrom.has(d)) {
      const back = dlgFrom.get(d);
      dlgFrom.delete(d);
      if (back && back.isConnected && back !== document.body && typeof back.focus === 'function') back.focus();
    }
  })
);
document.querySelectorAll('.dlg').forEach(d => dlgObs.observe(d, { attributes: true, attributeFilter: ['class'] }));
document.addEventListener('keydown', e => {
  if (e.key === 'Tab') {
    const d = document.querySelector('.dlg.on');
    if (!d) return;
    const f = dlgFocusables(d);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) {
      e.preventDefault();
      f[f.length - 1].focus();
    } else if (!e.shiftKey && (i === -1 || i === f.length - 1)) {
      e.preventDefault();
      f[0].focus();
    }
    return;
  }
  // éléments rendus cliquables avec role="button" (étapes du trajet) : Entrée et Espace les activent
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role=button]:not(button)')) {
    e.preventDefault();
    e.target.click();
  }
});

// modifiées depuis d'autres fichiers (un import ne peut pas être réaffecté)
export const setBkPend = v => (bkPend = v); // pour les tests
