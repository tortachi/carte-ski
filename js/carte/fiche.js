/*
 * Fiche détail (en bas de l'écran) d'une piste, d'une remontée ou d'un point, et ses boutons.
 */
import { focusSheet } from '../aujourdhui/cartes.js';
import { avisURL, CC, CN, GR, LINK, LNOTES, LVN, NOTES, PRIX_TXT, PT, RESTO_PRIX } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, fmt, html, key, km, toast } from '../base/outils.js';
import { SERV_T, SIDE } from '../base/plan-officiel.js';
import { save, supprimer } from '../base/stockage.js';
import { nowMin, todayStr } from '../base/temps.js';
import { renderCarnet } from '../ecrans/carnet.js';
import { renderList } from '../ecrans/chercher.js';
import { itMode, renderIt, showIt } from '../ecrans/idees.js';
import { go } from '../ecrans/navigation.js';
import { renderMe } from '../ecrans/reglages.js';
import { DAY, done, DONEAT, fav, findItem, ME, mine, persist, setMine, ST } from '../etat.js';
import { gpsStop, trkForget } from '../gps/suivi.js';
import { gpx, renderTrk, showTrack } from '../gps/traces.js';
import { dayToggle } from '../meteo/journee.js';
import { snowLine } from '../meteo/soleil-neige.js';
import { graphOr, retLvl } from '../trajet/calcul.js';
import { setPlaceFromItem } from '../trajet/lieux.js';
import { routeNow } from '../trajet/resultat.js';
import { drawDone } from './dessin.js';
import { centerOf } from './geometrie.js';
import { fermerFiche, surligner } from './panneau.js';
/* ================= Fiche détail ================= */
function favBtn(id) {
  return html`<button class="btn ghost" data-act="fav" data-id="${id}">
    ${fav.has(id) ? '★ Favori' : '☆ Favori'}
  </button>`;
}
// Même disposition pour toutes les fiches : « Y aller », puis les 2 actions propres à l'élément,
// le reste (favori d'une piste, partir d'ici, envoyer) sous « Plus… »
function sheetActs(id, main) {
  const vis = [html`<button class="btn acc" data-act="goto" data-id="${id}">Y aller</button>`, ...main.slice(0, 2)],
    more = [
      ...main.slice(2),
      html`<button class="btn ghost" data-act="from" data-id="${id}">Partir d'ici</button>`,
      html`<button class="btn ghost" data-tact="rdv" data-id="${id}">Envoyer à l'autre</button>`
    ];
  return html`<div class="row">
    ${vis}
    <details class="plus">
      <summary class="btn ghost">Plus…</summary>
      <div class="row">${more}</div>
    </details>
  </div>`;
}
function profSvg(p) {
  const z = p.pr;
  if (!z || z.length < 2) return '';
  const mx = Math.max(...z),
    mn = Math.min(...z),
    W = 300,
    H = 70,
    pad = 4;
  const sx = i => pad + (i * (W - 2 * pad)) / (z.length - 1),
    sy = v => pad + ((mx - v) / (mx - mn || 1)) * (H - 2 * pad - 12);
  const pts = z.map((v, i) => sx(i).toFixed(1) + ',' + sy(v).toFixed(1)).join(' ');
  return html`<svg class="prof" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Profil de la piste">
    <polygon
      points="${pad},${H - 12} ${pts} ${W - pad},${H - 12}"
      fill="${p.c === 'n' ? 'currentColor' : CC[p.c]}"
      opacity=".18"
    />
    <polyline
      points="${pts}"
      fill="none"
      stroke="${p.c === 'n' ? 'currentColor' : CC[p.c]}"
      stroke-width="2.5"
      vector-effect="non-scaling-stroke"
    />
    <text x="${pad}" y="${H - 1}" font-size="10" fill="currentColor" opacity=".6">
      Profil sur le relief IGN${p.s.length > 1 && ' · plus long tronçon, ' + km(p.pL)}
    </text>
  </svg>`;
}
const liftClose = l => (LINK.has(key(l.n)) ? ST.link : ST.close);
/* Fiche détail : une fonction par sorte d'élément (piste, remontée, point), chacune renvoie son HTML */
function sheetPiste(it, id) {
  const nt = NOTES[key(it.n)],
    note = nt
      ? html`<p class="note">${nt}</p>`
      : it.c === 'f' &&
        html`<p class="note">Itinéraire balisé non damé ou hors-piste : vérifier les conditions et l'équipement.</p>`;
  const acts = [
    html`<button class="btn ghost" data-act="done" data-id="${id}" aria-pressed="${done.has(id)}">
      ${done.has(id) ? '✓ Faite' : 'Marquer faite'}
    </button>`,
    it.n &&
      html`<button class="btn ghost" data-act="dayadd" data-id="${id}">
        ${DAY.list.includes(id) ? '✓ Dans ma journée' : '+ Ma journée'}
      </button>`,
    favBtn(id)
  ].filter(Boolean);
  return html`<h3><span class="badge k-${it.c}">${CN[it.c]}</span>${it.n || 'Piste sans nom'}</h3>
    <div class="kv4">
      <div><b>${km(it.L)}</b>longueur</div>
      <div><b>${it.dz} m</b>dénivelé</div>
      <div><b>${it.avg} %</b>pente moy.</div>
      <div><b>${it.max} %</b>pente max</div>
    </div>
    <div class="meta">
      De ${it.top} m à ${it.bot}
      m${it.g && GR[it.g] && ' · ' + GR[it.g]}${!it.n && " · nom absent d'OSM"}${it.s.length > 1 && ' · ' + it.s.length + ' tronçons'}
    </div>
    ${profSvg(it)}${note}${snowLine(it)}${sheetActs(id, acts)}`;
}
function sheetLift(it, id) {
  const tr = it.L / it.v / 60;
  const warns = [
    it.hard && 'Téléski difficile (bons skieurs)',
    it.last && 'Dernière remontée de retour vers ' + SIDE[it.last] + ' : ne la ratez pas',
    it.beg && 'Conseillée aux débutants pour rentrer à ' + SIDE[it.beg]
  ].filter(Boolean);
  const serv =
    it.sv &&
    html`<p class="note">
      ${it.sv.t && html`<b>Au sommet</b> : ${it.sv.t.map(c => SERV_T[c]).join(', ')}<br />`}${it.sv.b && html`<b>Au départ</b> : ${it.sv.b.map(c => SERV_T[c]).join(', ')}`}
    </p>`;
  // retour vers la maison depuis le sommet : calculé après l'affichage de la fiche
  graphOr().then(G => {
    const el = $('#liftRet');
    if (!G || !el || !G.lift[it.i]) return;
    const L = retLvl(G, G.lift[it.i][1]);
    if (L > ST.lvl)
      el.innerHTML = html`<div class="warn">
        ${L > 3 ? 'Au sommet, aucune piste ne ramène à la maison : redescente en remontée.' : 'Au sommet, le retour vers la maison demande le niveau ' + LVN[L] + " (d'après les tracés OSM)."}
      </div>`;
  });
  return html`<h3><span class="badge bg-head">${it.t}</span>${it.n}</h3>
    <div class="kv4">
      <div><b>+${it.top - it.bot} m</b>montée</div>
      <div><b>${km(it.L)}</b>longueur</div>
      <div><b>${Math.max(1, Math.round(tr))} min</b>trajet</div>
      <div><b>${liftClose(it)}</b>fermeture*</div>
    </div>
    <div class="meta">De ${it.bot} m à ${it.top} m${it.o && ' · ' + it.o + ' places'}</div>
    <p class="note">
      ${it.ap && 'Funiculaire souterrain : tracé approximatif. '}${LNOTES[key(it.n)] || ''}
      <span class="small">*Heure indicative, réglable dans Séjour › Réglages.</span>
    </p>
    ${warns.map(t => html`<div class="bg-snowink warn">${t}</div>`)}${serv}
    <div id="liftRet"></div>
    ${sheetActs(id, [favBtn(id)])}`;
}
function sheetPoi(it, id) {
  const pt = PT[it.t] ? it.t : 'vue',
    tn = PT[pt][2];
  const info = [
    it.e && it.e + ' m',
    it.op && 'Horaires : ' + it.op,
    it.cu && 'Cuisine : ' + it.cu.replace(/;/g, ', '),
    it.t === 'resto' && it.n && RESTO_PRIX[key(it.n)] && 'Prix indicatif : ' + PRIX_TXT[RESTO_PRIX[key(it.n)]],
    it.ph && 'Tél. ' + it.ph,
    it.t === 'banc' && it.ba === 'yes' && 'avec dossier',
    it.ts && 'Ajouté le ' + it.ts
  ]
    .filter(Boolean)
    .join(' · ');
  return html`<h3><span class="badge pt-${pt}">${tn}</span>${it.n || tn}</h3>
    ${info && html`<div class="meta">${info}</div>`}${it.nt && html`<p class="note">${it.nt}</p>`}${it.we && /^https?:\/\//i.test(it.we) && html`<p class="note"><a href="${it.we}" target="_blank" rel="noopener">Site web</a></p>`}${it.t === 'resto' && it.n && html`<p class="note"><a href="${avisURL(it)}" target="_blank" rel="noopener">Voir les avis (Google Maps)</a></p>`}${
      it.sv &&
      html`<p class="note">${it.sv.map(c => SERV_T[c]).join(' · ')}</p>
        <p class="small">D'après le plan officiel 2026-27.</p>`
    }${it.t === 'pique' && !it.own && html`<p class="note">Table ou aire de pique-nique référencée dans OpenStreetMap.</p>`}
    ${sheetActs(id, [it.own ? html`<button class="btn ghost" data-act="del" data-id="${id}">Supprimer</button>` : favBtn(id)])}`;
}
export function openSheet(id) {
  const it = findItem(id);
  if (!it) return;
  $('#lay').classList.remove('on');
  surligner(id, it.k !== 'o');
  const h = it.k === 'p' ? sheetPiste(it, id) : it.k === 'l' ? sheetLift(it, id) : sheetPoi(it, id);
  // « Plus… » reste ouvert quand la fiche se redessine (favori, journée…)
  const more = $('#sheet').classList.contains('on') && $('#sheet').dataset.id === id && $('#sheetBody .plus[open]');
  $('#sheetBody').innerHTML = h;
  $('#sheet').dataset.id = id;
  if (more && $('#sheetBody .plus')) $('#sheetBody .plus').open = true;
  $('#sheet').classList.add('on');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const id = b.dataset.id,
    a = b.dataset.act;
  if (b.tagName === 'A') e.preventDefault();
  if (a === 'done') {
    if (done.has(id)) {
      done.delete(id);
      delete DONEAT[id];
    } else {
      done.add(id);
      DONEAT[id] = todayStr();
    }
    save('tvi3.doneAt', DONEAT);
  } else if (a === 'fav') {
    fav.has(id) ? fav.delete(id) : fav.add(id);
  } else if (a === 'del') {
    setMine(mine.filter(m => m.id !== id));
    fermerFiche();
    signaler('mes-points');
  } else if (a === 'show') {
    const it = findItem(id);
    if (!it) {
      toast('Élément introuvable');
      return;
    }
    go('vMap');
    if (it) {
      const [x, y] = centerOf(it);
      focusSheet(x, y);
      openSheet(id);
    }
    return;
  } else if (a === 'it') {
    showIt(id);
    return;
  } else if (a === 'dayadd') {
    dayToggle(id);
    if ($('#sheet').classList.contains('on')) openSheet(id);
    return;
  } else if (a === 'dayrm') {
    dayToggle(id);
    return;
  } else if (a === 'mesave') {
    if (ME) {
      mine.push({
        id: 'm' + Date.now(),
        n: 'Point GPS ' + fmt(nowMin()),
        t: 'rdv',
        x: ME.x,
        y: ME.y,
        own: 1,
        ts: new Date().toLocaleDateString('fr-FR')
      });
      persist();
      signaler('mes-points');
      toast('Point ajouté à vos points');
    }
    return;
  } else if (a === 'gpsoff') {
    gpsStop();
    fermerFiche();
    toast('GPS arrêté');
    return;
  } else if (a === 'trkview') {
    showTrack(id);
    return;
  } else if (a === 'trkgpx') {
    gpx(id);
    return;
  } else if (a === 'trkdel') {
    trkForget(id);
    supprimer('tvi3.trk.' + id);
    renderTrk();
    renderCarnet();
    $('#gTrk').innerHTML = '';
    toast('Trace supprimée');
    return;
  } else if (a === 'cshow') {
    const it = findItem(id);
    if (!it) return;
    go('vMap');
    const [x, y] = centerOf(it);
    focusSheet(x, y);
    openSheet(id);
    return;
  } else if (a === 'goto' || a === 'from') {
    setPlaceFromItem(a === 'goto' ? 'to' : 'from', id);
    go('vToday');
    itMode('A');
    routeNow();
    return;
  }
  persist();
  drawDone();
  renderList();
  renderMe();
  renderIt();
  if ($('#vMe').classList.contains('on')) renderCarnet();
  if (a !== 'del' && $('#sheet').classList.contains('on')) openSheet(id);
});
ecouter('fiche', openSheet);
