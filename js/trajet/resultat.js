// @ts-check
/*
 * Écran « Aller à… » : calcul et affichage du trajet trouvé, avec ses variantes et avertissements.
 */
import { departParDefaut, NOM_COULEUR, NOM_NIVEAU, OUVERTURE } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import {
  $,
  annoncer,
  brut,
  distanceTexte,
  dureeTexte,
  enMinutes,
  GPS_DISPONIBLE,
  heureTexte,
  html,
  squelette
} from '../base/outils.js';
import { minutesMaintenant } from '../base/temps.js';
import { MA_POSITION, REGLAGES, trouverElement } from '../etat.js';
import { demarrerGuidage } from '../gps/guidage.js';
import { nomRythme } from '../gps/rythme.js';
import { demarrerGps } from '../gps/suivi.js';
import { positionFiable } from '../logique/gps.js';
import { departDemain, dijkstra, niveauRetour, noeudsDuLieu, reseauAbsent, reseauOuNul } from './calcul.js';
import { resumerTrajet } from './etapes.js';
import { actualiserDepart, changerDepart, erreurArrivee, garderArrivee } from './lieux.js';
import { encoreEnHautHTML } from './encore-en-haut.js';
import { memeEndroit } from '../logique/marche.js';
import { estSoir, horairesNavettes, minutesSoir, optionsSoir, remonteesFermees } from './horaires.js';
import { affluenceHTML, brancherPlanB, margeCourteHTML, margeEtape, margesAffichees, planBHTML } from './plan-b.js';
import { raisonSansTrajet } from './navettes.js';
import { evitesHTML, goutChoisi, preferenceHTML, trajetChoisi, trajetSansEvites } from './preferences.js';
import { changerDernierTrajet, effacerTrajet, montrerTrajet } from './trace.js';
import { marqueEtape, ouverturesTrajetHTML, secoursSansTrajet } from '../ouvertures/trajet-ouvertures.js';
const HORAIRES_STATIONS = html`Horaires :
  <a href="https://www.tignes.net/guide-station/mobilite/se-deplacer" target="_blank" rel="noopener">Tignes</a>,
  <a
    href="https://www.valdisere.com/guide-du-village/circuler-sur-place/navettes-gratuites/"
    target="_blank"
    rel="noopener"
    >Val d’Isère</a
  >.`;
// opt.ski : trajet à skis demandé depuis le résultat (bouton « Voir le trajet à skis »)
// Départ et arrivée choisis, en nœuds du réseau ; null (et l'explication affichée) s'ils ne conviennent pas
/** @typedef {import('./etapes.js').Reseau} Reseau */
/** @typedef {import('./etapes.js').Trajet} Trajet */
/** @typedef {import('./etapes.js').Etape} Etape */
/** Variante demandée : à skis, avec navettes et train ; rapide : sans la préférence ; repli : revenir au trajet normal si elle n'existe plus. @typedef {{ ski?: boolean, bus?: boolean, soir?: boolean, repli?: boolean, niveau?: number, rapide?: boolean }} Variante */
/** @type {(G: Reseau, out: HTMLElement) => { src: number[], dst: number[] } | null} */
function extremitesTrajet(G, out) {
  const fv = $('#rFrom').value,
    tv = $('#rTo').value;
  if (!MA_POSITION && (fv === 'gps:' || tv === 'gps:')) {
    out.innerHTML = brut(
      '<div class="warn">Position GPS pas encore trouvée : touchez le bouton de localisation sur la carte, puis réessayez.</div>'
    );
    if (GPS_DISPONIBLE) demarrerGps();
    return null;
  }
  if (!positionFiable(MA_POSITION) && (fv === 'gps:' || tv === 'gps:')) {
    out.innerHTML = html`<div class="warn" role="alert">
      Position GPS trop imprécise (± ${distanceTexte(MA_POSITION.acc)}) pour calculer un trajet : choisissez un village
      ou une remontée, ou réessayez à découvert.
    </div>`;
    return null;
  }
  const src = noeudsDuLieu(G, fv, true),
    dst = noeudsDuLieu(G, tv);
  // champ oublié : le message est sous le champ « À », et le focus y va
  if (!tv) {
    out.innerHTML = '';
    erreurArrivee('Choisissez où vous allez, dans la liste ou avec la loupe.');
    $('#rTo').focus();
    return null;
  }
  const loin = !src.length ? fv : !dst.length ? tv : '',
    lieu = /^[om]:/.test(loin) ? trouverElement(loin.slice(2)) : null;
  if (loin && (lieu || /^(xy|gps):/.test(loin))) {
    out.innerHTML = html`<div class="warn" role="alert">
      ${lieu?.n ? html`<b>${lieu.n}</b>` : loin === 'gps:' ? 'Votre position' : 'Ce point'} est trop loin des pistes,
      des remontées et des navettes : l’appli ne connaît pas de chemin jusque-là.
      ${lieu && html`<button type="button" class="lnk" data-act="show" data-id="${lieu.id}">Voir sur la carte</button>`}
    </div>`;
    return null;
  }
  if (!src.length || !dst.length) {
    out.innerHTML = html`<div class="warn" role="alert">Choisissez un départ et une arrivée.</div>`;
    return null;
  }
  if (/^(v|o|lt|lb|m|home):/.test(tv)) garderArrivee(tv);
  if (memeEndroit(src, dst)) {
    out.innerHTML = brut(
      '<div class="warn" role="alert">Le départ et l\'arrivée sont au même endroit : changez l\'un des deux.</div>'
    );
    return null;
  }
  return { src, dst };
}
// Le trajet à skis, proposé à côté du plus rapide quand celui-ci prend la navette ou le train
/** @type {(G: Reseau, R: Trajet, S: import('./etapes.js').Resume, src: number[], dst: number[], dep: number, lvl: number, ski: boolean) => any} */
function autreTrajet(G, R, S, src, dst, dep, lvl, ski) {
  if (variante.opt?.soir) return ''; // le soir, pas de trajet à skis en remplacement
  // Le plus rapide est parfois tout en navette ou en train, même en pleine journée de ski : on montre aussi
  // le trajet à skis, que la plupart des skieurs préfèrent, avec son temps, pour choisir en connaissance de cause.
  if (ski)
    return html`<div class="alt">
      <span>${REGLAGES.mode === 'ski' ? 'Trajet à skis, sans navette ni train.' : 'Trajet sans navette ni train.'}</span
      ><button class="btn ghost" id="rFast">Le plus rapide</button>
    </div>`;
  else if (!REGLAGES.nobus && !S.ski && R.path.some(j => G.ty[j] === 4 || G.ty[j] === 6)) {
    const R2 = trajetSansEvites(G, src, dst, dep, lvl, { noBus: true, demain: departDemain(dep) });
    if (R2)
      return html`<div class="alt">
        <span
          >${REGLAGES.mode === 'ski' ? 'À skis' : 'Sans navette'} : <b>${dureeTexte(R2.t)}</b> · arrivée
          ${heureTexte(dep + R2.t / 60)}</span
        ><button class="btn ghost" id="rSki">
          ${REGLAGES.mode === 'ski' ? 'Voir le trajet à skis' : 'Voir ce trajet'}
        </button>
      </div>`;
  }
  return '';
}
// Avertissement si le retour vers la maison depuis l'arrivée dépasse le niveau choisi
/** @type {(G: Reseau, dst: number[], lvl: number, demain: boolean) => any} */
function avertissementTrajet(G, dst, lvl, demain) {
  const rl = $('#rTo').value === 'home:' ? 1 : Math.min(...dst.map(n => niveauRetour(G, n, demain)));
  return rl > lvl
    ? html`<div class="warn">
        ${rl > 3 && REGLAGES.mode !== 'ski' ? "Depuis l'arrivée, aucune remontée permise dans ce mode ne ramène à la maison." : rl > 3 ? "Depuis l'arrivée, aucune piste ne ramène à la maison : prévoyez de redescendre en remontée." : "Attention : depuis l'arrivée, le retour vers la maison demande le niveau " + NOM_NIVEAU[rl] + '.'}
      </div>`
    : '';
}
const depuisGps = () => $('#rFrom').value === 'gps:';
const optionsCeSoir = (/** @type {Reseau} */ G) => optionsSoir(G, depuisGps());
// Le soir, le trajet proposé part demain à 9 h : si l'on est du mauvais côté, dire d'abord comment rentrer maintenant
/** @type {(G: Reseau, src: number[], dst: number[], lvl: number, enHaut: any) => any} */
function ceSoirHTML(G, src, dst, lvl, enHaut) {
  const m = minutesSoir(),
    R = dijkstra(G, src, dst, m, lvl, optionsCeSoir(G)),
    matin = m < OUVERTURE;
  // le matin, seulement si l'on arrive avant les premières remontées
  if (matin && !(R && m + R.t / 60 <= OUVERTURE)) return '';
  if (enHaut && !String(enHaut).includes('data-niveau')) return enHaut; // coincé : les secours, pas un taxi
  return R
    ? html`<div class="alt">
        <span
          >Partir ${m < 1440 && !matin ? 'ce soir' : 'maintenant'} : <b>${dureeTexte(R.t)}</b> · arrivée
          ${heureTexte(m + R.t / 60)}</span
        ><button class="btn acc" id="rSoir">Voir ce trajet</button>
      </div>`
    : html`${depuisGps() ? encoreEnHautHTML(G) : ''}
        <p class="small">
          <b>${m < 1440 ? 'Ce soir' : 'Cette nuit'}</b> : l’appli ne connaît plus de navette ni de train pour ce trajet.
          Demandez les navettes de nuit ou un taxi à votre hébergement ou à l’office de tourisme. ${HORAIRES_STATIONS}
        </p>`;
}
// Résultat du calcul : durée, chiffres, étapes
/** @type {(G: Reseau, R: Trajet, S: import('./etapes.js').Resume, src: number[], dst: number[], dep: number, lvl: number, ski: boolean, opt: import('./calcul.js').OptionsTrajet) => any} */
function trajetHTML(G, R, S, src, dst, dep, lvl, ski, opt) {
  /** @type {(s: Etape) => any} */
  const ico = s => {
    if (s.kind === 'l') return html`<span class="ic2 bg-head">${s.up ? '↑' : '↓'}</span>`;
    if (s.kind === 'bus') return brut('<span class="bg-bus ic2">Bus</span>');
    if (s.kind === 'w') return brut('<span class="bg-bus ic2" aria-label="À pied">⟶</span>');
    return html`<span class="k-${s.c} ic2">${NOM_COULEUR[s.c][0]}</span>`;
  };
  // départ affiché quand ce n'est pas « maintenant » (le soir, le calcul part à 9:00 : sans cela on lisait
  // « arrivée 09:48 » sans comprendre)
  const demain = departDemain(dep),
    marges = margesAffichees(G, R);
  const later =
    Math.abs((dep % 1440) - minutesMaintenant()) > 15
      ? html`<div class="small resn0">Départ à ${heureTexte(dep)}${demain ? ' (demain matin)' : ''}</div>`
      : '';
  return html`<div class="res">
      ${later}
      <div class="big">${dureeTexte(R.t)} · arrivée ${heureTexte(dep + R.t / 60)}</div>
      ${
        S.ski
          ? html`<div class="kv">
              <div><b>${distanceTexte(S.ski)}</b>de pistes</div>
              <div><b>${Math.round(S.desc)} m</b>descendus</div>
              <div><b>${S.lifts}</b>remontée${S.lifts > 1 ? 's' : ''}</div>
            </div>`
          : S.lifts
            ? html`<div class="kv">
                <div><b>${S.lifts}</b>remontée${S.lifts > 1 ? 's' : ''}</div>
              </div>`
            : html`<div class="small resn">
                ${S.steps.some(s => s.kind === 'bus') ? 'Sans piste ni remontée : trajet en navette et à pied.' : 'Tout à pied dans le village. Durée estimée : l’appli ne connaît pas les rues.'}
              </div>`
      }
    </div>
    ${demain ? (S.lifts ? html`<div class="ouvt">Demain : heures habituelles, remontées à vérifier le matin</div>` : '') : ouverturesTrajetHTML(G, R, src, dst, dep, lvl, opt)}
    ${margeCourteHTML(marges, dep)}${affluenceHTML(R, marges)}
    ${preferenceHTML(G, R, opt.gout === 'rapide' ? null : trajetSansEvites(G, src, dst, dep, lvl, { ...opt, gout: 'rapide' }), opt.gout ?? 'rapide')}${autreTrajet(G, R, S, src, dst, dep, lvl, ski)}${avertissementTrajet(G, [R.fin ?? dst[0]], lvl, demain)}
    <ol class="steps">
      ${S.steps.map(s => html`<li>${ico(s)}<span>${s.id ? html`<button type="button" class="inh" data-act="show" data-id="${s.id}">${s.lab}</button>` : s.lab}${marqueEtape(s)}${margeEtape(marges, s)}</span><span class="t">${s.sec >= 3600 ? dureeTexte(s.sec) : Math.max(1, Math.round(s.sec / 60)) + ' min'}</span></li>`)}
    </ol>
    ${planBHTML(marges)}${evitesHTML(S.steps)}
    ${S.steps.some(s => (s.attente ?? 0) >= 45) ? html`<div class="warn"><b>Longue attente</b> à l’arrêt : pas de navette connue plus tôt.</div>` : ''}
    ${S.steps.some(s => s.depart) ? html`<div class="warn">Navettes à l’heure prévue par les stations : la neige peut les retarder. ${HORAIRES_STATIONS}</div>` : ''}
    ${
      S.ski || S.lifts
        ? html`<p class="small">
            Rythme ${nomRythme()}, ${REGLAGES.wait} min d'attente par remontée. Suggestion calculée sur les tracés OSM :
            vérifiez les panneaux et les ouvertures.
          </p>`
        : ''
    }
    <div class="row">
      <button class="btn f1" id="rShow">Voir sur la carte</button
      >${GPS_DISPONIBLE ? brut('<button class="btn acc f1" id="rGuide">Guider</button>') : ''}
    </div>`;
}
// numéro du dernier calcul lancé : un calcul plus ancien qui finit après lui n'écrit plus à l'écran
let seqCalcul = 0;
// variante affichée (à skis, ou avec navette) et ce qui la rend valable : un recalcul automatique la garde
/** @type {{ cle: string, opt: Variante | null }} */
let variante = { cle: '', opt: null };
const cleVariante = () => [$('#rFrom').value, $('#rTo').value, REGLAGES.nobus, REGLAGES.mode].join('|');
/** @type {(ski: boolean, bus: boolean) => import('./calcul.js').OptionsTrajet} */
function optionsVariante(ski, bus) {
  if (ski) return { noBus: true };
  return bus ? { noBus: false } : {};
}
// renvoie true si un trajet est affiché (sinon, dernierTrajet est encore celui d'avant)
/** @type {(opt?: Variante) => Promise<boolean | undefined>} */
export async function calculerTrajet(opt) {
  const seq = ++seqCalcul;
  const ski = !!(opt && opt.ski === true),
    // « Voir ce trajet » de la carte de secours (remontées fermées) : navettes et train permis cette fois
    soir = !!(opt && opt.soir === true),
    bus = !ski && !!(opt && opt.bus === true);
  const rapide = !!opt?.rapide;
  variante = {
    cle: cleVariante(),
    opt: opt && (ski || bus || soir || rapide) ? { ski, bus, soir, niveau: opt.niveau, rapide } : null
  };
  const out = $('#rOut');
  erreurArrivee('');
  out.innerHTML = squelette('Calcul…', 4);
  const G = await reseauOuNul();
  if (seq !== seqCalcul) return;
  if (!G) {
    reseauAbsent(out, () => calculerTrajet(opt));
    return;
  }
  if (soir) changerDepart(minutesMaintenant(), true);
  else actualiserDepart();
  const E = extremitesTrajet(G, out);
  if (!E) return;
  const { src, dst } = E;
  const dep = soir ? minutesSoir() : (enMinutes($('#rDep').value) ?? departParDefaut()),
    lvl = opt?.niveau || REGLAGES.lvl;
  // calcul « à skis » ponctuel : comme la case « Sans navette ni train », sans toucher au réglage enregistré
  const demain = departDemain(dep),
    // remontées fermées, du soir au matin : le trajet part à l'ouverture, on propose d'abord de partir maintenant
    aussiCeSoir = !soir && (demain || minutesMaintenant() < Math.min(OUVERTURE, dep - 15)),
    /** @type {import('./calcul.js').OptionsTrajet} */
    optCalcul = soir
      ? { ...optionsCeSoir(G), gout: 'rapide' }
      : {
          navettes: horairesNavettes(G, dep, demain),
          ...optionsVariante(ski, bus),
          demain,
          gout: rapide ? 'rapide' : goutChoisi()
        };
  // encore en montagne, et plus de trajet ce soir : comment descendre, pas un trajet pour demain matin
  if (aussiCeSoir && estSoir() && depuisGps() && !dijkstra(G, src, dst, minutesSoir(), lvl, optionsCeSoir(G))) {
    const enHaut = encoreEnHautHTML(G);
    if (enHaut) {
      out.innerHTML = html`${ceSoirHTML(G, src, dst, lvl, enHaut)}`;
      effacerTrajet();
      signaler('heure-limite');
      return;
    }
  }
  const R = trajetChoisi(G, src, dst, dep, lvl, optCalcul);
  // tout à pied : pas besoin d'attendre les remontées
  if (R && !R.path.length && aussiCeSoir) return calculerTrajet({ soir: true });
  // recalcul automatique : la variante gardée n'existe plus, le trajet normal la remplace
  if (!R && opt && opt.repli) {
    if (soir) changerDepart(departParDefaut());
    return calculerTrajet();
  }
  if (!R) {
    const r2 = dijkstra(G, src, dst, OUVERTURE, lvl, { demain });
    $('#rOpt').open = true; // l'heure, le niveau et les navettes débloquent le plus souvent
    out.innerHTML = html` <div class="warn" role="alert">
        ${r2 ? 'Aucun trajet possible en partant à ' + heureTexte(dep) + ' : les remontées nécessaires seront fermées. Essayez plus tôt.' : "L'arrivée " + raisonSansTrajet(G, src, dst, dep, lvl, demain) + '.'}
      </div>
      ${aussiCeSoir ? ceSoirHTML(G, src, dst, lvl, '') : secoursSansTrajet(G, src, dst, dep, lvl)}`;
    brancherSoir();
    effacerTrajet();
    signaler('heure-limite');
    return;
  }
  const S = resumerTrajet(G, R);
  changerDernierTrajet({ G, R, S, dst, maxr: lvl, ski });
  out.innerHTML = html`${aussiCeSoir ? ceSoirHTML(G, src, dst, lvl, '') : ''}${trajetHTML(G, R, S, src, dst, dep, lvl, ski, optCalcul)}`;
  brancherSoir();
  brancherPlanB(G, R, margesAffichees(G, R), dst, lvl, optCalcul);
  annoncer(`Trajet trouvé : ${dureeTexte(R.t)}, arrivée à ${heureTexte(dep + R.t / 60)}.`);
  $('#rShow').onclick = () => montrerTrajet();
  if ($('#rSki')) $('#rSki').onclick = () => calculerTrajet({ ski: true });
  if ($('#rFast')) $('#rFast').onclick = () => calculerTrajet();
  if ($('#rRapide')) $('#rRapide').onclick = () => calculerTrajet({ ski, bus, rapide: true });
  if (GPS_DISPONIBLE)
    $('#rGuide').onclick = () => {
      montrerTrajet();
      demarrerGuidage(S.steps, { dst, maxr: lvl, eta: dep + R.t / 60, ski, gout: optCalcul.gout });
    };
  signaler('heure-limite');
  return true;
}
// « Voir ce trajet » du soir : départ maintenant
function brancherSoir() {
  if (!$('#rSoir')) return;
  $('#rSoir').onclick = () => calculerTrajet({ soir: true });
}
// Rentrer, ou aller au rendez-vous du jour : le soir, partir maintenant en navette plutôt que demain à 9 h (repli : le
// trajet normal s'il n'y a plus rien ce soir)
// depuis « Le plus proche », même chose avant l'ouverture
export const calculerTrajetMaintenant = () =>
  calculerTrajet(remonteesFermees() ? { soir: true, repli: true } : undefined);
export const calculerTrajetProche = () => calculerTrajet(estSoir() ? { soir: true, repli: true } : undefined);
ecouter('trajet', calculerTrajet);
// départ, arrivée, option ou remontées changés : le résultat affiché suit, au lieu de garder l'ancien trajet à l'écran.
// Entre les mêmes lieux, la variante choisie reste : signaler une remontée fermée remplaçait le trajet à skis.
ecouter('trajet-change', () => {
  if (!$('#rOut .res')) return;
  calculerTrajet(variante.opt && variante.cle === cleVariante() ? { ...variante.opt, repli: true } : undefined);
});
// carte de secours (js/ouvertures/trajet-ouvertures.js) : trajet avec navette ou train, ou écran SOS
// Résultat du trajet : clic sur les variantes (posé une fois par initialiserResultat(), appelée par js/main.js)
export function initialiserResultat() {
  $('#rOut').addEventListener('click', (/** @type {any} */ e) => {
    const b = e.target.closest('[data-ouvtr]');
    if (!b) return;
    if (b.dataset.ouvtr === 'bus') calculerTrajet({ bus: true });
    else $('#sosBtn').click();
  });
}
