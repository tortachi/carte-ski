/*
 * Tout ce qui concerne le séjour : carnet et défis, liste d'affaires, onglets,
 * écran « Aujourd'hui » (et mise en page grand écran), rendez-vous à deux, demain, installation,
 * hors ligne, résumé du séjour en image, données datées, sauvegarde (export / import).
 */
/* ================= Carnet & défis ================= */
const sideOf = p => {
  const [x] = midOf(p.s);
  return x > 770 ? 'val' : 'tig';
};
async function dayStats() {
  const days = {};
  Object.entries(DONEAT).forEach(([id, d]) => {
    const p = byId[id];
    if (!p) return;
    (days[d] = days[d] || { p: [], trk: null }).p.push(p);
  });
  for (const d of trkDays()) {
    (days[d] = days[d] || { p: [], trk: null }).trk = await trkStats(trkLoad(d));
    days[d].first = (trkLoad(d)[0] || [0])[0];
    days[d].last = (trkLoad(d).slice(-1)[0] || [0])[0];
  }
  // une piste découpée en tronçons de même nom compte une fois (après les journées GPS, qui peuvent n'avoir aucune piste cochée)
  Object.values(days).forEach(D => {
    const seen = new Set();
    D.u = D.p.filter(p => {
      const k2 = (p.n || p.id) + '|' + p.c;
      if (seen.has(k2)) return false;
      seen.add(k2);
      return true;
    });
  });
  return days;
}
async function renderCarnet() {
  const days = await dayStats();
  const ks = Object.keys(days).sort();
  const tot = { n: 0, dz: 0, km: 0, vmax: 0 };
  let best = null;
  const rows = ks
    .map(d => {
      const D = days[d];
      const dz = D.p.reduce((a, p) => a + p.dz, 0);
      const dd = Math.max(dz, D.trk ? D.trk.desc : 0);
      tot.n += D.u.length;
      tot.dz += dd;
      tot.km += D.trk ? D.trk.dist : D.p.reduce((a, p) => a + p.L, 0);
      if (D.trk) tot.vmax = Math.max(tot.vmax, D.trk.vmax);
      if (!best || dd > best.dd) best = { d, dd };
      return `<div class="card" style="padding:10px 12px"><b>${new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</b><div class="small">${D.u.length} piste${D.u.length > 1 ? 's' : ''} · ${(dd / 1000).toFixed(1).replace('.', ',')} km de dénivelé${D.trk ? ` · ${km(D.trk.dist)} parcourus · max ${Math.round(D.trk.vmax)} km/h${D.trk.dur ? ' · ' + dur(D.trk.dur) : ''}` : ''}</div><div class="chips" style="margin-top:6px">${D.u
        .slice(0, 14)
        .map(
          p =>
            `<button type="button" class="chip" style="height:28px;font-size:13px" data-act="show" data-id="${esc(p.id)}"><i style="background:${CC[p.c]}"></i>${esc(p.n || 'sans nom')}</button>`
        )
        .join(
          ''
        )}${D.u.length > 14 ? `<span class="small">+${D.u.length - 14}</span>` : ''}</div>${(D.trk && D.trk.dist > 0) || trkHas(d) ? `<div class="row" style="margin-top:8px"><button class="btn ghost" style="min-height:40px;padding:0 12px" data-act="trkview" data-id="${d}">Voir la trace</button><button class="btn ghost" style="min-height:40px;padding:0 12px" data-act="trkgpx" data-id="${d}">GPX</button><button class="btn ghost" style="min-height:40px;padding:0 12px" data-act="trkdel" data-id="${d}" aria-label="Supprimer la trace">Supprimer la trace</button></div>` : ''}</div>`;
    })
    .reverse();
  // un seul bloc de chiffres pour tout le séjour, en haut de l'écran Séjour
  const dp = PI.filter(p => done.has(p.id) && p.n),
    dz = ks.length ? tot.dz : dp.reduce((s, p) => s + p.dz, 0); // pistes cochées sans date : on compte leur dénivelé
  $('#stats').innerHTML =
    `<div class="stat"><b>${ks.length}</b><span>jour${ks.length > 1 ? 's' : ''} de ski</span></div><div class="stat"><b>${dp.length}</b><span>piste${dp.length > 1 ? 's' : ''} faite${dp.length > 1 ? 's' : ''}</span></div><div class="stat" style="background:#111"><b>${(dz / 1000).toFixed(1).replace('.', ',')} km</b><span>de dénivelé</span></div><div class="stat" style="background:var(--r)"><b>${tot.vmax ? Math.round(tot.vmax) : '—'}</b><span>km/h record</span></div>`;
  $('#carnet').innerHTML = ks.length
    ? `${best ? `<p class="small">Meilleure journée : ${new Date(best.d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })}, ${(best.dd / 1000).toFixed(1).replace('.', ',')} km de dénivelé.</p>` : ''}${rows.join('')}<button class="btn acc" id="shareOpen" style="width:100%;margin-top:4px">Partager mon séjour</button>`
    : '<p class="small">Cochez vos pistes ou enregistrez vos journées au GPS : le carnet se remplit tout seul.</p>';
  // mêmes chiffres que les cases du haut de l'écran : avant, le bilan comptait aussi les tronçons sans nom
  // (done.size) et oubliait le dénivelé des pistes cochées sans date
  BILAN = () =>
    `Mon ski à Tignes – Val d'Isère : ${ks.length} jour${ks.length > 1 ? 's' : ''}, ${dp.length} piste${dp.length > 1 ? 's' : ''}, ${(dz / 1000).toFixed(1).replace('.', ',')} km de dénivelé${tot.vmax ? ', record ' + Math.round(tot.vmax) + ' km/h' : ''}. Badges : ${BADGES_OK.join(', ') || 'aucun'}.`;
  renderBadges(days);
}
let BADGES_OK = [],
  BILAN = null;
const trkHas = d => {
  try {
    return localStorage.getItem('tvi3.trk.' + d) !== null;
  } catch (e) {
    return false;
  }
};
document.addEventListener('click', e => {
  if (e.target.closest('#shareOpen')) {
    $('#dlgShare').classList.add('on');
    return;
  }
  if (e.target.closest('#dlgShare button')) $('#dlgShare').classList.remove('on');
});
$('#shareBilan').onclick = async () => {
  if (!BILAN) return;
  const t = BILAN();
  try {
    if (navigator.share) {
      await navigator.share({ text: t });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(t);
    toast('Bilan copié');
  } catch (e) {
    toast(t);
  }
};
function renderBadges(days) {
  const has = n => PI.some(p => key(p.n) === n && done.has(p.id));
  const named = PI.filter(p => p.n);
  const dn = named.filter(p => done.has(p.id));
  const bl = s => named.filter(p => p.c === 'n' && sideOf(p) === s);
  const cnt = a => a.filter(p => done.has(p.id)).length;
  const dv = Object.values(days);
  const maxD = Math.max(
    0,
    ...dv.map(D =>
      Math.max(
        D.p.reduce((a, p) => a + p.dz, 0),
        D.trk ? D.trk.desc : 0
      )
    )
  );
  const vmax = Math.max(0, ...dv.map(D => (D.trk ? D.trk.vmax : 0)));
  const both = dv.some(D => D.p.some(p => sideOf(p) === 'val') && D.p.some(p => sideOf(p) === 'tig'));
  const early = dv.some(D => D.trk && D.first && D.first < 9 * 3600);
  const late = dv.some(D => D.trk && D.last >= 16.5 * 3600);
  const B = [
    ['La Face', 'Face de Bellevarde, piste olympique', has('face de bellevarde')],
    ['La Sache', 'La plus longue noire du domaine', has('sache')],
    ['La Leisse', 'Naturide du glacier', has('leisse')],
    ['La Forêt', 'Les bosses dans les arbres du Fornet', has('foret')],
    ['Glacier', 'Une piste qui part au-dessus de 3300 m', dn.some(p => p.top >= 3300)],
    ['Deux stations', "Tignes et Val d'Isère le même jour", both],
    ['Noires de Val', "Toutes les noires côté Val d'Isère", cnt(bl('val')), bl('val').length],
    ['Noires de Tignes', 'Toutes les noires côté Tignes', cnt(bl('tig')), bl('tig').length],
    ['20 rouges', '20 rouges différentes', Math.min(20, dn.filter(p => p.c === 'r').length), 20],
    ['50 pistes', '50 pistes différentes', Math.min(50, dn.length), 50],
    ['5 000 m', '5 000 m de dénivelé en une journée', Math.min(5000, Math.round(maxD)), 5000],
    ['80 km/h', 'Une pointe à 80 km/h (GPS)', Math.min(80, Math.round(vmax)), 80],
    ['Lève-tôt', 'Sur les skis avant 9 h (GPS)', early],
    ['Dernière benne', 'Encore sur les pistes à 16 h 30 (GPS)', late]
  ];
  BADGES_OK = [];
  $('#badges').innerHTML = B.map(([n, d, v, max]) => {
    const ok = max ? v >= max : !!v;
    if (ok) BADGES_OK.push(n);
    return `<div class="bdg ${ok ? 'ok' : ''}"><b>${ok ? '★ ' : ''}${esc(n)}</b><small>${esc(d)}</small>${max ? `<div class="t"><i style="width:${Math.min(100, (v / max) * 100)}%"></i></div><small>${v} / ${max}</small>` : ''}</div>`;
  }).join('');
  $('#bdgN').textContent = `(${BADGES_OK.length}/${B.length})`;
}

/* ================= Liste d'affaires, mode éco ================= */
const PACK = [
  'Casque',
  'Masque et lunettes de soleil',
  'Crème solaire indice 50 et stick lèvres',
  'Gants + sous-gants',
  'Sous-couches et polaire',
  'Tour de cou / cagoule',
  'Forfaits',
  'Batterie externe et câble',
  'Carte vitale et assurance ski (secours sur piste payants)',
  'Petit sac à dos, gourde, en-cas',
  "Pièce d'identité, carte bancaire",
  'DVA, pelle, sonde (hors-piste uniquement)'
];
function renderPack() {
  const P = obj(load('tvi3.pack', {}));
  const packN = () => {
    const n = PACK.filter((t, i) => P[i]).length;
    $('#packN').textContent = `(${n}/${PACK.length})`;
  };
  packN();
  $('#pack').innerHTML =
    PACK.map(
      (t, i) =>
        `<label class="chk" style="margin:4px 0;font-weight:500"><input type="checkbox" data-pk="${i}" ${P[i] ? 'checked' : ''}> ${esc(t)}</label>`
    ).join('') + '<button class="btn ghost" id="packR" style="margin-top:6px">Tout décocher</button>';
  $('#pack').onchange = e => {
    const i = e.target.dataset.pk;
    if (i === undefined) return;
    const P2 = obj(load('tvi3.pack', {}));
    P2[i] = e.target.checked;
    save('tvi3.pack', P2);
    Object.assign(P, P2);
    packN();
  };
  $('#packR').onclick = () => {
    save('tvi3.pack', {});
    renderPack();
  };
}
function applyEco() {
  const on = !!ST.eco;
  if (on) document.documentElement.dataset.theme = 'dark';
  else if (document.documentElement.dataset.theme === 'dark' && ECO_SET) delete document.documentElement.dataset.theme;
  ECO_SET = on;
  $('#b3d').hidden = on;
  $('#sEco').checked = on;
  trkNote();
  if (on) {
    $('#gHi2') && ($('#gHi2').innerHTML = '');
    hLoaded.clear();
  }
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
    gpsStart();
  }
}
let ECO_SET = false;
$('#sGlove').onchange = e => {
  ST.glove = e.target.checked;
  save('tvi3.set', ST);
  applyGlove();
};
$('#sEco').onchange = e => {
  ST.eco = e.target.checked;
  save('tvi3.set', ST);
  applyEco();
  toast(ST.eco ? 'Mode économie activé' : 'Mode économie désactivé');
};
function initExtras2() {
  DONEAT = obj(load('tvi3.doneAt', {}));
  for (const k2 in DONEAT) if (!isDay(DONEAT[k2])) delete DONEAT[k2];
  renderPack();
  applyEco();
}

/* ================= Onglets ================= */
function go(v) {
  const wide = WIDE.matches;
  if (PANELS.includes(v)) PANEL = v;
  const pv = wide && v === 'vMap' ? PANEL : v;
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === pv || (wide && s.id === 'vMap')));
  document.querySelectorAll('#tabs button').forEach(b => {
    if (b.dataset.v === pv) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (!wide || v === 'vMap') closeSheet();
  $('#lay').classList.remove('on');
  if (v !== 'vMap' && !wide) {
    pickMode = null;
    $('#pickhint').classList.remove('on');
  }
  if ((v === 'vMap' || wide) && X0 !== undefined) apply();
  if (pv === 'vToday' && PI.length) renderToday();
  if (pv === 'vMe' && PI.length) {
    bkMemShow();
    renderTrk();
    renderCarnet();
    renderPack();
  }
  if (pv === 'vSos' && PI.length) renderSos();
  if (pv === 'vList' && PI.length && nearCat) renderNear();
  if (pv === 'vMe' && PI.length) renderPlan();
  if (pv !== 'vMap' && v !== 'vMap') {
    const el = $('#' + pv);
    if (el) el.scrollTop = 0;
  }
}
document.querySelector('#tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-v]');
  if (b) go(b.dataset.v);
});
$('#sosBtn').onclick = () => go('vSos');
document.querySelector('.secnav').addEventListener('click', e => {
  const a = e.target.closest('a');
  if (!a) return;
  e.preventDefault();
  const t = document.querySelector(a.getAttribute('href'));
  if (t) showIn(t, true);
});
$('#sosBack').onclick = () => go('vMap');
$('#srchBtn').onclick = () => {
  go('vList');
  $('.nearbox').hidden = !!$('#q').value.trim();
};
$('#srchBack').onclick = () => go('vMap');

/* ================= Aujourd'hui + grand écran ================= */
function focusSheet(x, y) {
  focusOn(x, y);
  if (!WIDE.matches) {
    ty -= svg.clientHeight * 0.24 * unit();
    apply();
  }
}
const tdCard = (t, b, id, fold) =>
  fold
    ? `<details class="card tdsec"${id ? ` id="${id}"` : ''}><summary><h3>${t}</h3></summary>${b}</details>`
    : `<div class="card"${id ? ` id="${id}"` : ''}><h3>${t}</h3>${b}</div>`;
const dDiff = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
function tdHead() {
  const t = todayStr();
  const lbl = new Date(nowT()).toLocaleDateString('fr-FR', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
  const before = dDiff(t, STAY.from),
    day = dDiff(STAY.from, t) + 1,
    len = dDiff(STAY.from, STAY.to) + 1;
  const sub =
    before > 1
      ? `J-${before} avant le séjour. La veille du départ, ouvrez la carte une fois en wifi pour la dernière version.`
      : before === 1
        ? 'Départ demain : ouvrez la carte en wifi ce soir pour tout mettre à jour.'
        : day <= len
          ? `Jour ${day} sur ${len} du séjour.`
          : 'Séjour terminé : le carnet reste dans « Séjour ».';
  return `<p class="tdate">${esc(lbl)}</p><h2>Aujourd'hui</h2><p class="lead">${sub}</p>`;
}
// Carte Météo unique : maintenant aux 3 altitudes, heure par heure (dépliable), demain ; le soir, demain d'abord
function tdWx(fold) {
  if (!HOSTED) return '';
  const btn = '<button class="btn ghost" id="wxR" data-tact="wx" style="min-height:36px">Actualiser</button>';
  // mode essai : la météo du jour choisi n'existe pas encore, « Actualiser » n'y changerait rien
  if (SIM && (!WX || !wxCovers()))
    return tdCard(
      'Météo',
      `<p class="small" style="margin-top:0">Mode essai : la météo du ${new Date(todayStr() + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} n'est pas encore connue. Pendant le séjour, elle s'affichera ici : maintenant aux trois altitudes, heure par heure et demain.</p>`,
      'tdWx',
      fold
    );
  if (!WX)
    return tdCard('Météo', `<p class="small">Pas encore de météo : connectez-vous au réseau.</p>${btn}`, 'tdWx', fold);
  const tom = wxTomorrowHTML(),
    tomDay = esc(new Date(tomorrowStr() + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long' })),
    foot = `${freshLine(WX.t, 180, 'Prévision Open-Meteo')}${btn}`;
  if (!wxCovers())
    return tdCard(
      'Météo',
      wxTooOld() + (tom ? `<h4 class="sub">Demain · ${tomDay}</h4>${tom}` : '') + btn,
      'tdWx',
      fold
    );
  if (tdSlot() === 'eve' && tom) return tdCard(`Météo de demain · ${tomDay}`, tom + foot, 'tdWx', fold);
  const m = Math.min(Math.max(nowMin(), 480), 1080);
  const rows = WXP.map((p, i) => {
    const T = wxVal(i, 'temperature_2m', m),
      C = wxVal(i, 'weather_code', m),
      G = wxVal(i, 'wind_gusts_10m', m),
      V = wxVal(i, 'visibility', m);
    const vis = V !== null && V < 10000 ? ' · visibilité ' + (V / 1000).toFixed(1).replace('.', ',') + ' km' : '';
    // une valeur manquante dans la prévision s'affiche « — » (et non « 0 km/h »)
    return `<div class="tdwx"><span>${esc(p[0])}</span><b>${T === null ? '—' : Math.round(T) + '°'}</b><small>${T === null ? 'pas de données' : WMO(C) + ' · rafales ' + (G === null ? '—' : Math.round(G) + ' km/h') + vis}</small></div>`;
  }).join('');
  const al = wxAlerts()
    .map(a => `<div class="warn">${esc(a)}</div>`)
    .join('');
  return tdCard(
    `Météo à ${fmt(m)}`,
    rows +
      al +
      `<details class="more" id="wxHoursD"><summary>Heure par heure à Bellevarde</summary>${wxHoursHTML()}</details>` +
      (tom ? `<h4 class="sub">Demain · ${tomDay}</h4>${tom}` : '') +
      foot,
    'tdWx',
    fold
  );
}
// Carte « Où skier » unique (contenu : condHTML, js/09-meteo-soleil.js)
function tdBest(fold) {
  return tdCard('Où skier', condHTML(), 'tdBest', fold);
}
// « Partir avant 16:05 » : même affichage depuis la position GPS ou depuis un point choisi
function deadHTML(D, gps) {
  if (D.free)
    return `<div class="res"><div class="big">Retour à skis, sans remontée</div><div class="small" style="color:#fff;opacity:.9;margin-top:6px">Environ ${dur(D.skiT)} : pas d'heure limite (rentrez avant la fermeture des pistes).</div></div>`;
  const left = D.ski !== null ? D.ski - nowMin() : null;
  let h = '';
  if (D.ski !== null)
    h += `<div class="res" style="background:${left < 30 && left > -600 ? 'var(--r)' : 'var(--head)'}"><div class="big">Partir avant ${fmt(D.ski)}</div><div class="small" style="color:#fff;opacity:.9;margin-top:6px">${gps ? 'Depuis votre position' : 'Depuis ce point'}, trajet ${dur(D.skiT)} au niveau ${['', 'bleu', 'rouge', 'noir'][ST.lvl]}, marge de 5 min comprise${left > 0 && left < 600 ? ' · il reste ' + dur(left * 60) : left <= 0 && left > -600 ? ' · liaison probablement ratée' : ''}.</div></div>`;
  if (D.bus !== null && (D.ski === null || D.bus > D.ski + 10))
    h += `<div class="warn">${D.ski === null ? 'Liaison à skis fermée' : 'Plan B si vous ratez la liaison'} : train violet gratuit, partir au plus tard à ${fmt(D.bus)}.</div>`;
  return h;
}
function tdDead(fold) {
  const home = (VILLAGES.find(v => v[0] === ST.home) || VILLAGES[0])[1],
    m = nowMin(),
    last = m >= 840 && m <= toMin(ST.close) + 10;
  let from = '';
  if (!ME) {
    const o = [...$('#rFrom').options].filter(x => x.value && x.value !== 'gps:' && x.value !== 'home:');
    if (!o.some(x => x.value === tdFromV)) tdFromV = '';
    // pas de point imposé par défaut : sinon la carte affichait une erreur avant tout choix
    from = `<label for="tdFrom">Depuis</label><select id="tdFrom"><option value="">Choisir un point de départ…</option>${o.map(x => `<option value="${esc(x.value)}"${x.value === tdFromV ? ' selected' : ''}>${esc(x.textContent)}</option>`).join('')}</select>${GEO ? '<button class="btn ghost" data-tact="gps" style="margin-top:8px">Utiliser ma position</button>' : ''}`;
  }
  return tdCard(
    'Rentrer à la maison <small class="small" id="tdHomeSum"></small>',
    `<p class="small" style="margin-top:0">Vers <b>${esc(home)}</b> : dernières liaisons vers ${esc(ST.link)}, autres remontées vers ${esc(ST.close)} (à vérifier sur place, réglables dans « Séjour »).</p>${from}<div id="tdDead"><div id="tdDeadR">${ME ? '<p class="small">Calcul…</p>' : ''}</div></div><button class="btn ghost" data-tact="homego" style="width:100%;margin-top:8px">Itinéraire vers la maison</button>${last ? `<h4 class="sub">Dernière descente idéale</h4><div id="tdLast">${ME ? '<p class="small">Calcul…</p>' : '<p class="small">La plus belle descente qui finit à la maison : elle se calcule depuis votre position GPS.</p>'}</div>` : ''}`,
    'tdHome',
    fold
  );
}
let tdFromV = '';
document.addEventListener('change', e => {
  if (e.target && e.target.id === 'tdFrom') {
    tdFromV = e.target.value;
    homeDeadline();
  }
});
async function tdDeadCalc() {
  if (!ME) {
    homeDeadline();
    return;
  }
  const o = $('#tdDeadR');
  if (!o) return;
  const f = $('#tdFrom');
  if (f) {
    f.previousElementSibling.remove();
    if (f.nextElementSibling && f.nextElementSibling.dataset.tact === 'gps') f.nextElementSibling.remove();
    f.remove();
  }
  const G = await graphOr();
  if (!G || !ME || !$('#tdDeadR')) return;
  const src = placeNodes(G, 'gps:'),
    dst = placeNodes(G, 'home:');
  if (!src.length) return;
  if (src.some(s => dst.includes(s))) {
    if ($('#tdHomeSum')) $('#tdHomeSum').textContent = '· vous y êtes';
    o.innerHTML = '<p>Vous êtes déjà à la maison.</p>';
    return;
  }
  const D = latestDep(G, src, dst, ST.lvl);
  homeSum(D);
  if (!D) {
    o.innerHTML = '<div class="warn">Pas de trajet vers la maison à votre niveau depuis votre position.</div>';
    return;
  }
  o.innerHTML = deadHTML(D, true);
}
// L'essentiel du retour dans le titre de la carte « Rentrer à la maison », lisible même repliée
function homeSum(D) {
  const el = $('#tdHomeSum');
  if (!el) return;
  el.textContent = !D
    ? ''
    : D.free
      ? '· à skis, sans remontée'
      : D.ski !== null
        ? '· partir avant ' + fmt(D.ski)
        : D.bus !== null
          ? '· train violet avant ' + fmt(D.bus)
          : '· retour difficile';
}
function tdIdeaPick() {
  const ok = IT.filter(t => t.lvl === 'r' || ST.lvl >= 3);
  const windy = WX && wxAlerts().some(a => a.startsWith('Rafales'));
  let pool = windy ? ok.filter(t => !/Glacier|Iseran/.test(t.n)) : ok;
  if (!pool.length) pool = ok;
  return { t: pool[((dDiff('2026-01-01', todayStr()) % pool.length) + pool.length) % pool.length], windy };
}
const itUl = t =>
  `<ul class="itp">${itP(t)
    .map(
      p =>
        `<li><span class="dot" style="background:${CC[p.c]}"></span><b>${esc(p.n)}</b> <small>${CN[p.c]} · ${p.dz} m D-</small> ${done.has(p.id) ? '✓' : ''}</li>`
    )
    .join('')}</ul>`;
// Idée du jour (planning de la semaine, ou idée de journée de l'appli) : affichée dans « Ma journée » tant que rien n'est prévu
function tdIdea() {
  const d = todayStr(),
    P = stayDays().includes(d) && makePlan()[d],
    pick = '<button class="btn ghost" data-tact="day">Choisir mes pistes</button>';
  if (P) {
    const t = P.S.it && IT.find(x => x.id === P.S.it),
      ok = t && ST.lvl >= 2 && (t.lvl === 'r' || ST.lvl >= 3),
      // « Le grand tour Val ↔ Tignes » sous « Grand tour Val ↔ Tignes » : même nom, on ne le répète pas
      nm = x =>
        x
          .toLowerCase()
          .replace(/^(le|la|les|l') ?/, '')
          .trim(),
      same = ok && nm(t.n) === nm(P.S.n);
    return `<p class="small" style="margin:0">${P.manual ? 'Rien de prévu. Secteur choisi dans le planning :' : "Rien de prévu. Proposition de l'appli :"}</p><p style="color:var(--ink);font-weight:600;margin:4px 0">${esc(P.S.n)}</p><p class="small" style="margin-top:0">${P.manual ? '' : esc(secWhy(P.S, P.w))}</p>${ok ? `${same ? '' : `<p class="small" style="margin:6px 0 0">Idée : ${esc(t.n)}</p>`}${itUl(t)}` : ''}<div class="row"><button class="btn acc" data-tact="planday" data-id="${P.S.id}">${ok ? 'Calculer cette journée' : 'Préparer la journée'}</button>${pick}<button class="btn ghost" data-tact="plansee">Toute la semaine</button></div>`;
  }
  if (ST.lvl < 2)
    return `<p class="small" style="margin-top:0">Rien de prévu : l'appli peut choisir des pistes de votre niveau selon le soleil et la neige.</p><div class="row"><button class="btn acc" data-tact="sugg">Me proposer une journée</button>${pick}</div>`;
  const { t, windy } = tdIdeaPick();
  return `<p class="small" style="margin:0">Rien de prévu. Proposition de l'appli :</p><p style="color:var(--ink);font-weight:600;margin:4px 0">${esc(t.n)}</p><p class="small" style="margin-top:0">${esc(t.d)}${windy ? " Choisie à l'abri du vent." : ''}</p>${itUl(t)}<div class="row"><button class="btn acc" data-act="it" data-id="${t.id}">Calculer cette journée</button>${pick}</div>`;
}
function tdResume() {
  const t = todayStr(),
    last = dDiff(STAY.to, t);
  if (last < 0 || (last === 0 && nowMin() < 900)) return '';
  if (!Object.keys(DONEAT).length && !trkDays().length) return '';
  return tdCard(
    last === 0 ? 'Dernier jour : votre résumé' : 'Votre résumé du séjour',
    '<p>Une image avec la carte de vos traces, le dénivelé de chaque jour, vos records et vos défis, prête à envoyer.</p><button class="btn acc" data-tact="resume" style="width:100%">Créer l\'image du séjour</button>'
  );
}
// « Ma journée » (planificateur fixe de l'onglet) : l'idée du jour tant que rien n'est prévu, et son résumé dans le titre
function tdMine() {
  const box = $('#tdIdeaBox');
  if (!box) return;
  const L = DAY.list.map(id => byId[id]).filter(Boolean),
    fm = findMy();
  box.innerHTML = L.length ? '' : tdIdea() + (fm ? `<div class="row">${fm}</div>` : '');
  $('#tdDaySum').textContent = L.length
    ? `· ${L.length} piste${L.length > 1 ? 's' : ''}${L.every(p => done.has(p.id)) ? ' ✓' : ''}`
    : '· rien de prévu';
}
// Météo en une ligne en haut de l'onglet ; toucher ouvre la carte Météo complète
function tdWxLine() {
  if (!HOSTED || SIM || !WX || !wxCovers()) return '';
  const m = Math.min(Math.max(nowMin(), 480), 1080),
    T = wxVal(1, 'temperature_2m', m),
    C = wxVal(1, 'weather_code', m);
  if (T === null) return '';
  const al = wxAlerts();
  return `<button class="tdwxl" data-tact="wxgo"><span>${esc(WMO(C))} · <b>${Math.round(T)}°</b> à Bellevarde${al.length ? ` · <span class="tdwxa">⚠ ${esc(al[0].split(/[ :]/)[0])}</span>` : ''}</span><span aria-hidden="true">›</span></button>`;
}
// Ordre des cartes selon le moment de la journée (toutes repliées, l'utilisateur ouvre ce qu'il veut)
function tdSlot(m = nowMin()) {
  const cl = toMin(ST.close) || 1020;
  return m < 660 ? 'am' : m < 840 ? 'day' : m <= cl + 10 ? 'pm' : 'eve';
}
// Trois cartes, chacune une seule fois : Où skier, Météo (avec demain), Rentrer à la maison
const TD_ORDER = {
  am: [['best'], ['home', 'wx']],
  day: [['best'], ['home', 'wx']],
  pm: [['home', 'best'], ['wx']],
  eve: [['wx'], ['best', 'home']]
};
let tdFirst = true;
function renderToday() {
  const F = { wx: tdWx, best: tdBest, home: tdDead };
  const slot = tdSlot(),
    [op, fo] = TD_ORDER[slot];
  // les parties que l'utilisateur a dépliées restent dépliées quand l'écran se redessine
  const openIds = [...document.querySelectorAll('#tdTop details[open][id], #tdOut details[open][id]')].map(d => d.id);
  $('#tdTop').innerHTML = tdHead() + tdWxLine() + tdReady() + tdRdv() + tdInstall() + tdBackup() + tdResume();
  $('#tdOut').innerHTML =
    // toutes repliables comme « Aller à… » et « Ma journée » ; l'ordre suit le moment de la journée
    [...op, ...fo].map(k => F[k](true)).join('');
  openIds.forEach(id => {
    const d = document.getElementById(id);
    if (d) d.open = true;
  });
  tdMine();
  if (tdFirst) {
    tdFirst = false;
    // À l'ouverture, la carte utile à ce moment est dépliée (les autres restent à un toucher) :
    // hors séjour, rien (« Prêt à partir ? » et le planning suffisent) ; l'après-midi, le retour à la maison ;
    // le soir, la météo de demain ; sinon la journée prévue, ou à défaut « Aller à… ».
    const t = todayStr(),
      out = t < STAY.from || t > STAY.to,
      first = out ? null : slot === 'pm' ? 'tdHome' : slot === 'eve' ? 'tdWx' : DAY.list.length ? 'tdDay' : 'tdGo';
    $('#tdGo').open = first === 'tdGo';
    if (first && first !== 'tdGo' && $('#' + first)) $('#' + first).open = true;
    if (first === 'tdDay') {
      renderDay();
      renderIt();
    }
  }
  tdDeadCalc();
  rdvCalc();
  tdLastCalc();
  tdReadyCalc();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tact]');
  if (!b) return;
  e.preventDefault();
  const a = b.dataset.tact;
  if (a === 'rdv') {
    rdvOpen(b.dataset.id);
    return;
  }
  if (a.startsWith('rdv')) {
    rdvAct(a);
    return;
  }
  if (a === 'neargo') {
    nearGo(b.dataset.id);
    return;
  }
  if (a === 'lastshow') {
    lastShow();
    return;
  }
  if (a === 'planday') {
    planDay(b.dataset.id);
    return;
  }
  if (a === 'plansee') {
    go('vMe');
    setTimeout(() => {
      const g = $('#sPlan');
      if (g) showIn(g);
    }, 60);
    return;
  }
  if (a === 'bk') {
    bkExport(b);
    return;
  }
  if (a === 'readyoff') {
    go('vMap');
    $('#lay').classList.add('on');
    renderOff().then(() => showIn($('#layOff')));
    return;
  }
  if (a === 'readygps') {
    readyGps(b);
    return;
  }
  if (a === 'readyset') {
    go('vMe');
    setTimeout(() => showIn($('#sReg')), 60);
    return;
  }
  if (a === 'instok') {
    save('tvi3.instOk', true);
    renderToday();
    return;
  }
  if (a === 'wx') fetchWx(true);
  else if (a === 'ctnow') {
    CT_M = null;
    renderToday();
  } else if (a === 'sos') go('vSos');
  else if (a === 'sun') {
    go('vMap');
    sunOn(ctMin());
  } else if (a === 'wxgo') {
    const w = $('#tdWx');
    if (w) {
      if (w.tagName === 'DETAILS') w.open = true;
      showIn(w);
    }
  } else if (a === 'homego') {
    fillPlaces();
    $('#rFrom').value = ME ? 'gps:' : tdFromV || $('#rFrom').value;
    $('#rTo').value = 'home:';
    // sans GPS ni point choisi, le départ serait déjà la maison : on demande d'où l'on part
    if ($('#rFrom').value === 'home:') {
      itMode('A');
      $('#rOut').innerHTML =
        '<div class="warn">D\'où partez-vous ? Choisissez le départ ci-dessus (ou ⌖ pour toucher la carte), puis « Calculer ».</div>';
      $('#rFrom').focus();
      return;
    }
    $('#rDep').value = fmt(depDefault());
    itMode('A');
    routeNow();
  } else if (a === 'day') {
    go('vToday');
    itMode('J');
    if (DAY.list.length) optimizeDay();
  } else if (a === 'sugg') {
    go('vToday');
    itMode('J');
    $('#dSugg').click();
    optimizeDay();
  } else if (a === 'gps') {
    if (watchId === null) gpsStart();
    b.disabled = true;
    b.textContent = 'Recherche de votre position…';
    let n = 0;
    const iv = setInterval(() => {
      if (ME || ++n > 30) {
        clearInterval(iv);
        if (ME) {
          tdDeadCalc();
          rdvCalc();
          tdLastCalc();
        } else {
          b.disabled = false;
          b.textContent = 'Position introuvable, réessayer';
        }
      }
    }, 1000);
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const d = document.querySelector('.dlg.on');
  if (d) {
    d.classList.remove('on');
    return;
  }
  if ($('#lay').classList.contains('on')) {
    $('#lay').classList.remove('on');
    return;
  }
  if ($('#sheet').classList.contains('on')) closeSheet();
});
function initToday() {
  if (initSim()) return;
  applyGlove();
  $('#nearTabs').onclick = e => {
    const b = e.target.closest('button[data-c]');
    if (!b) return;
    nearCat = nearCat === b.dataset.c ? null : b.dataset.c;
    renderNear();
  };
  graphOr().then(G => {
    if (G && $('#vToday').classList.contains('on')) renderToday();
  });
  WIDE.addEventListener('change', () => go(WIDE.matches ? 'vMap' : PANEL));
  const t = todayStr(),
    first = load('tvi3.todaySeen', '') !== t;
  save('tvi3.todaySeen', t);
  netBadge();
  if (rdvIn) rdvAsk();
  else if (RDV_IN && rdvLive()) toast(`Rendez-vous reçu : ${RDV.n}, ${dayLbl(RDV.d)} à ${RDV.t}`);
  if (WIDE.matches) go('vMap');
  else if (first || RDV_IN) go('vToday');
  backGuard();
  // demande à iOS de ne jamais effacer les données de l'appli (pistes, points, traces)
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) {}
}

/* ================= Rendez-vous à deux ================= */
const rdvOK = r =>
  !!r &&
  typeof r.id === 'string' &&
  isFinite(r.x) &&
  isFinite(r.y) &&
  isHM(r.t) &&
  isDay(r.d) &&
  typeof r.n === 'string';
let RDV = load('tvi3.rdv', null),
  rdvPend = null;
if (!rdvOK(RDV)) RDV = null;
const tomorrowStr = () => addDays(todayStr(), 1);
const rdvLive = () => RDV && (RDV.d > todayStr() || (RDV.d === todayStr() && toMin(RDV.t) + 60 > nowMin()));
const dayLbl = d =>
  d === todayStr()
    ? "aujourd'hui"
    : d === tomorrowStr()
      ? 'demain'
      : new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
function rdvOpen(id) {
  const it = id === 'me' ? ME && { n: 'Ma position', x: ME.x, y: ME.y } : findItem(id);
  if (!it) return;
  const [x, y] = id === 'me' ? [it.x, it.y] : centerOf(it);
  rdvPend = { id: id === 'me' ? 'sh' + Math.round(x) + '_' + Math.round(y) : id, x, y };
  $('#rdvOn').checked = false;
  rdvWhenUI();
  const m = nowMin();
  const t = m < 600 ? 750 : Math.min(Math.ceil((m + 40) / 15) * 15, 1020);
  $('#rdvName').value = cut(it.n || 'Point de rendez-vous', 40);
  $('#rdvT').value = fmt(t);
  $('#rdvD').value = todayStr();
  $('#dlgRdv').classList.add('on');
}
function rdvWhenUI() {
  const on = $('#rdvOn').checked;
  $('#rdvWhen').hidden = !on;
  $('#rdvGo').textContent = on ? 'Enregistrer et envoyer' : 'Envoyer le lieu';
}
$('#rdvOn').onchange = () => {
  rdvWhenUI();
  if ($('#rdvOn').checked) $('#rdvT').focus();
};
function rdvLink(r) {
  const [lo, la] = unPRJ(r.x, r.y);
  return `${location.origin}${location.pathname}?pt=${la.toFixed(5)},${lo.toFixed(5)}&n=${encodeURIComponent(r.n)}&rdv=${r.t}&d=${r.d}`;
}
async function rdvShare(r) {
  const text = `Rendez-vous ${dayLbl(r.d)} à ${r.t.replace(':', 'h')} : ${r.n}`,
    url = rdvLink(r);
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Rendez-vous ski', text, url });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text + '\n' + url);
    toast('Lien du rendez-vous copié');
  } catch (e) {
    toast(text);
  }
}
$('#fRdv').addEventListener('submit', e => {
  e.preventDefault();
  if (!rdvPend) return;
  if (!$('#rdvOn').checked) {
    const n = $('#rdvName').value.trim() || 'Point';
    $('#dlgRdv').classList.remove('on');
    shareXY(n, rdvPend.x, rdvPend.y);
    return;
  }
  const t = $('#rdvT').value,
    d = isDay($('#rdvD').value) ? $('#rdvD').value : todayStr();
  if (!isHM(t)) {
    toast('Choisissez une heure');
    return;
  }
  RDV = { id: rdvPend.id, n: $('#rdvName').value.trim() || 'Rendez-vous', x: rdvPend.x, y: rdvPend.y, t, d };
  save('tvi3.rdv', RDV);
  $('#dlgRdv').classList.remove('on');
  closeSheet();
  toast(`Rendez-vous ${dayLbl(d)} à ${t}`);
  rdvShare(RDV);
  if ($('#vToday').classList.contains('on')) renderToday();
});
$('#rdvCancel').onclick = () => $('#dlgRdv').classList.remove('on');
function rdvRead() {
  try {
    const q = new URLSearchParams(location.search);
    const pt = q.get('pt'),
      t = q.get('rdv'),
      d = q.get('d');
    if (!pt || !isHM(t) || !isDay(d)) return;
    const [la, lo] = pt.split(',').map(Number);
    if (!isFinite(la) || !isFinite(lo)) return;
    const [x, y] = PRJ(lo, la);
    if (x < -3000 || x > 5000 || y < -3000 || y > 5000) return;
    const r = {
      id: 'sh' + Math.round(la * 1e5) + '_' + Math.round(lo * 1e5),
      n: cut(q.get('n') || 'Rendez-vous', 40),
      x,
      y,
      t,
      d
    };
    RDV_IN = true;
    // un rendez-vous à venir, différent, existe déjà : on demande avant de l'écraser (voir rdvAsk)
    if (rdvLive() && !(RDV.id === r.id && RDV.t === r.t && RDV.d === r.d)) {
      rdvIn = r;
      return;
    }
    RDV = r;
    save('tvi3.rdv', RDV);
  } catch (e) {}
}
let RDV_IN = false,
  rdvIn = null; // rendez-vous reçu par lien, en attente de confirmation
function rdvAsk() {
  if (!rdvIn) return;
  $('#rdvInTxt').textContent =
    `Vous avez déjà rendez-vous ${dayLbl(RDV.d)} à ${RDV.t} : ${RDV.n}. Le lien reçu propose ${dayLbl(rdvIn.d)} à ${rdvIn.t} : ${rdvIn.n}.`;
  $('#dlgRdvIn').classList.add('on');
}
$('#rdvInYes').onclick = () => {
  if (rdvIn) {
    RDV = rdvIn;
    save('tvi3.rdv', RDV);
    toast(`Rendez-vous remplacé : ${RDV.n}, ${dayLbl(RDV.d)} à ${RDV.t}`);
  }
  rdvIn = null;
  $('#dlgRdvIn').classList.remove('on');
  if ($('#vToday').classList.contains('on')) renderToday();
};
$('#rdvInNo').onclick = () => {
  rdvIn = null;
  $('#dlgRdvIn').classList.remove('on');
  toast('Rendez-vous actuel gardé');
};
async function rdvCalc() {
  const o = $('#tdRdv');
  if (!o || !rdvLive() || RDV.d !== todayStr()) return;
  const T = toMin(RDV.t);
  if (!ME) {
    o.innerHTML = GEO ? '<button class="btn ghost" data-tact="gps">Quand partir ? (ma position)</button>' : '';
    return;
  }
  const G = await graphOr();
  if (!G || !ME || !RDV) return;
  const src = placeNodes(G, 'gps:'),
    dst = placeNodes(G, 'xy:' + RDV.x + ',' + RDV.y);
  if (!src.length || !dst.length) return;
  if (src.some(s => dst.includes(s)) || Math.hypot(ME.x - RDV.x, ME.y - RDV.y) < 15) {
    o.innerHTML = '<p><b>Vous y êtes.</b></p>';
    return;
  }
  const ok = m => {
    const R = dijkstra(G, src, dst, m, ST.lvl);
    return R && m + R.t / 60 <= T;
  };
  const now = nowMin();
  if (!ok(now)) {
    const R = dijkstra(G, src, dst, now, ST.lvl);
    o.innerHTML = `<div class="warn">${R ? `En partant maintenant, arrivée vers ${fmt(now + R.t / 60)} : prévenez l'autre.` : 'Pas de trajet à votre niveau depuis votre position.'}</div>`;
    return;
  }
  let lo = now,
    hi = T;
  while (hi - lo > 2) {
    const m = (lo + hi) >> 1;
    ok(m) ? (lo = m) : (hi = m);
  }
  const R = dijkstra(G, src, dst, lo, ST.lvl),
    left = lo - 5 - now;
  o.innerHTML = `<div class="res" style="background:${left < 10 ? 'var(--r)' : 'var(--head)'}"><div class="big">${left <= 0 ? 'Partez maintenant' : 'Partir avant ' + fmt(lo - 5)}</div><div class="small" style="color:#fff;opacity:.9;margin-top:6px">Trajet ${dur(R.t)} depuis votre position, marge de 5 min comprise${left > 0 ? ' · il reste ' + dur(left * 60) : ''}.</div></div>`;
}
function tdRdv() {
  if (!rdvLive()) return '';
  const today = RDV.d === todayStr(),
    left = toMin(RDV.t) - nowMin();
  return `<div class="card rdvc"><h3>Rendez-vous ${dayLbl(RDV.d)} à ${esc(RDV.t)}</h3><p style="color:var(--ink);font-weight:600;margin-bottom:4px">${esc(RDV.n)}</p>${today && left > 0 ? `<p class="small" style="margin-top:0">dans ${dur(left * 60)}</p>` : ''}<div id="tdRdv"></div><div class="row" style="margin-top:8px"><button class="btn acc" data-tact="rdvgo">Itinéraire</button><button class="btn ghost" data-tact="rdvmap">Sur la carte</button><button class="btn ghost" data-tact="rdvsh">Renvoyer</button>${findMy()}</div><button class="rdvx" data-tact="rdvdel" aria-label="Supprimer le rendez-vous">✕</button></div>`;
}
function rdvAct(a) {
  if (!RDV) return;
  if (a === 'rdvsh') rdvShare(RDV);
  else if (a === 'rdvdel') {
    RDV = null;
    save('tvi3.rdv', null);
    renderToday();
  } else if (a === 'rdvmap') {
    go('vMap');
    focusOn(RDV.x, RDV.y, 5);
    if (findItem(RDV.id)) openSheet(RDV.id);
  } else if (a === 'rdvgo') {
    const it = findItem(RDV.id);
    if (it) setPlaceFromItem('to', RDV.id);
    else {
      extraOpt.to = ['xy:' + RDV.x + ',' + RDV.y, RDV.n];
      fillPlaces();
      $('#rTo').value = 'xy:' + RDV.x + ',' + RDV.y;
    }
    if (ME) $('#rFrom').value = 'gps:';
    $('#rDep').value = fmt(depDefault());
    go('vToday');
    itMode('A');
    routeNow();
  }
}

/* ================= Demain ================= */
// Demain (Bellevarde) : ciel, températures, neige, rafales et conseils ; affiché dans la carte Météo
function wxTomorrowHTML() {
  if (!WX) return '';
  const d = tomorrowStr(),
    v = (k, h) => wxVal(1, k, h * 60, d);
  if (v('temperature_2m', 9) === null) return '';
  let sn = 0,
    night = 0;
  for (let h = 0; h < 24; h++) {
    const s = v('snowfall', h) || 0;
    sn += s;
    if (h < 8) night += s;
  }
  for (let h = 18; h < 24; h++) night += wxVal(1, 'snowfall', h * 60) || 0;
  const cl = [9, 10, 11, 12, 13, 14, 15, 16].map(h => v('cloud_cover', h)).filter(x => x !== null),
    cm = cl.reduce((a, b) => a + b, 0) / (cl.length || 1);
  const gm = Math.max(0, ...[9, 11, 13, 15].map(h => wxVal(2, 'wind_gusts_10m', h * 60, d) || 0)),
    c13 = v('weather_code', 13);
  const sky = cm < 25 ? 'Grand beau' : cm < 55 ? 'Soleil et nuages' : cm < 85 ? 'Plutôt nuageux' : 'Couvert';
  const tips = [];
  if (night >= 10)
    tips.push(
      `${Math.round(night)} cm de fraîche cette nuit : premières bennes pour la poudreuse, et les pistes damées seront parfaites.`
    );
  else if (cm < 25 && sn < 2)
    tips.push('Grand beau : commencez par les versants est, la neige de printemps décaille vers 10 h.');
  if (gm >= 70) tips.push('Vent fort en altitude : le glacier risque de fermer, prévoyez une journée plus basse.');
  if (cm >= 85) tips.push('Jour blanc probable : restez près des arbres (La Daille, Le Fornet, Les Brévières).');
  return `<div class="wx" style="margin-top:4px"><div><small>Ciel</small><b style="font-size:20px">${sky}</b><small>${c13 === null ? '' : WMO(c13)}</small></div><div><small>Bellevarde</small><b>${Math.round(v('temperature_2m', 9))}° / ${Math.round(v('temperature_2m', 13))}°</b><small>9 h / 13 h</small></div><div><small>Neige 24 h</small><b>${Math.round(sn)} cm</b><small>rafales ${Math.round(gm)} km/h</small></div></div>${tips.map(t => `<p class="small" style="color:var(--ink);margin:6px 0 0">${esc(t)}</p>`).join('')}`;
}

/* ================= Prêt à partir ? (la semaine avant le séjour) =================
 * Ce qui doit être fait à la maison, en wifi : sur les pistes le réseau manque souvent. */
const READY_DAYS = 7;
const isInstalled = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const readyOn = () => {
  const b = dDiff(todayStr(), STAY.from);
  return HOSTED && b >= 1 && b <= READY_DAYS;
};
const readyRow = (id, ok, t, sub, btn) =>
  `<li class="rdy ${ok === null ? 'wait' : ok ? 'ok' : 'ko'}" id="${id}"><span class="rdyi" aria-hidden="true">${ok === null ? '…' : ok ? '✓' : '!'}</span><div><b>${t}</b><span class="vh">${ok === null ? ' : vérification' : ok ? ' : fait' : ' : à faire'}</span><small>${sub}</small>${!ok && btn ? btn : ''}</div></li>`;
function tdReady() {
  if (!readyOn()) return '';
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inst = isInstalled() || load('tvi3.instOk', false),
    has = done.size || fav.size || mine.length || trkDays().length || DAY.list.length || load('tvi3.plan', null),
    t = +load('tvi3.bkT', 0),
    bkOk = !has || (t && Date.now() - t < READY_DAYS * 864e5),
    wxOk = !!WX && Date.now() - WX.t < 12 * 3600e3,
    home = (VILLAGES.find(v => v[0] === ST.home) || [null, ST.home])[1];
  const rows = [
    readyRow(
      'rdyInst',
      inst,
      "Appli sur l'écran d'accueil",
      inst
        ? "Ouvrez-la toujours depuis l'icône."
        : ios
          ? "Dans Safari : <b>Partager</b> puis <b>Sur l'écran d'accueil</b>. Ensuite, ouvrez-la depuis l'icône (elle a ses propres données)."
          : "Menu du navigateur : <b>Installer l'application</b>.",
      '<button class="btn ghost" data-tact="instok">C\'est fait</button>'
    ),
    readyRow(
      'rdyOff',
      null,
      'Carte détaillée hors ligne',
      'Vérification…',
      '<button class="btn acc" data-tact="readyoff">Télécharger la carte</button>'
    ),
    readyRow(
      'rdyGps',
      null,
      'Position GPS autorisée',
      'Vérification…',
      '<button class="btn ghost" data-tact="readygps">Tester le GPS</button>'
    ),
    readyRow(
      'rdyWx',
      wxOk,
      'Météo récente',
      wxOk
        ? freshLine(WX.t, 720, 'Prévision').replace(/<[^>]+>/g, '')
        : 'À actualiser cette semaine, une fois en wifi.',
      '<button class="btn ghost" data-tact="wx">Actualiser la météo</button>'
    ),
    readyRow(
      'rdyBk',
      bkOk,
      'Sauvegarde',
      !has
        ? "Rien à sauvegarder pour l'instant."
        : bkOk
          ? 'Faite cette semaine.'
          : t
            ? `Dernière il y a ${Math.floor((Date.now() - t) / 864e5)} jours.`
            : "Aucune pour l'instant : vos favoris et votre planning ne sont que sur ce téléphone.",
      '<button class="btn ghost" data-tact="bk">Exporter mes données</button>'
    ),
    `<li class="rdy info"><span class="rdyi" aria-hidden="true">i</span><div><b>À vérifier</b><small>Séjour ${esc($('#stayLbl').textContent.replace(/^Du/, 'du').replace(/\.$/, ''))} · maison : ${esc(home)} · pistes jusqu'aux ${['', 'bleues', 'rouges', 'noires'][ST.lvl]}</small><button class="btn ghost" data-tact="readyset">Modifier</button></div></li>`
  ];
  return `<div class="card" id="tdReady"><h3>Prêt à partir ?</h3><p class="small" style="margin-top:0">À faire cette semaine, à la maison et en wifi : sur les pistes, le réseau manque souvent. <span id="rdyN"></span></p><ul class="rdyl">${rows.join('')}</ul></div>`;
}
// la carte hors ligne et le GPS se vérifient en différé (lecture du cache, question au navigateur)
async function tdReadyCalc() {
  if (!$('#tdReady')) return;
  const set = (id, ok, sub, btn) => {
    const li = document.getElementById(id);
    if (!li) return;
    const tit = li.querySelector('b').textContent;
    li.outerHTML = readyRow(id, ok, tit, sub, btn);
  };
  try {
    if (!('caches' in window)) throw 0;
    const o = await offState();
    set(
      'rdyOff',
      o.ok,
      o.ok
        ? 'Prête : le plan marche sans réseau.'
        : o.have
          ? `Commencée (${o.pc} %) : à terminer en wifi.`
          : `${o.mo} Mo, à faire en wifi.`,
      `<button class="btn acc" data-tact="readyoff">${o.have ? 'Reprendre' : 'Télécharger'} la carte</button>`
    );
  } catch (e) {
    set('rdyOff', false, 'Impossible à vérifier sur ce navigateur.', '');
  }
  let st = '';
  try {
    st = (await navigator.permissions.query({ name: 'geolocation' })).state;
  } catch (e) {}
  if (load('tvi3.gpsOk', 0) && st !== 'denied') st = 'granted';
  set(
    'rdyGps',
    st === 'granted',
    st === 'granted'
      ? 'Autorisée.'
      : st === 'denied'
        ? 'Refusée : ' + GEO_HELP + '.'
        : 'Touchez « Tester le GPS » et acceptez : sur les pistes, il faut répondre vite.',
    '<button class="btn ghost" data-tact="readygps">Tester le GPS</button>'
  );
  const L = [...document.querySelectorAll('#tdReady .rdy:not(.info)')],
    n = L.filter(li => li.classList.contains('ok')).length;
  $('#rdyN').textContent = n === L.length ? 'Tout est prêt.' : `${n} sur ${L.length} prêts.`;
}
function readyGps(b) {
  b.disabled = true;
  b.textContent = 'Recherche…';
  navigator.geolocation.getCurrentPosition(
    () => {
      save('tvi3.gpsOk', Date.now());
      tdReadyCalc();
    },
    e => {
      if (e.code !== 1) save('tvi3.gpsOk', Date.now()); // autorisée, mais pas de position (intérieur) : c'est bon
      tdReadyCalc();
    },
    { timeout: 20000, maximumAge: 600000 }
  );
}

/* ================= Installation ================= */
function tdInstall() {
  if (readyOn()) return ''; // déjà dans « Prêt à partir ? »
  if (!HOSTED || navigator.standalone || matchMedia('(display-mode: standalone)').matches || load('tvi3.instOk', false))
    return '';
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return tdCard(
    'Installer la carte',
    `<p>${ios ? "Dans Safari, touchez <b>Partager</b> puis <b>Sur l'écran d'accueil</b>." : "Dans le menu du navigateur, choisissez <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>."} La carte marche alors sans réseau sur les pistes. Ouvrez-la toujours depuis l'icône : le navigateur et l'icône gardent des données séparées.</p><button class="btn ghost" data-tact="instok">C'est fait</button>`
  );
}

/* ================= Hors ligne ================= */
function netBadge() {
  $('#offB').hidden = navigator.onLine;
}
window.addEventListener('online', netBadge);
window.addEventListener('offline', netBadge);

/* ================= Résumé du séjour (image à partager) ================= */
const HEX = { v: '#169b48', b: '#1f6fd1', r: '#d62828', n: '#111111', f: '#555555' };
const DAYCOL = ['#ff8a00', '#8a3ffc', '#00a3a3', '#e6197a', '#2e7d32', '#1f6fd1', '#c0392b', '#795548'];
async function makeResume() {
  const days = await dayStats(),
    ks = Object.keys(days).sort();
  if (!ks.length) {
    toast("Rien à résumer pour l'instant");
    return null;
  }
  try {
    await document.fonts.ready;
  } catch (e) {}
  const W = 1080,
    H = 1350,
    cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  const F = (w, s, f) => `${w} ${s}px ${f === 'c' ? '"Barlow Condensed"' : 'Barlow'},sans-serif`;
  // fond et en-tête
  c.fillStyle = '#f3f6f8';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#0e4a5c';
  c.fillRect(0, 0, W, 190);
  const dl = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  c.fillStyle = '#fff';
  c.font = F(700, 64, 'c');
  c.fillText("Tignes – Val d'Isère", 56, 92);
  c.font = F(500, 32);
  c.globalAlpha = 0.85;
  c.fillText(ks.length > 1 ? `Du ${dl(ks[0])} au ${dl(ks[ks.length - 1])}` : dl(ks[0]), 56, 146);
  c.globalAlpha = 1;
  // chiffres
  let dz = 0,
    dist = 0,
    vmax = 0;
  const uniq = new Set(),
    per = [];
  ks.forEach(d => {
    const D = days[d];
    const d1 = Math.max(
      D.p.reduce((a, p) => a + p.dz, 0),
      D.trk ? D.trk.desc : 0
    );
    dz += d1;
    dist += D.trk ? D.trk.dist : D.p.reduce((a, p) => a + p.L, 0);
    if (D.trk) vmax = Math.max(vmax, D.trk.vmax);
    D.u.forEach(p => uniq.add((p.n || p.id) + '|' + p.c));
    per.push([d, d1]);
  });
  const tiles = [
    [String(ks.length), ks.length > 1 ? 'jours de ski' : 'jour de ski'],
    [(dz / 1000).toFixed(1).replace('.', ',') + ' km', 'de dénivelé'],
    [String(uniq.size), 'pistes différentes'],
    [vmax ? Math.round(vmax) + ' km/h' : '—', 'record de vitesse']
  ];
  const tw = (W - 56 * 2 - 3 * 20) / 4;
  tiles.forEach(([v, l], i) => {
    const x = 56 + i * (tw + 20),
      y = 220;
    c.fillStyle = ['#0e4a5c', '#111', '#169b48', '#d62828'][i];
    rr(c, x, y, tw, 150, 22);
    c.fill();
    c.fillStyle = '#fff';
    c.font = F(700, v.length > 7 ? 52 : 62, 'c');
    c.fillText(v, x + 20, y + 78);
    c.font = F(500, 24);
    c.globalAlpha = 0.9;
    c.fillText(l, x + 20, y + 122);
    c.globalAlpha = 1;
  });
  // carte : pistes en fond, pistes faites en couleur, traces GPS par jour
  const mx = 56,
    my = 400,
    mw = W - 112,
    mh = 560;
  c.fillStyle = '#fff';
  rr(c, mx, my, mw, mh, 24);
  c.fill();
  const allDone = new Set();
  ks.forEach(d => days[d].p.forEach(p => allDone.add(p.id)));
  const trks = ks.map(d => trkLoad(d));
  let bx0 = 1e9,
    by0 = 1e9,
    bx1 = -1e9,
    by1 = -1e9;
  const grow = (x, y) => {
    bx0 = Math.min(bx0, x);
    by0 = Math.min(by0, y);
    bx1 = Math.max(bx1, x);
    by1 = Math.max(by1, y);
  };
  trks.forEach(a => a.forEach(p => grow(p[1], p[2])));
  PI.forEach(p => {
    if (allDone.has(p.id))
      p.s.forEach(s => {
        for (let i = 0; i < s.length; i += 2) grow(s[i], s[i + 1]);
      });
  });
  if (bx0 > bx1) {
    bx0 = X0;
    by0 = Y0;
    bx1 = X0 + VW;
    by1 = Y0 + VH;
  }
  const pad = 60;
  bx0 -= pad;
  by0 -= pad;
  bx1 += pad;
  by1 += pad;
  const sc = Math.min((mw - 40) / (bx1 - bx0), (mh - 40) / (by1 - by0)),
    ox = mx + (mw - (bx1 - bx0) * sc) / 2,
    oy = my + (mh - (by1 - by0) * sc) / 2;
  const P = (x, y) => [ox + (x - bx0) * sc, oy + (y - by0) * sc];
  c.save();
  rr(c, mx, my, mw, mh, 24);
  c.clip();
  c.lineCap = c.lineJoin = 'round';
  const line = s => {
    c.beginPath();
    for (let i = 0; i < s.length; i += 2) {
      const [x, y] = P(s[i], s[i + 1]);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke();
  };
  c.strokeStyle = '#d9e1e6';
  c.lineWidth = 2;
  PI.forEach(p => p.s.forEach(line));
  LI.forEach(l => {
    if (l.t !== 'Tapis' && !l.hide) {
      c.setLineDash([6, 5]);
      c.strokeStyle = '#b8c3ca';
      line(l.s);
      c.setLineDash([]);
      c.strokeStyle = '#d9e1e6';
    }
  });
  c.lineWidth = 5;
  PI.forEach(p => {
    if (!allDone.has(p.id)) return;
    c.strokeStyle = HEX[p.c] || '#111';
    p.s.forEach(line);
  });
  c.lineWidth = 3;
  c.globalAlpha = 0.85;
  trks.forEach((a, i) => {
    if (a.length < 2) return;
    c.strokeStyle = DAYCOL[i % DAYCOL.length];
    c.beginPath();
    a.forEach((p, j) => {
      const [x, y] = P(p[1], p[2]);
      const q = a[j - 1];
      j && p[0] - q[0] < 180 && Math.hypot(p[1] - q[1], p[2] - q[2]) < 50 ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.stroke();
  });
  c.globalAlpha = 1;
  VIL.forEach(([n, x, y]) => {
    const [px, py] = P(x, y);
    if (px < mx || px > mx + mw || py < my || py > my + mh) return;
    c.font = F(700, 24, 'c');
    c.lineWidth = 6;
    c.strokeStyle = '#fff';
    c.strokeText(n, px + 8, py + 6);
    c.fillStyle = '#10212c';
    c.fillText(n, px + 8, py + 6);
    c.beginPath();
    c.arc(px, py, 5, 0, 7);
    c.fill();
  });
  c.restore();
  // dénivelé par jour
  const by = 1000,
    bh = 170,
    max = Math.max(1, ...per.map(p => p[1]));
  c.fillStyle = '#10212c';
  c.font = F(700, 30, 'c');
  c.fillText('Dénivelé par jour', 56, by);
  const n = per.length,
    gap = 14,
    bw = Math.min(110, (W - 112 - gap * (n - 1)) / n);
  per.forEach(([d, v], i) => {
    const h = Math.max(4, (v / max) * bh),
      x = 56 + i * (bw + gap),
      y = by + 20 + bh - h;
    c.fillStyle = DAYCOL[i % DAYCOL.length];
    rr(c, x, y, bw, h, 8);
    c.fill();
    c.fillStyle = '#10212c';
    c.font = F(600, 22);
    c.textAlign = 'center';
    c.fillText((v / 1000).toFixed(1).replace('.', ','), x + bw / 2, y - 8);
    c.fillStyle = '#5b6b76';
    c.fillText(
      new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
      x + bw / 2,
      by + 20 + bh + 30
    );
    c.textAlign = 'left';
  });
  // défis et pied
  const ok = BADGES_OK.slice(0, 6);
  c.fillStyle = '#10212c';
  c.font = F(700, 30, 'c');
  c.fillText(ok.length ? `Défis réussis (${BADGES_OK.length})` : 'Défis', 56, 1280);
  c.font = F(500, 24);
  c.fillStyle = '#5b6b76';
  c.fillText(ok.length ? ok.join(' · ').slice(0, 80) : 'À vous de jouer la prochaine fois !', 56, 1318);
  c.textAlign = 'right';
  c.font = F(500, 20);
  c.fillText(`${km(dist)} parcourus · carte ski`, W - 56, 1318);
  c.textAlign = 'left';
  return cv;
}
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
async function shareResume(btn) {
  const t0 = btn && btn.textContent;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Préparation de l'image…";
  }
  try {
    await renderCarnet();
    const cv = await makeResume();
    if (!cv) return;
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    // toBlob renvoie null si le téléphone manque de mémoire : on le dit au lieu de partager un fichier vide
    if (!blob) throw new Error('image du séjour : toBlob a renvoyé null');
    const f = new File([blob], 'resume-ski-tignes-val-disere.png', { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        await navigator.share({ files: [f], title: 'Mon séjour au ski' });
        return;
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
    const u = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = u;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 30000);
    toast('Image enregistrée');
  } catch (e) {
    logErr(e && e.message, 'image du séjour');
    toast("L'image n'a pas pu être créée");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = t0;
    }
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tact=resume]');
  if (b) {
    e.preventDefault();
    shareResume(b);
  }
});

/* ================= Données périmées : on garde, on date, on prévient ================= */
// Toute donnée téléchargée (météo aujourd'hui, état des pistes peut-être un jour) reste affichée
// même sans réseau ; on indique simplement de quand elle date et, au-delà d'un seuil, qu'elle est peut-être dépassée.
function ageTxt(t) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1
    ? "à l'instant"
    : m < 60
      ? `il y a ${m} min`
      : m < 1440
        ? `il y a ${Math.round(m / 60)} h`
        : `il y a ${Math.round(m / 1440)} j`;
}
// « de 16 h 35 » le jour même, « du vendredi 11 à 17 h 05 » sinon
function whenTxt(t) {
  const s = secOf(t),
    hm = String(Math.floor(s / 3600)).padStart(2, '0') + ' h ' + String(Math.floor(s / 60) % 60).padStart(2, '0');
  return dayOf(t) === todayStr()
    ? 'de ' + hm
    : 'du ' + new Date(t).toLocaleDateString('fr-FR', { timeZone: TZ, weekday: 'long', day: 'numeric' }) + ' à ' + hm;
}
function freshLine(t, okMin, src) {
  const old = (Date.now() - t) / 60000 > okMin;
  return `<p class="small fresh${old ? ' old' : ''}">${old ? '⚠ ' : ''}${esc(src)} ${esc(whenTxt(t))} (${ageTxt(t)})${old ? (navigator.onLine ? ' : peut-être dépassée, touchez Actualiser' : ' : peut-être dépassée, pas de réseau pour la mettre à jour') : ''}</p>`;
}
// La météo couvre-t-elle encore aujourd'hui ? (prévision sur 3 jours)
const wxCovers = () => !!WX && wxVal(1, 'temperature_2m', Math.min(Math.max(nowMin(), 0), 1439)) !== null;
function wxTooOld() {
  return `<div class="warn">La dernière météo date ${esc(whenTxt(WX.t))} et ne couvre plus aujourd'hui. ${navigator.onLine ? 'Touchez Actualiser.' : 'Elle se mettra à jour dès que vous aurez du réseau.'}</div>`;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && HOSTED && navigator.onLine && (!WX || Date.now() - WX.t > 3600e3))
    fetchWx();
});

/* ================= Mode essai : faire comme si on était pendant le séjour =================
 * L'horloge décalée est dans js/01-outils.js (SIM, nowT). Au lancement, on garde une copie des données
 * (sauf traces GPS, météo et journal des erreurs) ; à l'arrêt, on la remet : rien de l'essai ne reste. */
const SIM_KEY = 'tvi3.sim',
  SIM_BK = 'tvi3.simBk',
  SIM_OUT = k2 => k2.startsWith('tvi3.trk.') || ['tvi3.wx', 'tvi3.err', 'tvi3.rec', SIM_KEY, SIM_BK].includes(k2);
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
function simStart(d, m) {
  if (!isDay(d) || !Number.isFinite(m)) return;
  if (REC) {
    toast("Arrêtez d'abord l'enregistrement GPS");
    return;
  }
  // la copie n'est faite qu'au premier lancement : changer de jour pendant l'essai garde l'état d'avant l'essai
  if (!SIM) {
    const bk = {};
    simKeys().forEach(k2 => (bk[k2] = localStorage.getItem(k2)));
    if (!save(SIM_BK, bk)) {
      toast("Mémoire pleine : impossible de lancer l'essai");
      return;
    }
  }
  if (!save(SIM_KEY, { off: parisTime(d, m * 60) - Date.now() })) return;
  save('tvi3.todaySeen', '');
  location.reload();
}
function simStop(quiet) {
  const bk = obj(load(SIM_BK, null));
  if (localStorage.getItem(SIM_BK) !== null) {
    simKeys().forEach(k2 => {
      if (!(k2 in bk)) localStorage.removeItem(k2);
    });
    for (const [k2, v] of Object.entries(bk)) if (typeof v === 'string') localStorage.setItem(k2, v);
  }
  localStorage.removeItem(SIM_BK);
  localStorage.removeItem(SIM_KEY);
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
  $('#simQuick').innerHTML = Q.map(
    ([d, m, t]) => `<button class="btn ghost" data-simd="${d}" data-simm="${m}">${t}</button>`
  ).join('');
  if (!$('#simD').value) {
    $('#simD').value = SIM ? todayStr() : d2;
    $('#simH').value = SIM ? fmt(nowMin()) : '12:30';
  }
}
function initSim() {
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
function bkKeys() {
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
async function bkExport(btn) {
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
function tdBackup() {
  const has = done.size || mine.length || trkDays().length;
  if (!has) return '';
  const t = +load('tvi3.bkT', 0),
    h = t ? (Date.now() - t) / 3600e3 : Infinity;
  // le soir après 20 h sans sauvegarde, ou à tout moment au-delà de 3 jours
  if (!((tdSlot() === 'eve' && h > 20) || h > 72)) return '';
  return tdCard(
    'Sauvegarder ma journée',
    `<p>${t ? `Dernière sauvegarde ${h < 48 ? 'hier' : `il y a ${Math.floor(h / 24)} jours`}.` : "Aucune sauvegarde pour l'instant."} Pistes faites, points et traces GPS ne sont que sur ce téléphone : exportez-les vers Fichiers, iCloud Drive ou l'iPad (AirDrop).</p><button class="btn acc" data-tact="bk" style="width:100%">Exporter mes données</button>`
  );
}
let bkPend = null;
async function bkPick(file) {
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
  $('#bkInfo').innerHTML =
    `<b>${esc(file.name)}</b><br>${o.date ? 'Créée le ' + esc(new Date(o.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })) + '<br>' : ''}Contient : ${esc(bkSummary(data))}`;
  $('#dlgBk').classList.add('on');
}
function bkApply(mode) {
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
  REC = false;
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

/* ================= Plusieurs onglets ouverts =================
 * Chaque onglet réécrit toutes les pistes faites, favoris et points : sans resynchronisation,
 * le dernier onglet qui enregistre effacerait ce que l'autre vient d'ajouter. */
let STALE = false;
function syncFromStorage() {
  const ids = v => arr(v).filter(i => typeof i === 'string');
  done = new Set(ids(load('tvi3.done', [])));
  fav = new Set(ids(load('tvi3.fav', [])));
  mine = cleanPois(load('tvi3.pois', []));
  DONEAT = obj(load('tvi3.doneAt', {}));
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
  if (typeof T3 !== 'undefined' && T3 && T3.pano_on) return (T3.panoOff(), true);
  if ($('#v3d').classList.contains('on')) return ($('#x3d').click(), true);
  if (pickMode) {
    pickMode = null;
    $('#pickhint').classList.remove('on');
    return true;
  }
  if (!WIDE.matches && document.querySelector('.view.on:not(#vMap)')) return (go('vMap'), true);
  return false;
}
function backGuard() {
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
  $('#errList').innerHTML = a
    .slice()
    .reverse()
    .map(e => `<li>${esc(e.m)}<small>${esc(errDate(e.t))}${e.w ? ' · ' + esc(e.w) : ''}</small></li>`)
    .join('');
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
function bkMemShow() {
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
