/*
 * Écran « Aller à… » : calcul et affichage du trajet trouvé, avec ses variantes et avertissements.
 */
import { CN, DEP_MAX, depDefault, LVN, OPEN } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, dur, fmt, GEO, html, km, raw, toMin } from '../base/outils.js';
import { save } from '../base/stockage.js';
import { nowMin } from '../base/temps.js';
import { ME, ST } from '../etat.js';
import { startGuide } from '../gps/guidage.js';
import { gpsStart } from '../gps/suivi.js';
import { dijkstra, graphOr, NOGR, placeNodes, retLvl } from './calcul.js';
import { summarize } from './etapes.js';
import { depRefresh } from './lieux.js';
import { whyNot } from './navettes.js';
import { clearRoute, setLastRoute, showRoute } from './trace.js';
// opt.ski : trajet à skis demandé depuis le résultat (bouton « Voir le trajet à skis »)
// Départ et arrivée choisis, en nœuds du réseau ; null (et l'explication affichée) s'ils ne conviennent pas
function routeEnds(G, out) {
  const fv = $('#rFrom').value,
    tv = $('#rTo').value;
  if (!ME && (fv === 'gps:' || tv === 'gps:')) {
    out.innerHTML = raw(
      '<div class="warn">Position GPS pas encore trouvée : touchez le bouton de localisation sur la carte, puis réessayez.</div>'
    );
    if (GEO) gpsStart();
    return null;
  }
  const src = placeNodes(G, fv),
    dst = placeNodes(G, tv);
  if (!src.length || !dst.length) {
    out.innerHTML = html`<div class="warn">
      ${tv ? 'Choisissez un départ et une arrivée.' : 'Choisissez où vous allez dans « À ».'}
    </div>`;
    return null;
  }
  if (/^(v|o|lt|lb|m|home):/.test(tv)) save('tvi3.rto', tv); // proposée au prochain lancement
  if (src.some(s => dst.includes(s))) {
    out.innerHTML = raw('<div class="warn">Vous y êtes déjà.</div>');
    return null;
  }
  return { src, dst };
}
// Le trajet à skis, proposé à côté du plus rapide quand celui-ci prend la navette ou le train
function routeAlt(G, R, S, src, dst, dep, lvl, ski) {
  // Le plus rapide est parfois tout en navette ou en train, même en pleine journée de ski : on montre aussi
  // le trajet à skis, que la plupart des skieurs préfèrent, avec son temps, pour choisir en connaissance de cause.
  if (ski)
    return html`<div class="alt">
      <span>Trajet à skis, sans navette ni train.</span><button class="btn ghost" id="rFast">Le plus rapide</button>
    </div>`;
  else if (!ST.nobus && !S.ski && R.path.some(j => G.ty[j] === 4 || G.ty[j] === 6)) {
    const R2 = dijkstra(G, src, dst, dep, lvl, { noBus: true });
    if (R2)
      return html`<div class="alt">
        <span>À skis : <b>${dur(R2.t)}</b> · arrivée ${fmt(dep + R2.t / 60)}</span
        ><button class="btn ghost" id="rSki">Voir le trajet à skis</button>
      </div>`;
  }
  return '';
}
// Avertissement si le retour vers la maison depuis l'arrivée dépasse le niveau choisi
function routeWarn(G, dst, lvl) {
  const rl = $('#rTo').value === 'home:' ? 1 : Math.min(...dst.map(n => retLvl(G, n)));
  return rl > lvl
    ? html`<div class="warn">
        ${rl > 3 ? "Depuis l'arrivée, aucune piste ne ramène à la maison : prévoyez de redescendre en remontée." : "Attention : depuis l'arrivée, le retour vers la maison demande le niveau " + LVN[rl] + '.'}
      </div>`
    : '';
}
// Résultat du calcul : durée, chiffres, étapes
function routeHTML(G, R, S, src, dst, dep, lvl, ski) {
  const ico = s =>
    s.kind === 'l'
      ? html`<span class="ic2 bg-head">${s.up ? '↑' : '↓'}</span>`
      : s.kind === 'bus'
        ? raw('<span class="bg-bus ic2">Bus</span>')
        : html`<span class="k-${s.c} ic2">${CN[s.c][0]}</span>`;
  // départ affiché quand ce n'est pas « maintenant » (le soir, le calcul part à 9:00 : sans cela on lisait
  // « arrivée 09:48 » sans comprendre)
  const later =
    Math.abs(dep - nowMin()) > 15
      ? html`<div class="small resn0">
          Départ à ${fmt(dep)}${dep < nowMin() - 15 && nowMin() > DEP_MAX ? ' (demain matin)' : ''}
        </div>`
      : '';
  return html`<div class="res">
      ${later}
      <div class="big">${dur(R.t)} · arrivée ${fmt(dep + R.t / 60)}</div>
      ${
        S.ski || S.lifts
          ? html`<div class="kv">
              <div><b>${km(S.ski)}</b>de pistes</div>
              <div><b>${Math.round(S.desc)} m</b>descendus</div>
              <div><b>${S.lifts}</b>remontée${S.lifts > 1 ? 's' : ''}</div>
            </div>`
          : raw('<div class="small resn">Sans piste ni remontée : trajet en navette et à pied.</div>')
      }
    </div>
    ${routeAlt(G, R, S, src, dst, dep, lvl, ski)}${routeWarn(G, dst, lvl)}
    <ol class="steps">
      ${S.steps.map(s => html`<li>${ico(s)}<span>${s.id ? html`<a class="inh" href="#" data-act="show" data-id="${s.id}">${s.lab}</a>` : s.lab}</span><span class="t">${Math.max(1, Math.round(s.sec / 60))} min</span></li>`)}
    </ol>
    <p class="small">
      Rythme ${ST.pace < 1 ? 'calme' : ST.pace > 1 ? 'rapide' : 'moyen'}, ${ST.wait} min d'attente par remontée.
      Suggestion calculée sur les tracés OSM : vérifiez les panneaux et les ouvertures.
    </p>
    <div class="row">
      <button class="btn f1" id="rShow">Voir sur la carte</button
      >${GEO ? raw('<button class="btn acc f1" id="rGuide">Guider</button>') : ''}
    </div>`;
}
export async function routeNow(opt) {
  const ski = !!(opt && opt.ski === true);
  const out = $('#rOut');
  out.innerHTML = raw('<p class="small">Calcul…</p>');
  const G = await graphOr();
  if (!G) {
    out.innerHTML = NOGR;
    return;
  }
  depRefresh();
  const E = routeEnds(G, out);
  if (!E) return;
  const { src, dst } = E;
  const dep = toMin($('#rDep').value) ?? depDefault(),
    lvl = ST.lvl;
  // calcul « à skis » ponctuel : comme la case « Sans navette ni train », sans toucher au réglage enregistré
  const R = dijkstra(G, src, dst, dep, lvl, ski ? { noBus: true } : {});
  if (!R) {
    const r2 = dijkstra(G, src, dst, OPEN, lvl);
    out.innerHTML = html`<div class="warn">
      ${r2 ? 'Aucun trajet possible en partant à ' + fmt(dep) + ' : les remontées nécessaires seront fermées. Essayez plus tôt.' : "L'arrivée " + whyNot(G, src, dst, dep, lvl) + '.'}
    </div>`;
    clearRoute();
    signaler('heure-limite');
    return;
  }
  const S = summarize(G, R);
  setLastRoute({ G, R, S, dst, maxr: lvl, ski });
  out.innerHTML = routeHTML(G, R, S, src, dst, dep, lvl, ski);
  $('#rShow').onclick = () => showRoute();
  if ($('#rSki')) $('#rSki').onclick = () => routeNow({ ski: true });
  if ($('#rFast')) $('#rFast').onclick = () => routeNow();
  if (GEO)
    $('#rGuide').onclick = () => {
      showRoute();
      startGuide(S.steps, { dst, maxr: lvl, eta: dep + R.t / 60, ski });
    };
  signaler('heure-limite');
}
ecouter('trajet', routeNow);
