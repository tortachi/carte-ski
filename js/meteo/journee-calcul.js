/*
 * « Ma journée sur mesure » : meilleur ordre des pistes et horaires (soleil, neige, déjeuner, retour).
 */
import { RK } from '../base/constantes.js';
import { $, fmt, GEO, html, km, raw, toMin } from '../base/outils.js';
import { save } from '../base/stockage.js';
import { mainSeg } from '../carte/geometrie.js';
import { byId, DAY, findItem, PI, ST } from '../etat.js';
import { startGuide } from '../gps/guidage.js';
import { SPD } from '../logique/itineraire.js';
import { near, nearOn } from '../logique/reseau.js';
import { dijkstra, graphOr, NOGR, placeNodes } from '../trajet/calcul.js';
import { summarize } from '../trajet/etapes.js';
import { whyNot } from '../trajet/navettes.js';
import { routeCoords, routeView } from '../trajet/trace.js';
import { snowBadge, snowOf } from './soleil-neige.js';
function dayOrder(C) {
  const { H, T, LN, LT, LD, dep, dTo } = C;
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
  return best.o;
}
// Réalisation de l'ordre choisi avec les horaires réels : étapes, tracé, chiffres
function dayRun(C, order) {
  const { G, S, H, T, LN, LT, LD, dep, maxr, lunch } = C;
  let t = dep,
    curN = S,
    segs = [],
    marks = [],
    VST = [{ kind: 'H', lab: 'Départ · ' + ($('#dFrom').selectedOptions[0]?.text || ''), h: fmt(dep), pts: null }],
    rows = [
      html`<li>
        <span class="h">${fmt(t)}</span><span class="ic2 bg-head">⌂</span
        ><span>Départ · ${$('#dFrom').selectedOptions[0]?.text || ''}</span>
      </li>`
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
  for (const it of order) {
    if (it === 'L') {
      const Sm = leg([LN]);
      if (!Sm) {
        warn = `Le restaurant ${whyNot(G, curN, [LN], t, maxr)}.`;
        break;
      }
      if (t < LT - 30) t = LT - 30;
      rows.push(
        html`<li>
          <span class="h">${fmt(t)}</span><span class="bg-resto ic2">R</span
          ><span>Déjeuner · ${lunch.n}<small>${via(Sm)} · jusqu'à ${fmt(t + LD)}</small></span>
        </li>`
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
        warn = `${x.p.n} ${whyNot(G, curN, [x.top], t, maxr)}.`;
        break;
      }
      n++;
      const o = snowOf(x.p, t);
      const s = mainSeg(x.p);
      rows.push(
        html`<li>
          <span class="h">${fmt(t)}</span><span class="k-${x.p.c} ic2">${n}</span
          ><span
            ><a href="#" data-act="show" data-id="${x.p.id}" class="inh fw600">${x.p.n}</a> ${snowBadge(o)}<small
              >${via(Sm)} · descente ${Math.round(x.ski / 60)} min, ${x.p.dz} m D-</small
            ></span
          >
        </li>`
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
    if (!Sm) {
      const w = whyNot(G, curN, H, t, maxr);
      warn = /cette heure/.test(w)
        ? 'Retour à la maison impossible avant la fermeture : retirez une piste ou partez plus tôt.'
        : 'La maison ' + w + '.';
    } else
      rows.push(
        html`<li>
          <span class="h">${fmt(t)}</span><span class="ic2 bg-head">⌂</span
          ><span>Arrivée à la maison<small>${via(Sm)}</small></span>
        </li>`
      );
  }
  if (!warn) VST.push({ kind: 'H', lab: 'Arrivée à la maison', h: fmt(t), pts: null });
  return { segs, marks, VST, GST, rows, t, n, ski, desc, nl, warn };
}
// Résultat de « Ma journée » : chiffres, déroulé heure par heure
function dayHTML({ t, n, ski, desc, rows, warn }) {
  return html`<div class="res">
      <div class="big">Fin vers ${fmt(t)}</div>
      <div class="kv">
        <div><b>${n}</b>pistes</div>
        <div><b>${km(ski)}</b>de ski</div>
        <div><b>${(desc / 1000).toFixed(1).replace('.', ',')} km</b>de dénivelé</div>
      </div>
    </div>
    ${warn ? html`<div class="warn">${warn}</div>` : ''}
    <ol class="tl">
      ${rows}
    </ol>
    <p class="small">
      Ordre calculé pour finir au plus tôt${DAY.snow ? ' en skiant chaque piste au meilleur moment pour la neige' : ''},
      déjeuner vers ${DAY.lt}. Rythme ${ST.pace < 1 ? 'calme' : ST.pace > 1 ? 'rapide' : 'moyen'}, ${ST.wait} min
      d'attente par remontée.
    </p>
    <div class="row">
      <button class="btn f1" id="dShow">Voir sur la carte</button
      >${GEO ? raw('<button class="btn acc f1" id="dGuide">Guider</button>') : ''}
    </div>`;
}
export async function optimizeDay() {
  daySave();
  const out = $('#dOut');
  const L = DAY.list.map(id => byId[id]).filter(Boolean);
  if (!L.length) {
    out.innerHTML = raw('<div class="warn">Ajoutez au moins une piste.</div>');
    return;
  }
  out.innerHTML = raw('<p class="small">Calcul de l\'ordre et des horaires…</p>');
  await new Promise(r => setTimeout(r, 30));
  const G = await graphOr();
  if (!G) {
    out.innerHTML = NOGR;
    return;
  }
  const S = placeNodes(G, DAY.from);
  const H = placeNodes(G, 'home:');
  if (!S.length) {
    out.innerHTML = html`<div class="warn">
      Départ introuvable${DAY.from === 'gps:' ? ' : activez la localisation.' : '.'}
    </div>`;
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
  const tree = src => dijkstra(G, src, [], 660, maxr, { full: true });
  const tS = tree(S),
    tB = T.map(t => tree([t.bot])),
    tL = LN !== null ? tree([LN]) : null;
  const from = o => (o === 'S' ? tS : o === 'L' ? tL : tB[o]);
  const dTo = (o, nodes) => Math.min(...nodes.map(n => from(o)[n]));
  const C = { G, S, H, T, LN, LT, LD, dep, maxr, lunch, dTo };
  const P = dayRun(C, dayOrder(C));
  const { segs, marks, VST, GST, t, n, ski, desc, nl, warn } = P;
  DAYR = { segs, marks, steps: VST, t, n, ski, desc, nl };
  // aucune piste possible : seulement l'explication (pas de « Fin vers 09:00 · 0 piste »)
  if (!n && warn) {
    DAYR = null;
    out.innerHTML = html`<div class="warn">${warn}</div>`;
    return;
  }
  out.innerHTML = dayHTML(P);
  if (GEO)
    $('#dGuide').onclick = () => {
      $('#dShow').click();
      startGuide(GST, { eta: t });
    };
  $('#dShow').onclick = () =>
    routeView({
      title: 'Ma journée',
      sub: `${fmt(dep)} → ${fmt(t)} · ${n} piste${n > 1 ? 's' : ''} choisie${n > 1 ? 's' : ''} · ${km(ski)} de ski · ${(desc / 1000).toFixed(1).replace('.', ',')} km D- · ${nl} remontée${nl > 1 ? 's' : ''}`,
      segs: DAYR.segs,
      marks: DAYR.marks,
      steps: DAYR.steps
    });
}
let DAYR = null;
export const daySave = () => {
  DAY.from = $('#dFrom').value;
  DAY.dep = $('#dDep').value || '09:00';
  DAY.lunch = $('#dLunch').value;
  DAY.lt = $('#dLunchT').value || '12:30';
  DAY.ld = +$('#dLunchD').value;
  DAY.snow = $('#dSnow').checked;
  save('tvi3.day', DAY);
};
