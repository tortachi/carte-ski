/*
 * Météo par altitude (Open-Meteo, gardée hors ligne), pistes au soleil heure par heure
 * (calques sun/oHHMM.png), état probable de la neige de printemps, et journée optimisée.
 */
/* ================= Utilitaires communs ================= */
const unPRJ = (x, y) => [x / KX + 6.85, 45.53 - y / KY];
const todayStr = () => dayOf(); // jour à Paris (voir js/01-outils.js)
let toastT = 0;
function toast(t) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    // lu par VoiceOver sans déplacer le focus
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.style.cssText =
      'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#10212c;color:#fff;padding:10px 16px;border-radius:12px;font-weight:600;z-index:30;max-width:90%;text-align:center;box-shadow:0 4px 16px #0005';
    document.body.appendChild(el);
  }
  el.textContent = t;
  el.style.display = 'block';
  clearTimeout(toastT);
  toastT = setTimeout(() => (el.style.display = 'none'), 2600);
}
const ASP = a => (a < 0 ? '—' : ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(a / 45) % 8]);
let HM = null;
async function heights() {
  if (!HM) HM = await loadHeights();
  return HM;
}
const zAt = (x, y) => {
  if (!HM) return 0;
  const c = Math.max(0, Math.min(GW - 1.001, ((x - XW) / (XE - XW)) * (GW - 1))),
    r = Math.max(0, Math.min(GH - 1.001, ((y - ZN) / (ZS - ZN)) * (GH - 1)));
  const c0 = c | 0,
    r0 = r | 0,
    fc = c - c0,
    fr = r - r0,
    g = (a, b) => HM[b * GW + a] / 10;
  return (
    g(c0, r0) * (1 - fc) * (1 - fr) +
    g(c0 + 1, r0) * fc * (1 - fr) +
    g(c0, r0 + 1) * (1 - fc) * fr +
    g(c0 + 1, r0 + 1) * fc * fr
  );
};

/* ================= Météo (Open-Meteo, version installée) ================= */
const WXP = [
  ['Village · 1850 m', 45.4486, 6.979, 1850],
  ['Bellevarde · 2830 m', 45.4452, 6.9511, 2827],
  ['Grande Motte · 3450 m', 45.4136, 6.8746, 3456]
];
const wxOK = w =>
  !!w &&
  isFinite(w.t) &&
  Array.isArray(w.d) &&
  w.d.length === 3 &&
  w.d.every(
    h =>
      h &&
      Array.isArray(h.time) &&
      [
        'temperature_2m',
        'wind_speed_10m',
        'wind_gusts_10m',
        'cloud_cover',
        'visibility',
        'freezing_level_height',
        'snowfall',
        'weather_code'
      ].every(k2 => Array.isArray(h[k2]))
  );
let WX = load('tvi3.wx', null),
  wxBusy = false;
if (!wxOK(WX)) WX = null;
const WMO = c =>
  c === null || c === undefined
    ? ''
    : c === 0
      ? 'Grand soleil'
      : c <= 1
        ? 'Peu nuageux'
        : c === 2
          ? 'Nuageux'
          : c === 3
            ? 'Couvert'
            : c <= 48
              ? 'Brouillard'
              : c <= 57
                ? 'Bruine'
                : c <= 67
                  ? 'Pluie'
                  : c <= 77
                    ? 'Neige'
                    : c <= 82
                      ? 'Averses'
                      : c <= 86
                        ? 'Averses de neige'
                        : 'Orage';
async function fetchWx(manual) {
  if (!HOSTED || wxBusy) return;
  wxBusy = true;
  $('#wxR').textContent = '…';
  // en montagne, le réseau peut « pendre » sans jamais répondre : on abandonne au bout de 12 s
  const ab = new AbortController(),
    to = setTimeout(() => ab.abort(), 12000);
  try {
    const res = await Promise.all(
      WXP.map(p =>
        fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${p[1]}&longitude=${p[2]}&elevation=${p[3]}&hourly=temperature_2m,wind_speed_10m,wind_gusts_10m,cloud_cover,visibility,freezing_level_height,snowfall,weather_code&timezone=Europe%2FParis&forecast_days=7`,
          { signal: ab.signal }
        ).then(r => {
          if (!r.ok) throw 0;
          return r.json();
        })
      )
    );
    const nw = { t: Date.now(), d: res.map(r => r && r.hourly) };
    if (!wxOK(nw)) throw 0;
    WX = nw;
    save('tvi3.wx', WX);
  } catch (e) {
    if (manual === true)
      toast(
        !navigator.onLine
          ? 'Pas de réseau : météo en cache'
          : ab.signal.aborted
            ? 'Réseau trop lent : météo en cache'
            : 'Météo indisponible pour le moment'
      );
  } finally {
    clearTimeout(to);
    wxBusy = false;
  }
  $('#wxR').textContent = 'Actualiser';
  renderWx();
  if ($('#tdMore').open) renderCond();
  if ($('#vToday').classList.contains('on')) renderToday();
}
const wxIdx = (h, day, hour) => {
  if (!h._ix) {
    h._ix = new Map();
    h.time.forEach((t, i) => h._ix.set(t, i));
  }
  const i = h._ix.get(day + 'T' + String(hour).padStart(2, '0') + ':00');
  return i === undefined ? -1 : i;
};
function wxVal(i, v, m, day) {
  if (!WX) return null;
  const h = WX.d[i];
  if (!h) return null;
  const k = wxIdx(h, day || todayStr(), Math.floor(m / 60));
  const r = k < 0 ? null : h[v][k];
  return typeof r === 'number' && isFinite(r) ? r : null;
}
function renderWx() {
  const o = $('#wxOut');
  if (!HOSTED) {
    o.innerHTML =
      '<p class="small">La météo en direct fonctionne dans la version installée sur votre site (GitHub Pages). Ici, la page n\'a pas le droit d\'interroger un service extérieur.</p>';
    $('#wxR').hidden = true;
    return;
  }
  if (!WX) {
    o.innerHTML = '<p class="small">Pas encore de météo : connectez-vous au réseau puis touchez Actualiser.</p>';
    return;
  }
  if (!wxCovers()) {
    o.innerHTML = wxTooOld();
    return;
  }
  const age = Math.round((Date.now() - WX.t) / 60000),
    m = nowMin(),
    day = todayStr();
  const cards = WXP.map((p, i) => {
    const T = wxVal(i, 'temperature_2m', m),
      W = wxVal(i, 'wind_speed_10m', m),
      G = wxVal(i, 'wind_gusts_10m', m),
      C = wxVal(i, 'weather_code', m),
      V = wxVal(i, 'visibility', m);
    return T === null
      ? `<div><small>${esc(p[0])}</small><b>—</b><small>pas de données pour aujourd'hui</small></div>`
      : `<div><small>${esc(p[0])}</small><b>${Math.round(T)}°</b><small>${WMO(C)}</small><small>Vent ${Math.round(W)} km/h, rafales ${Math.round(G)}</small><small>Visibilité ${V >= 10000 ? '> 10 km' : (V / 1000).toFixed(1).replace('.', ',') + ' km'}</small></div>`;
  }).join('');
  const fl = [...Array(24).keys()].map(hh => wxVal(1, 'freezing_level_height', hh * 60)).filter(v => v !== null);
  let sn = 0;
  for (let hh = 0; hh < 24; hh++) {
    const v = wxVal(1, 'snowfall', hh * 60);
    if (v) sn += v;
  }
  const hrs = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]
    .map(hh => {
      const T = wxVal(1, 'temperature_2m', hh * 60),
        W = wxVal(1, 'wind_gusts_10m', hh * 60),
        C = wxVal(1, 'cloud_cover', hh * 60);
      return T === null
        ? ''
        : `<div><b>${hh} h</b>${Math.round(T)}°<br>${C < 25 ? 'soleil' : C < 70 ? 'nuages' : 'couvert'}<br>${Math.round(W)} km/h</div>`;
    })
    .join('');
  const al = wxAlerts();
  o.innerHTML = `<div class="wx">${cards}</div>${fl.length ? `<p class="small">Isotherme 0 °C aujourd'hui : ${Math.round(Math.min(...fl))} à ${Math.round(Math.max(...fl))} m · neige sur 24 h : ${sn.toFixed(0)} cm</p>` : ''}<h4 class="sub">Bellevarde heure par heure</h4><div class="hr">${hrs || '<p class="small">Pas de prévision pour aujourd\'hui.</p>'}</div>${al.map(a => `<div class="warn">${esc(a)}</div>`).join('')}${freshLine(WX.t, 180, 'Prévision Open-Meteo')}`;
}

function wxAlerts() {
  if (!WX) return [];
  let sn = 0;
  for (let hh = 0; hh < 24; hh++) {
    const v = wxVal(1, 'snowfall', hh * 60);
    if (v) sn += v;
  }
  const gmax = Math.max(0, ...[9, 10, 11, 12, 13, 14, 15, 16].map(hh => wxVal(2, 'wind_gusts_10m', hh * 60) || 0)),
    vmin = Math.min(1e5, ...[9, 10, 11, 12, 13, 14, 15, 16].map(hh => wxVal(1, 'visibility', hh * 60) ?? 1e5));
  const al = [];
  if (gmax >= 70)
    al.push(
      `Rafales jusqu'à ${Math.round(gmax)} km/h en altitude : les remontées exposées (Grande Motte, Pissaillas, Aiguille Percée) risquent de fermer.`
    );
  if (vmin < 1500)
    al.push('Visibilité faible : privilégiez les pistes en forêt (Forêt au Fornet, La Daille, Les Brévières).');
  if (sn >= 10)
    al.push(
      `${Math.round(sn)} cm de neige prévus sur 24 h à Bellevarde : poudreuse demain matin, prudence hors-piste.`
    );
  return al;
}

/* ================= Soleil & neige ================= */
const sunF = (p, m) => {
  const i = (m - 480) / 30;
  if (i < 0 || i > 20 || !p.sun) return 0;
  const a = Math.floor(i),
    b = Math.min(20, a + 1),
    f = i - a;
  return (+p.sun[a] * (1 - f) + +p.sun[b] * f) / 9;
};
const cloudAt = m => {
  const v = wxVal(1, 'cloud_cover', m);
  return v === null ? 0.15 : v / 100;
};
const flAt = m => {
  const v = wxVal(1, 'freezing_level_height', m);
  return v === null ? null : v;
};
function snowOf(p, m) {
  if (!isFinite(m)) m = 1440;
  m = Math.min(m, 1440);
  const a = (p.alt - 2000) / 1000,
    groomed = p.c !== 'f' && p.g !== 'backcountry' && p.g !== 'mogul';
  let S = 0;
  for (let t = 480; t < m; t += 30) S += sunF(p, t) * Math.min(30, m - t) * (1 - 0.75 * cloudAt(t));
  let sn = 0;
  for (let hh = 0; hh < 24; hh++) {
    const v = wxVal(1, 'snowfall', hh * 60);
    if (v) sn += v;
  }
  const night = [0, 2, 4, 6].map(h => flAt(h * 60)).filter(v => v !== null),
    flN = night.length ? Math.min(...night) : 2200,
    fl = flAt(m) ?? 2400;
  const soft = 70 + 50 * a,
    rot = soft + 160 + 100 * a;
  if (sn >= 8) return S < soft ? { k: 'poudre', s: 3 } : { k: 'humide', s: 2 };
  if (flN > p.alt + 300) return m < 660 ? { k: 'nonregel', s: 2 } : { k: 'lourde', s: 1 };
  if (fl < p.alt - 400) return { k: 'froide', s: groomed ? 3 : 2 };
  if (m >= 930 && sunF(p, m) < 0.3 && S > soft) return { k: 'regel', s: 1 };
  if (S < soft * 0.5)
    return p.alt > 2800 && (p.asp < 60 || p.asp > 300) ? { k: 'froide', s: 2 } : { k: 'dure', s: groomed ? 2 : 1 };
  if (S < soft) return { k: 'decaille', s: 2 };
  if (S < rot) return { k: 'moquette', s: 3 };
  return { k: 'lourde', s: 1 };
}
const SNL = {
  poudre: 'Poudreuse',
  humide: 'Fraîche humide',
  nonregel: 'Pas regelée',
  lourde: 'Lourde / soupe',
  froide: 'Neige froide',
  regel: 'Se regèle',
  dure: 'Dure le matin',
  decaille: 'Ça décaille',
  moquette: 'Moquette idéale'
};
const snowCol = o => (o.s >= 3 ? '#2ecc71' : o.s >= 2 ? '#f1c40f' : '#e74c3c');
const snowBadge = o => `<span class="snow" style="background:${snowCol(o)}">${SNL[o.k]}</span>`;
function snowLine(p) {
  if (!p.sun) return '';
  const m = Math.min(Math.max(nowMin(), 540), 1020);
  const o = snowOf(p, m);
  const s = sunF(p, m);
  const first = [...p.sun].findIndex(c => +c >= 5),
    last = 20 - [...p.sun].reverse().findIndex(c => +c >= 5);
  return `<p class="note">${snowBadge(o)} <small>(estimation)</small> à ${fmt(m)} · exposition ${ASP(p.asp)} · ${s > 0.5 ? 'au soleil' : "à l'ombre"}${first >= 0 ? ` · soleil de ${fmt(480 + first * 30)} à ${fmt(480 + last * 30)}` : " · à l'ombre presque toute la journée"}</p>`;
}
const lvlOK = p => p.n && (RK[p.c] <= ST.lvl || (p.c === 'f' && ST.lvl >= 3)) && p.L > 400;
function bestAt(m, n, excl) {
  const G = GR8,
    rs = G ? retSet(G, ST.lvl) : null;
  return PI.filter(p => lvlOK(p) && !(excl && excl.has(p.id)) && (!rs || rs[pisteBot(G, byId[p.id].i)]))
    .map(p => ({ p, o: snowOf(p, m), s: sunF(p, m) }))
    .sort((a, b) => b.o.s - a.o.s || b.s - a.s || b.p.dz - a.p.dz)
    .slice(0, n);
}
function renderCond() {
  renderWx();
  if (!$('#cT').value) $('#cT').value = fmt(Math.min(Math.max(nowMin(), 540), 1020));
  const m = toMin($('#cT').value) || 600;
  $('#cOut').innerHTML = bestAt(m, 12)
    .map(
      ({ p, o, s }) =>
        `<div class="item"><button type="button" class="nm" data-act="cshow" data-id="${esc(p.id)}"><b><span class="dot" style="background:${CC[p.c]}"></span>${esc(p.n)}</b><small>${snowBadge(o)} · ${s > 0.5 ? 'soleil' : 'ombre'} · ${ASP(p.asp)} · ${p.alt} m · ${p.dz} m D-</small></button></div>`
    )
    .join('');
  const used = new Set();
  $('#cPlan').innerHTML = [
    [570, 'Début de matinée', 'Versants est : ils prennent le soleil en premier et décaillent vers 10 h.'],
    [690, 'Fin de matinée', 'Plein sud et altitude moyenne : la neige est à point.'],
    [810, "Début d'après-midi", 'Montez en altitude et visez les versants ouest et nord.'],
    [900, 'Fin de journée', "Évitez le bas des pistes exposées : neige lourde. Les versants à l'ombre regèlent vite."]
  ]
    .map(([m, t, d]) => {
      const b = bestAt(m, 4, used);
      b.forEach(x => used.add(x.p.id));
      return `<h4 class="sub">${fmt(m)} · ${t}</h4><p class="small" style="margin:0 0 4px">${d}</p>${b.map(({ p, o }) => `<div class="item"><button type="button" class="nm" data-act="cshow" data-id="${esc(p.id)}"><b><span class="dot" style="background:${CC[p.c]}"></span>${esc(p.n)}</b><small>${snowBadge(o)} · ${ASP(p.asp)} · ${p.alt} m</small></button><button class="tg" aria-label="Ajouter à ma journée" data-act="dayrm" data-id="${esc(p.id)}">${DAY.list.includes(p.id) ? '✓' : '+'}</button></div>`).join('')}`;
    })
    .join('');
}
$('#cT').addEventListener('change', renderCond);
function openMore() {
  go('vToday');
  const d = $('#tdMore');
  d.open = true;
  if (PI.length) renderCond();
  setTimeout(() => d.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
}
$('#tdMore').addEventListener('toggle', () => {
  if ($('#tdMore').open && PI.length) renderCond();
});
$('#cMap').onclick = () => {
  go('vMap');
  sunOn(toMin($('#cT').value) || 600);
};
function sunOn(m) {
  m = Math.round((Math.min(Math.max(m, 480), 1080) - 480) / 30) * 30 + 480;
  SUNM = m;
  const i = (m - 480) / 30;
  $('#sunR').value = i;
  $('#sunT').textContent = fmt(m);
  const f = `sun/o${fmt(m).replace(':', '')}.png`;
  const [x0, y0] = PRJ(BB[0], BB[3]),
    [x1, y1] = PRJ(BB[1], BB[2]);
  $('#gSun').innerHTML =
    `<image href="${f}" x="${x0}" y="${y0}" width="${(x1 - x0).toFixed(1)}" height="${(y1 - y0).toFixed(1)}" preserveAspectRatio="none" style="pointer-events:none"/>`;
  svg.classList.add('sunmode');
  $('#sunbar').classList.add('on');
  $('#banner').classList.remove('on');
  vp.querySelectorAll('.piste').forEach(g => {
    const p = byId[g.dataset.id];
    const c = g.querySelector('.case');
    if (p && p.n && p.sun) {
      c.style.stroke = snowCol(snowOf(p, m));
      c.style.strokeWidth = '10px';
    } else {
      c.style.stroke = '';
      c.style.strokeWidth = '';
    }
  });
  const sl = SUNINFO[i];
  $('#sunTxt').textContent = sl ? `soleil à ${Math.round(sl[2])}° au-dessus de l'horizon` : '';
  sunImg3 = new Image();
  sunImg3.onload = () => {
    if (T3) T3.paint();
  };
  sunImg3.src = f;
}
function sunOff() {
  SUNM = null;
  $('#gSun').innerHTML = '';
  svg.classList.remove('sunmode');
  $('#sunbar').classList.remove('on');
  vp.querySelectorAll('.piste .case').forEach(c => {
    c.style.stroke = '';
    c.style.strokeWidth = '';
  });
  if (T3) T3.paint();
}
const SUNINFO = [
  [480, 104.1, 14.8],
  [510, 109.9, 19.8],
  [540, 116.1, 24.7],
  [570, 122.8, 29.3],
  [600, 130, 33.5],
  [630, 138, 37.3],
  [660, 146.7, 40.5],
  [690, 156.1, 43.1],
  [720, 166.3, 44.8],
  [750, 176.9, 45.5],
  [780, 187.6, 45.4],
  [810, 198, 44.2],
  [840, 207.9, 42.1],
  [870, 217.1, 39.3],
  [900, 225.5, 35.9],
  [930, 233.2, 31.9],
  [960, 240.2, 27.5],
  [990, 246.6, 22.8],
  [1020, 252.7, 17.9],
  [1050, 258.4, 12.8],
  [1080, 263.9, 7.6]
];
$('#sunR').addEventListener('input', e => sunOn(480 + 30 * +e.target.value));
$('#sunX').onclick = sunOff;

/* ================= Journée optimisée ================= */
function dayToggle(id) {
  const i = DAY.list.indexOf(id);
  if (i >= 0) DAY.list.splice(i, 1);
  else {
    if (DAY.list.length >= 14) {
      toast('14 pistes maximum');
      return;
    }
    DAY.list.push(id);
  }
  save('tvi3.day', DAY);
  renderDayList();
  if ($('#tdMore').open) renderCond();
  if ($('#vToday').classList.contains('on')) renderToday();
  toast(i >= 0 ? 'Retirée de ma journée' : 'Ajoutée à ma journée');
}
function renderDayList() {
  const L = DAY.list.map(id => byId[id]).filter(Boolean);
  $('#dCount').textContent = L.length ? `(${L.length})` : '';
  $('#dList').innerHTML = L.length
    ? L.map(
        p =>
          `<div class="item"><button type="button" class="nm" data-act="show" data-id="${esc(p.id)}"><b><span class="dot" style="background:${CC[p.c]}"></span>${esc(p.n)}</b><small>${CN[p.c]} · ${p.dz} m D- · ${ASP(p.asp)}</small></button><button class="tg" aria-label="Retirer" data-act="dayrm" data-id="${esc(p.id)}">✕</button></div>`
      ).join('')
    : '<p class="small">Ajoutez des pistes ci-dessous, depuis la fiche d\'une piste (« + Ma journée ») ou avec « Suggérer ».</p>';
}
function renderDay() {
  fillPlaces();
  $('#dFrom').value = DAY.from;
  if (!$('#dFrom').value) $('#dFrom').value = 'home:';
  $('#dDep').value = DAY.dep;
  $('#dAdd').innerHTML =
    '<option value="">Ajouter une piste…</option>' +
    ['n', 'r', 'b', 'f', 'v']
      .map(
        c =>
          `<optgroup label="${CN[c]}${c === 'f' ? '' : 's'}">${PI.filter(p => p.n && p.c === c && p.L > 300)
            .sort((a, b) => a.n.localeCompare(b.n, 'fr'))
            .map(p => `<option value="${esc(p.id)}">${esc(p.n)} · ${p.dz} m D-</option>`)
            .join('')}</optgroup>`
      )
      .join('');
  const rest = PO.filter(o => o.t === 'resto' && o.n && (!o.vil || o.cur)).sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  $('#dLunch').innerHTML =
    '<option value="">Pas de pause déjeuner</option>' +
    rest.map(o => `<option value="${esc(o.id)}">${esc(o.n)}</option>`).join('');
  $('#dLunch').value = DAY.lunch;
  $('#dLunchT').value = DAY.lt;
  $('#dLunchD').value = String(DAY.ld);
  $('#dSnow').checked = DAY.snow;
  renderDayList();
}
const daySave = () => {
  DAY.from = $('#dFrom').value;
  DAY.dep = $('#dDep').value || '09:00';
  DAY.lunch = $('#dLunch').value;
  DAY.lt = $('#dLunchT').value || '12:30';
  DAY.ld = +$('#dLunchD').value;
  DAY.snow = $('#dSnow').checked;
  save('tvi3.day', DAY);
};
['#dFrom', '#dDep', '#dLunch', '#dLunchT', '#dLunchD', '#dSnow'].forEach(s => $(s).addEventListener('change', daySave));
$('#dAddB').onclick = () => {
  const v = $('#dAdd').value;
  if (v && !DAY.list.includes(v)) dayToggle(v);
};
$('#dClear').onclick = () => {
  DAY.list = [];
  save('tvi3.day', DAY);
  renderDayList();
};
$('#dSugg').onclick = () => {
  const used = new Set(DAY.list);
  [570, 630, 690, 840, 900, 960].forEach(m => {
    const b = bestAt(m, 1, used)[0];
    if (b) {
      used.add(b.p.id);
      DAY.list.push(b.p.id);
    }
  });
  DAY.list = [...new Set(DAY.list)].slice(0, 14);
  save('tvi3.day', DAY);
  renderDayList();
  toast('Pistes suggérées ajoutées');
};
$('#dGo').onclick = optimizeDay;
async function optimizeDay() {
  daySave();
  const out = $('#dOut');
  const L = DAY.list.map(id => byId[id]).filter(Boolean);
  if (!L.length) {
    out.innerHTML = '<div class="warn">Ajoutez au moins une piste.</div>';
    return;
  }
  out.innerHTML = '<p class="small">Calcul de l\'ordre et des horaires…</p>';
  await new Promise(r => setTimeout(r, 30));
  const G = await graphOr();
  if (!G) {
    out.innerHTML = NOGR;
    return;
  }
  const S = placeNodes(G, DAY.from);
  const H = placeNodes(G, 'home:');
  if (!S.length) {
    out.innerHTML =
      '<div class="warn">Départ introuvable' + (DAY.from === 'gps:' ? ' : activez la localisation.' : '.') + '</div>';
    return;
  }
  const maxr = Math.max(ST.lvl, ...L.map(p => Math.min(3, RK[p.c])));
  const dep = toMin(DAY.dep) || 540;
  const T = L.map(p => {
    const s = mainSeg(p);
    const pi = PI.indexOf(p);
    return {
      p,
      top: nearOn(G, pi, s[0], s[1]),
      bot: nearOn(G, pi, s[s.length - 2], s[s.length - 1]),
      ski: p.pL / ((SPD[p.c] * ST.pace) / 3.6)
    };
  });
  const lunch = DAY.lunch ? findItem(DAY.lunch) : null;
  const LN = lunch ? near(G, lunch.x, lunch.y) : null;
  const LT = toMin(DAY.lt) || 750,
    LD = DAY.ld;
  const tree = src => dijkstra(G, src, [], 660, maxr, true);
  const tS = tree(S),
    tB = T.map(t => tree([t.bot])),
    tL = LN !== null ? tree([LN]) : null;
  const from = o => (o === 'S' ? tS : o === 'L' ? tL : tB[o]);
  const dTo = (o, nodes) => Math.min(...nodes.map(n => from(o)[n]));
  const close = toMin(ST.close);
  function sim(order) {
    let t = dep,
      cur = 'S',
      pen = 0;
    for (const it of order) {
      if (!isFinite(t)) return { t, pen: 1e9, f: 1e12 };
      if (it === 'L') {
        t += dTo(cur, [LN]) / 60;
        if (t < LT - 30) t = LT - 30;
        if (t > LT + 45) pen += (t - LT - 45) * 2;
        t += LD;
        cur = 'L';
      } else {
        const x = T[it];
        t += dTo(cur, [x.top]) / 60;
        if (DAY.snow) pen += (3 - snowOf(x.p, t).s) * 10;
        t += x.ski / 60;
        cur = it;
      }
    }
    if (!isFinite(t)) return { t, pen: 1e9, f: 1e12 };
    const back = dTo(cur, H) / 60;
    if (!isFinite(back)) {
      pen += 1e4;
      return { t, pen, f: t + pen + 1e6 };
    }
    t += back;
    if (t > close) pen += (t - close) * 20;
    return { t, pen, f: t + pen };
  }
  const idx = T.map((_, i) => i);
  let best = null;
  const tryO = o => {
    const r = sim(o);
    if (!best || r.f < best.r.f) best = { o: [...o], r };
  };
  const withL = o => {
    if (LN === null) {
      tryO(o);
      return;
    }
    for (let k = 0; k <= o.length; k++) {
      const a = [...o];
      a.splice(k, 0, 'L');
      tryO(a);
    }
  };
  if (idx.length <= 7) {
    const perm = (a, l) => {
      if (!a.length) {
        withL(l);
        return;
      }
      for (let i = 0; i < a.length; i++)
        perm(
          a.filter((_, j) => j !== i),
          [...l, a[i]]
        );
    };
    perm(idx, []);
  } else {
    let cur = 'S',
      rest = [...idx],
      o = [];
    while (rest.length) {
      rest.sort((a, b) => dTo(cur, [T[a].top]) - dTo(cur, [T[b].top]));
      const n = rest.shift();
      o.push(n);
      cur = n;
    }
    let imp = true;
    withL(o);
    let base = best.o.filter(x => x !== 'L');
    while (imp) {
      imp = false;
      for (let i = 0; i < base.length - 1; i++)
        for (let j = i + 1; j < base.length; j++) {
          const c = [...base.slice(0, i), ...base.slice(i, j + 1).reverse(), ...base.slice(j + 1)];
          const b0 = best.r.f;
          withL(c);
          if (best.r.f < b0 - 0.01) {
            base = best.o.filter(x => x !== 'L');
            imp = true;
          }
        }
    }
  }
  // réalisation avec horaires réels
  let t = dep,
    curN = S,
    segs = [],
    marks = [],
    VST = [{ kind: 'H', lab: 'Départ · ' + ($('#dFrom').selectedOptions[0]?.text || ''), h: fmt(dep), pts: null }],
    rows = [
      `<li><span class="h">${fmt(t)}</span><span class="ic2" style="background:var(--head)">⌂</span><span>Départ · ${esc($('#dFrom').selectedOptions[0]?.text || '')}</span></li>`
    ],
    ski = 0,
    desc = 0,
    nl = 0,
    warn = '';
  const GST = [];
  const leg = dst => {
    const R = dijkstra(G, curN, dst, t, maxr);
    if (!R) return null;
    const Sm = summarize(G, R);
    GST.push(...Sm.steps);
    VST.push(...Sm.steps);
    segs.push(...routeCoords({ G, R }));
    t += R.t / 60;
    nl += Sm.lifts;
    ski += Sm.ski;
    desc += Sm.desc;
    return Sm;
  };
  const via = Sm => {
    const l = Sm.steps
      .filter(s => s.kind === 'l' || s.kind === 'bus')
      .map(s =>
        s.kind === 'bus'
          ? 'navette'
          : s.lab.replace(/^(descente en )?(télésiège|télécabine|téléphérique|funiculaire|téléski|tapis) /i, '')
      );
    return l.length ? 'via ' + l.join(', ') : 'à skis';
  };
  let n = 0;
  for (const it of best.o) {
    if (it === 'L') {
      const t0 = t;
      const Sm = leg([LN]);
      if (!Sm) {
        warn = "Le restaurant n'est plus accessible à cette heure.";
        break;
      }
      if (t < LT - 30) t = LT - 30;
      rows.push(
        `<li><span class="h">${fmt(t)}</span><span class="ic2" style="background:#8a3ffc">R</span><span>Déjeuner · ${esc(lunch.n)}<small>${via(Sm)} · jusqu'à ${fmt(t + LD)}</small></span></li>`
      );
      marks.push({ x: lunch.x, y: lunch.y, t: 'R', c: '#e9dcff' });
      VST.push({
        kind: 'R',
        lab: 'Déjeuner · ' + lunch.n,
        h: fmt(t),
        sub: "jusqu'à " + fmt(t + LD),
        pts: [lunch.x, lunch.y]
      });
      t += LD;
      curN = [LN];
    } else {
      const x = T[it];
      const Sm = leg([x.top]);
      if (!Sm) {
        warn = `${x.p.n} n'est plus accessible à cette heure : remontées fermées.`;
        break;
      }
      n++;
      const o = snowOf(x.p, t);
      const s = mainSeg(x.p);
      rows.push(
        `<li><span class="h">${fmt(t)}</span><span class="ic2" style="background:${CC[x.p.c]}">${n}</span><span><a href="#" data-act="show" data-id="${esc(x.p.id)}" style="color:inherit;font-weight:600">${esc(x.p.n)}</a> ${snowBadge(o)}<small>${via(Sm)} · descente ${Math.round(x.ski / 60)} min, ${x.p.dz} m D-</small></span></li>`
      );
      marks.push({ x: s[0], y: s[1], t: String(n) });
      segs.push(s);
      GST.push({ kind: 'p', lab: x.p.n, c: x.p.c, sec: x.ski, pts: [...s], id: x.p.id });
      VST.push({ kind: 'p', lab: `${n}. ${x.p.n}`, c: x.p.c, sec: x.ski, pts: [...s], id: x.p.id, h: fmt(t) });
      t += x.ski / 60;
      ski += x.p.pL;
      desc += x.p.dz;
      curN = [x.bot];
    }
  }
  if (!warn) {
    const Sm = leg(H);
    if (!Sm) warn = 'Retour à la maison impossible avant la fermeture : retirez une piste ou partez plus tôt.';
    else
      rows.push(
        `<li><span class="h">${fmt(t)}</span><span class="ic2" style="background:var(--head)">⌂</span><span>Arrivée à la maison<small>${via(Sm)}</small></span></li>`
      );
  }
  if (!warn) VST.push({ kind: 'H', lab: 'Arrivée à la maison', h: fmt(t), pts: null });
  DAYR = { segs, marks, steps: VST, t, n, ski, desc, nl };
  out.innerHTML = `<div class="res"><div class="big">Fin vers ${fmt(t)}</div><div class="kv"><div><b>${n}</b>pistes</div><div><b>${km(ski)}</b>de ski</div><div><b>${(desc / 1000).toFixed(1).replace('.', ',')} km</b>de dénivelé</div></div></div>${warn ? `<div class="warn">${esc(warn)}</div>` : ''}<ol class="tl">${rows.join('')}</ol><p class="small">Ordre calculé pour finir au plus tôt${DAY.snow ? ' en skiant chaque piste au meilleur moment pour la neige' : ''}, déjeuner vers ${DAY.lt}. Rythme ${ST.pace < 1 ? 'calme' : ST.pace > 1 ? 'rapide' : 'moyen'}, ${ST.wait} min d'attente par remontée.</p><div class="row"><button class="btn" id="dShow" style="flex:1">Voir sur la carte</button>${GEO ? '<button class="btn acc" id="dGuide" style="flex:1">Guider</button>' : ''}</div>`;
  if (GEO)
    $('#dGuide').onclick = () => {
      $('#dShow').click();
      startGuide(GST, { eta: t });
    };
  $('#dShow').onclick = () =>
    routeView({
      title: 'Ma journée',
      sub: `${fmt(dep)} → ${fmt(t)} · ${n} piste${n > 1 ? 's' : ''} choisie${n > 1 ? 's' : ''} · ${km(ski)} de ski · ${(desc / 1000).toFixed(1).replace('.', ',')} km D- · ${nl} remontée${nl > 1 ? 's' : ''}`,
      segs: DAYR.segs,
      marks: DAYR.marks,
      steps: DAYR.steps
    });
}
let DAYR = null;
