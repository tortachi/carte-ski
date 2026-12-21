/*
 * « Ma journée sur mesure » : meilleur ordre des pistes et horaires (soleil, neige, déjeuner, retour).
 */
import { RANG_COULEUR } from '../base/constantes.js';
import { $, brut, distanceTexte, enMinutes, GPS_DISPONIBLE, heureTexte, html, squelette } from '../base/outils.js';
import { ecrire } from '../base/stockage.js';
import { segmentPrincipal } from '../carte/geometrie.js';
import { JOURNEE, parId, PISTES, REGLAGES, trouverElement } from '../etat.js';
import { demarrerGuidage } from '../gps/guidage.js';
import { VITESSES } from '../logique/itineraire.js';
import { noeudProche, noeudSurPiste } from '../logique/reseau.js';
import { departDemain, dijkstra, noeudsDuLieu, reseauAbsent, reseauOuNul } from '../trajet/calcul.js';
import { resumerTrajet } from '../trajet/etapes.js';
import { raisonSansTrajet } from '../trajet/navettes.js';
import { afficherTrajet, coordonneesTrajet } from '../trajet/trace.js';
import { etiquetteNeige, neigeDe } from './soleil-neige.js';
function ordreJournee(C) {
  const { H, T, LN, LT, LD, dep, dTo } = C;
  const close = enMinutes(REGLAGES.close);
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
        if (JOURNEE.snow) pen += (3 - neigeDe(x.p, t).s) * 10;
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
function deroulerJournee(C, order) {
  const { G, S, H, T, LN, LT, LD, dep, maxr, lunch, demain } = C;
  let t = dep,
    curN = S,
    segs = [],
    marks = [],
    VST = [
      { kind: 'H', lab: 'Départ · ' + ($('#dFrom').selectedOptions[0]?.text || ''), h: heureTexte(dep), pts: null }
    ],
    rows = [
      html`<li>
        <span class="h">${heureTexte(t)}</span><span class="ic2 bg-head">⌂</span
        ><span>Départ · ${$('#dFrom').selectedOptions[0]?.text || ''}</span>
      </li>`
    ],
    ski = 0,
    desc = 0,
    nl = 0,
    warn = '';
  const GST = [];
  const leg = dst => {
    const R = dijkstra(G, curN, dst, t, maxr, { demain });
    if (!R) return null;
    const Sm = resumerTrajet(G, R);
    GST.push(...Sm.steps);
    VST.push(...Sm.steps);
    segs.push(...coordonneesTrajet({ G, R }));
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
        warn = `Le restaurant ${raisonSansTrajet(G, curN, [LN], t, maxr, demain)}.`;
        break;
      }
      if (t < LT - 30) t = LT - 30;
      rows.push(
        html`<li>
          <span class="h">${heureTexte(t)}</span><span class="bg-resto ic2">R</span
          ><span>Déjeuner · ${lunch.n}<small>${via(Sm)} · jusqu'à ${heureTexte(t + LD)}</small></span>
        </li>`
      );
      marks.push({ x: lunch.x, y: lunch.y, t: 'R', c: '#e9dcff' });
      VST.push({
        kind: 'R',
        lab: 'Déjeuner · ' + lunch.n,
        h: heureTexte(t),
        sub: "jusqu'à " + heureTexte(t + LD),
        pts: [lunch.x, lunch.y]
      });
      t += LD;
      curN = [LN];
    } else {
      const x = T[it];
      const Sm = leg([x.top]);
      if (!Sm) {
        warn = `${x.p.n} ${raisonSansTrajet(G, curN, [x.top], t, maxr, demain)}.`;
        break;
      }
      n++;
      const o = neigeDe(x.p, t);
      const s = segmentPrincipal(x.p);
      rows.push(
        html`<li>
          <span class="h">${heureTexte(t)}</span><span class="k-${x.p.c} ic2">${n}</span
          ><span
            ><a href="#" data-act="show" data-id="${x.p.id}" class="inh fw600">${x.p.n}</a> ${etiquetteNeige(o)}<small
              >${via(Sm)} · descente ${Math.round(x.ski / 60)} min, ${x.p.dz} m D-</small
            ></span
          >
        </li>`
      );
      marks.push({ x: s[0], y: s[1], t: String(n) });
      segs.push(s);
      GST.push({ kind: 'p', lab: x.p.n, c: x.p.c, sec: x.ski, pts: [...s], id: x.p.id });
      VST.push({ kind: 'p', lab: `${n}. ${x.p.n}`, c: x.p.c, sec: x.ski, pts: [...s], id: x.p.id, h: heureTexte(t) });
      t += x.ski / 60;
      ski += x.p.pL;
      desc += x.p.dz;
      curN = [x.bot];
    }
  }
  if (!warn) {
    const Sm = leg(H);
    if (!Sm) {
      const w = raisonSansTrajet(G, curN, H, t, maxr, demain);
      warn = /cette heure/.test(w)
        ? 'Retour à la maison impossible avant la fermeture : retirez une piste ou partez plus tôt.'
        : 'La maison ' + w + '.';
    } else
      rows.push(
        html`<li>
          <span class="h">${heureTexte(t)}</span><span class="ic2 bg-head">⌂</span
          ><span>Arrivée à la maison<small>${via(Sm)}</small></span>
        </li>`
      );
  }
  if (!warn) VST.push({ kind: 'H', lab: 'Arrivée à la maison', h: heureTexte(t), pts: null });
  return { segs, marks, VST, GST, rows, t, n, ski, desc, nl, warn };
}
// Résultat de « Ma journée » : chiffres, déroulé heure par heure
function journeeHTML({ t, n, ski, desc, rows, warn }) {
  return html`<div class="res">
      <div class="big">Fin vers ${heureTexte(t)}</div>
      <div class="kv">
        <div><b>${n}</b>pistes</div>
        <div><b>${distanceTexte(ski)}</b>de ski</div>
        <div><b>${(desc / 1000).toFixed(1).replace('.', ',')} km</b>de dénivelé</div>
      </div>
    </div>
    ${warn ? html`<div class="warn">${warn}</div>` : ''}
    <ol class="tl">
      ${rows}
    </ol>
    <p class="small">
      Ordre calculé pour finir au plus
      tôt${JOURNEE.snow ? ' en skiant chaque piste au meilleur moment pour la neige' : ''}, déjeuner vers ${JOURNEE.lt}.
      Rythme ${REGLAGES.pace < 1 ? 'calme' : REGLAGES.pace > 1 ? 'rapide' : 'moyen'}, ${REGLAGES.wait} min d'attente par
      remontée.
    </p>
    <div class="row">
      <button class="btn f1" id="dShow">Voir sur la carte</button
      >${GPS_DISPONIBLE ? brut('<button class="btn acc f1" id="dGuide">Guider</button>') : ''}
    </div>`;
}
// numéro du dernier calcul lancé : un calcul plus ancien qui finit après lui n'écrit plus à l'écran
let seqJournee = 0;
export async function optimiserJournee() {
  const seq = ++seqJournee;
  const out = $('#dOut');
  if (!out) return; // planificateur retiré de Séjour
  enregistrerJournee();
  const L = JOURNEE.list.map(id => parId[id]).filter(Boolean);
  if (!L.length) {
    out.innerHTML = brut(
      '<div class="warn etat" role="alert"><b>Aucune piste dans votre journée</b><p>Ajoutez-en une dans « Pistes à faire », ou laissez l\'appli choisir selon le soleil et la neige.</p><button class="btn" data-tact="sugg">Me suggérer des pistes</button></div>'
    );
    return;
  }
  out.innerHTML = squelette("Calcul de l'ordre et des horaires…", 6);
  await new Promise(r => setTimeout(r, 30));
  const G = await reseauOuNul();
  if (seq !== seqJournee) return;
  if (!G) {
    reseauAbsent(out, optimiserJournee);
    return;
  }
  const S = noeudsDuLieu(G, JOURNEE.from, true);
  const H = noeudsDuLieu(G, 'home:');
  if (!S.length) {
    out.innerHTML = html`<div class="warn">
      Départ introuvable${JOURNEE.from === 'gps:' ? ' : activez la localisation.' : '.'}
    </div>`;
    return;
  }
  const maxr = Math.max(REGLAGES.lvl, ...L.map(p => Math.min(3, RANG_COULEUR[p.c])));
  const dep = enMinutes(JOURNEE.dep) || 540,
    demain = departDemain(dep);
  const T = L.map(p => {
    const s = segmentPrincipal(p);
    const pi = PISTES.indexOf(p);
    return {
      p,
      top: noeudSurPiste(G, pi, s[0], s[1]),
      bot: noeudSurPiste(G, pi, s[s.length - 2], s[s.length - 1]),
      ski: p.pL / ((VITESSES[p.c] * REGLAGES.pace) / 3.6)
    };
  });
  const lunch = JOURNEE.lunch ? trouverElement(JOURNEE.lunch) : null;
  const LN = lunch ? noeudProche(G, lunch.x, lunch.y) : null;
  const LT = enMinutes(JOURNEE.lt) || 750,
    LD = JOURNEE.ld;
  const tree = src => dijkstra(G, src, [], 660, maxr, { full: true, demain });
  const tS = tree(S),
    tB = T.map(t => tree([t.bot])),
    tL = LN !== null ? tree([LN]) : null;
  const from = o => (o === 'S' ? tS : o === 'L' ? tL : tB[o]);
  const dTo = (o, nodes) => Math.min(...nodes.map(n => from(o)[n]));
  const C = { G, S, H, T, LN, LT, LD, dep, maxr, lunch, dTo, demain };
  const P = deroulerJournee(C, ordreJournee(C));
  const { segs, marks, VST, GST, t, n, ski, desc, nl, warn } = P;
  RESULTAT_JOURNEE = { segs, marks, steps: VST, t, n, ski, desc, nl };
  // aucune piste possible : seulement l'explication (pas de « Fin vers 09:00 · 0 piste »)
  if (!n && warn) {
    RESULTAT_JOURNEE = null;
    out.innerHTML = html`<div class="warn">${warn}</div>`;
    return;
  }
  out.innerHTML = journeeHTML(P);
  if (GPS_DISPONIBLE)
    $('#dGuide').onclick = () => {
      $('#dShow').click();
      demarrerGuidage(GST, { eta: t });
    };
  $('#dShow').onclick = () =>
    afficherTrajet({
      title: 'Ma journée',
      sub: `${heureTexte(dep)} → ${heureTexte(t)} · ${n} piste${n > 1 ? 's' : ''} choisie${n > 1 ? 's' : ''} · ${distanceTexte(ski)} de ski · ${(desc / 1000).toFixed(1).replace('.', ',')} km D- · ${nl} remontée${nl > 1 ? 's' : ''}`,
      segs: RESULTAT_JOURNEE.segs,
      marks: RESULTAT_JOURNEE.marks,
      steps: RESULTAT_JOURNEE.steps
    });
}
let RESULTAT_JOURNEE = null;
export const enregistrerJournee = () => {
  if (!$('#dFrom')) return;
  JOURNEE.from = $('#dFrom').value;
  JOURNEE.dep = $('#dDep').value || '09:00';
  JOURNEE.lunch = $('#dLunch').value;
  JOURNEE.lt = $('#dLunchT').value || '12:30';
  JOURNEE.ld = +$('#dLunchD').value;
  JOURNEE.snow = $('#dSnow').checked;
  ecrire('tvi3.day', JOURNEE);
};
