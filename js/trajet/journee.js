// @ts-check
/*
 * « Ma journée » : départ, étapes dans l'ordre (temps sur place, heure voulue), retour à la maison. Chaque tronçon suit
 * la préférence et les pistes évitées ; l'appli dit s'il faut partir plus tôt pour rentrer. Gardée dans tvi3.journee.
 */
import { ecouter } from '../base/evenements.js';
import {
  $,
  avertir,
  distanceTexte,
  dureeTexte,
  enMinutes,
  faireDefilerVers,
  GPS_DISPONIBLE,
  heureTexte,
  html
} from '../base/outils.js';
import { VILLAGES } from '../base/plan-officiel.js';
import { minutesMaintenant } from '../base/temps.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { bandeauAnnuler } from '../ouvertures/interface.js';
import { signatureOuvertures } from '../ouvertures/etat-ouvertures.js';
import { MA_POSITION, REGLAGES, trouverElement } from '../etat.js';
import { demarrerGuidage } from '../gps/guidage.js';
import { departDemain, dernierDepart, noeudsDuLieu, reseauAbsent, reseauOuNul } from './calcul.js';
import { resumerTrajet } from './etapes.js';
import { estSoir, remonteesFermees } from './horaires.js';
import {
  commencee,
  envoyerJournee,
  ETAPES_MAX,
  initialiserJourneeRecue,
  lireJournee,
  modifierJournee
} from './journee-donnees.js';
import { avecDescentes, calculer, meilleurOrdre } from './journee-calcul.js';
import { idsEvites } from './preferences.js';
import { afficherTrajet, changerDernierTrajet, coordonneesTrajet } from './trace.js';
/** @typedef {import('../logique/journee.js').EtapeJournee} EtapeJournee */
/** @typedef {import('../logique/reseau.js').Reseau} Reseau */
/** @typedef {import('../logique/itineraire.js').Trajet} Trajet */
/** @typedef {import('../logique/journee.js').Troncon<Trajet>} Troncon */
/** @typedef {import('./journee-donnees.js').Journee} Journee */
const DEJEUNER = 750, // 12 h 30, proposé pour le premier restaurant ajouté
  PAUSES = [0, 15, 30, 45, 60, 75, 90, 120, 180, 240],
  MARGE = 20; // minutes avant l'heure limite : en dessous, on prévient
/** Heure à laquelle quitter un lieu, au plus tard, pour aller à un autre ; null : pas de limite ou pas de chemin. @type {(G: Reseau, de: string, a: string) => number | null} */
function limite(G, de, a) {
  const L = dernierDepart(G, noeudsDuLieu(G, de, true), noeudsDuLieu(G, a), REGLAGES.lvl);
  return L && !L.free ? (L.ski ?? L.bus) : null;
}
/** @type {Troncon[]} */
let troncons = [];
/** @type {Reseau | null} */
let reseauJournee = null;
const nomLieu = (/** @type {string} */ v) => (v === 'gps:' ? 'Ma position' : v === 'home:' ? 'Maison' : '');
/** @type {(t: Troncon, i: number) => string} */
const nomDepart = (t, i) => (i ? troncons[i - 1].a.n : nomLieu(t.de) || lireJournee().deNom);
/** Un tronçon : horaires, chiffres, et ce qui ne va pas. @type {(G: Reseau, t: Troncon, i: number) => any} */
function tronconHTML(G, t, i) {
  if (!t.R) {
    const l = noeudsDuLieu(G, t.de, true).length ? limite(G, t.de, t.a.v) : null;
    return html`<div class="warn" role="alert">
      <b>Pas de trajet vers ${t.a.v === 'home:' ? 'la maison' : t.a.n}</b> en partant à
      ${heureTexte(t.dep)}${l !== null && l < t.dep ? html` : partez avant <b>${heureTexte(l)}</b>` : ', à ce niveau'}.
      Raccourcissez une pause ou retirez une étape.
    </div>`;
  }
  const S = resumerTrajet(G, t.R),
    chiffres = [
      t.a.v.startsWith('pb:') && 'Descente de la piste',
      dureeTexte(t.R.t),
      S.lifts && `${S.lifts} remontée${S.lifts > 1 ? 's' : ''}`,
      S.ski && `${distanceTexte(S.ski)} de pistes`
    ].filter(Boolean);
  return html`<div class="jtr">
    <span
      ><b>${heureTexte(t.dep)} → ${heureTexte(t.arr)}</b
      ><small>${chiffres.join(' · ')}</small
      >${t.libre >= 10 ? html`<small>En avance de ${dureeTexte(t.libre * 60)} : du temps pour skier avant.</small>` : ''}${t.retard >= 1 ? html`<small class="jtard">⚠ ${dureeTexte(t.retard * 60)} de retard sur ${heureTexte(/** @type {number} */ (t.a.h))}</small>` : ''}</span
    >${S.steps.length ? html`<button type="button" class="btn ghost sm" data-jvoir="${i}" aria-label="Voir le trajet ${nomDepart(t, i)} vers ${t.a.n}">Voir</button>${MA_POSITION && !departDemain(troncons[0].dep) ? html`<button type="button" class="btn ghost sm" data-jguide="${i}" aria-label="Guider de ${nomDepart(t, i)} vers ${t.a.n}">Guider</button>` : ''}` : ''}
  </div>`;
}
/** Bilan : heure de retour, et marge avant l'heure limite. @type {(G: Reseau, j: Journee) => any} */
function bilanHTML(G, j) {
  const fin = troncons[troncons.length - 1];
  if (!fin?.R || !commencee(j)) return '';
  const l = limite(G, fin.de, 'home:'),
    marge = l === null ? Infinity : l - fin.dep,
    demain = departDemain(j.dep) ? 'Demain, r' : 'R';
  return html`<div class="${marge < MARGE ? 'warn' : 'ouvt ok'}" role="status">
      <b>${demain}etour à ${heureTexte(fin.arr)}.</b>
      ${l === null ? 'Le retour à skis reste possible ensuite.' : marge < MARGE ? `Marge courte : quittez ${nomDepart(fin, troncons.length - 1)} avant ${heureTexte(l)} au plus tard.` : `Au plus tard, quittez ${nomDepart(fin, troncons.length - 1)} à ${heureTexte(l)}.`}
    </div>
    <button type="button" class="btn acc w100 mt6" data-jvoir="tout">Voir la journée sur la carte</button>
    <p class="small">Heures estimées, d’après les fermetures habituelles : vérifiez les panneaux sur place.</p>`;
}
/** Ce dont dépend le calcul : pas de nouveau calcul à chaque signal si rien n'a changé (batterie). */
const cleCalcul = () =>
  JSON.stringify([
    lireJournee(),
    REGLAGES,
    idsEvites(),
    signatureOuvertures(),
    departDemain(lireJournee().dep),
    !!MA_POSITION
  ]);
let cleCalculee = '';
// numéro du dernier calcul : un plus ancien qui finit après n'écrit plus à l'écran
let seq = 0;
/** Calcule et affiche les heures, sans redessiner les champs (une saisie en cours serait perdue). */
/** @returns {Promise<void>} */
async function calculerJournee(fermee = false) {
  const n = ++seq,
    j = lireJournee();
  $('#jSum').textContent = j.etapes.length ? `${j.etapes.length} étape${j.etapes.length > 1 ? 's' : ''}` : '';
  if (!$('#jDet').open && !fermee) return;
  const zone = $('#jBilan');
  zone.innerHTML = '';
  if (!commencee(j)) return;
  const G = await reseauOuNul();
  if (n !== seq) return;
  if (!G) return void reseauAbsent(zone, () => calculerJournee());
  if (j.de === 'gps:' && !MA_POSITION) {
    zone.innerHTML = html`<div class="warn" role="alert">
      Position GPS pas encore trouvée : touchez le bouton de localisation sur la carte, ou partez de la maison.
    </div>`;
    return;
  }
  reseauJournee = G;
  cleCalculee = cleCalcul();
  troncons = calculer(G, j);
  // une piste donne deux tronçons (y aller, la descendre) : le second s'affiche avec elle
  /** @type {number[]} */
  const place = [];
  avecDescentes(j.etapes).forEach(e =>
    place.push(e.v.startsWith('pb:') ? place[place.length - 1] : (place.at(-1) ?? -1) + 1)
  );
  place.push(j.etapes.length);
  const zones = [...document.querySelectorAll('#jListe [data-jr]')];
  zones.forEach(
    (z, i) => (z.innerHTML = html`${troncons.map((t, k) => (place[k] === i ? tronconHTML(G, t, k) : ''))}`)
  );
  zone.innerHTML = html`${bilanHTML(G, j)}`;
  $('#jRecaler').hidden = !MA_POSITION || remonteesFermees();
}
/** Champs de la journée : départ et étapes. */
function dessinerJournee() {
  const j = lireJournee();
  // départ d'une étape déjà faite : proposé en plus de la maison et de la position
  const fait = $('#jDe').querySelector('[data-fait]');
  fait.hidden = fait.disabled = !j.deNom;
  fait.value = j.deNom ? j.de : '';
  fait.textContent = j.deNom;
  $('#jDe').value = j.de;
  $('#jDep').value = heureTexte(j.dep);
  $('#jListe').innerHTML = html`${j.etapes.map(
    (e, i) =>
      html`<li>
        <div data-jr="${i}"></div>
        <div class="jet">
          <b>${i + 1}. ${e.n}</b>
          <button
            type="button"
            class="tg"
            data-jact="haut"
            data-i="${i}"
            aria-label="Monter ${e.n}"
            ${i ? '' : 'disabled'}
          >
            ↑</button
          ><button type="button" class="tg" data-jact="x" data-i="${i}" aria-label="Retirer ${e.n}">✕</button>
        </div>
        <div class="jch">
          <label
            >Sur place<select data-jpause="${i}">
              ${PAUSES.map(p => html`<option value="${p}" ${p === e.pause ? 'selected' : ''}>${p ? dureeTexte(p * 60) : 'De passage'}</option>`)}
            </select></label
          ><label>Y être à<input type="time" data-jh="${i}" value="${e.h === null ? '' : heureTexte(e.h)}" /></label>
        </div>
      </li>`
  )}${
    commencee(j)
      ? html`<li>
          <div data-jr="${j.etapes.length}"></div>
          <div class="jet"><b>⌂ Maison</b></div>
        </li>`
      : ''
  }`;
  $('#jVide').hidden = commencee(j);
  for (const id of ['#jEffacer', '#jEnvoyer']) $(id).hidden = id === '#jEnvoyer' ? !j.etapes.length : !commencee(j);
  $('#jOrdre').hidden = j.etapes.length < 2;
  $('#jRecaler').hidden = true; // montré avec les heures, quand une position est connue
  $('#jAjout').disabled = j.etapes.length >= ETAPES_MAX;
  calculerJournee();
}
/** @type {(v: string, nom?: string) => void} */
function ajouterEtape(v, nom) {
  const n = nom || VILLAGES.find(x => 'v:' + x[0] === v)?.[1] || 'Étape',
    o = /^[om]:/.test(v) ? trouverElement(v.slice(2)) : null,
    resto = o?.t === 'resto';
  let plein = false;
  modifierJournee(j => {
    plein = j.etapes.length >= ETAPES_MAX;
    if (plein) return;
    const midi = resto && !j.etapes.some(e => e.h !== null);
    j.etapes.push({ v, n, pause: resto ? 60 : 0, h: midi ? DEJEUNER : null });
  });
  avertir(plein ? `${ETAPES_MAX} étapes au plus : retirez-en une d’abord` : `${n} : ajouté à votre journée`);
  $('#jDet').open = true;
  dessinerJournee();
}
/** quoi : numéro du tronçon, ou « tout ». @type {(quoi: string, guider?: boolean) => void} */
function voirTrajet(quoi, guider) {
  const G = reseauJournee;
  if (!G) return;
  const vus = quoi === 'tout' ? troncons : [troncons[+quoi]],
    parties = vus.flatMap(t => (t?.R ? [{ t, R: t.R, S: resumerTrajet(G, t.R) }] : []));
  if (!parties.length) return;
  const segs = parties.flatMap(({ R }) => coordonneesTrajet({ G, R }));
  if (quoi !== 'tout') {
    const [{ t, R, S }] = parties,
      dst = noeudsDuLieu(G, t.a.v);
    changerDernierTrajet({ G, R, S, dst, maxr: REGLAGES.lvl });
    afficherTrajet({
      title: `${nomDepart(t, +quoi)} → ${t.a.n}`,
      sub: `${dureeTexte(R.t)} · arrivée ${heureTexte(t.arr)}`,
      segs,
      steps: S.steps,
      num: true
    });
    if (guider)
      demarrerGuidage(S.steps, { dst, maxr: REGLAGES.lvl, eta: minutesMaintenant() + R.t / 60, etape: t.a.v });
    return;
  }
  const fin = parties[parties.length - 1].t;
  afficherTrajet({
    title: 'Ma journée',
    sub: `${heureTexte(parties[0].t.dep)} → ${heureTexte(fin.arr)}`,
    segs,
    steps: parties.flatMap(({ t, S }) => [
      ...S.steps,
      {
        kind: t.a.v === 'home:' ? 'H' : 'R',
        lab: t.a.n,
        h: heureTexte(t.arr),
        sub: t.a.pause ? dureeTexte(t.a.pause * 60) + ' sur place' : ''
      }
    ]),
    marks: parties.flatMap(({ t, S }, i) => {
      const p = S.steps[S.steps.length - 1]?.pts;
      return p?.length && t.a.v !== 'home:' && !t.a.v.startsWith('pb:')
        ? [
            {
              x: p[p.length - 2],
              y: p[p.length - 1],
              t: String(1 + parties.slice(0, i).filter(q => !q.t.a.v.startsWith('pb:')).length),
              c: '#0e4a5c',
              tc: '#fff'
            }
          ]
        : [];
    })
  });
}
/** « Meilleur ordre » : range les étapes, avec possibilité d'annuler. */
async function ranger() {
  const G = await reseauOuNul(),
    j = lireJournee();
  if (!G) return void reseauAbsent($('#jBilan'), () => calculerJournee());
  const r = meilleurOrdre(G, j);
  if (r === 'aucun')
    return avertir('Aucun ordre trouvé pour tout faire et rentrer : retirez une étape ou une pause', true);
  if (r === 'convient') return avertir('Pas de meilleur ordre : le vôtre convient');
  const avant = j.etapes;
  /** @type {(etapes: EtapeJournee[]) => void} */
  const poser = etapes => {
    modifierJournee(x => Object.assign(x, { etapes }));
    dessinerJournee();
  };
  poser(r.etapes);
  bandeauAnnuler(
    `Ordre changé : retour à ${heureTexte(r.retour)}${r.avant === null ? '' : ` au lieu de ${heureTexte(r.avant)}`}`,
    () => {
      // une étape ajoutée ou faite entre-temps n'est pas perdue
      if (JSON.stringify(lireJournee().etapes) === JSON.stringify(r.etapes)) poser(avant);
      else avertir('La journée a changé depuis : ordre gardé');
    }
  );
}
/** Guidage arrivé à une étape : elle est faite, et l'appli propose de guider vers la suivante. @type {(opt: import('../etat.js').OptionsGuidage) => Promise<void>} */
async function etapeAtteinte({ etape }) {
  if (!etape) return;
  if (etape === 'home:') {
    modifierJournee(j => Object.assign(j, { de: 'home:', deNom: '', etapes: [] }));
    dessinerJournee();
    return avertir('Journée terminée : vous êtes rentré');
  }
  let suite = troncons.findIndex(t => t.a.v === etape) + 1;
  // en haut d'une piste choisie, il reste à la descendre : l'étape n'est pas finie
  if (!etape.startsWith('pt:')) {
    let trouvee = false;
    modifierJournee(j => {
      const i = j.etapes.findIndex(e => e.v === etape || e.v === etape.replace('pb:', 'pt:')),
        e = j.etapes[i];
      if (!e) return;
      trouvee = true;
      const dep = Math.min(1439, Math.max(minutesMaintenant(), e.h ?? 0) + e.pause);
      Object.assign(j, { de: etape, deNom: e.n, dep, etapes: j.etapes.slice(i + 1) });
    });
    if (!trouvee) return;
    dessinerJournee();
    await calculerJournee(true);
    suite = 0;
  }
  const t = troncons[suite];
  if (!t?.R || estSoir()) return;
  bandeauAnnuler(`Ensuite : ${t.a.n}, départ ${heureTexte(t.dep)}`, () => voirTrajet(String(suite), true), {
    bouton: 'Guider',
    duree: 30000
  });
}
// nombre d'étapes et heures à jour (pas au lancement : les pistes ne sont pas encore chargées)
ecouter('ecran', pv => pv === 'vToday' && cleCalcul() !== cleCalculee && calculerJournee());
ecouter('guidage-arrive', etapeAtteinte);
export function ouvrirJournee() {
  $('#jDet').open = true;
  dessinerJournee();
  afficherEcran('vToday');
  faireDefilerVers($('#jDet'));
}
ecouter('journee-recue', ouvrirJournee);
function recaler() {
  modifierJournee(j => Object.assign(j, { de: 'gps:', deNom: '', dep: minutesMaintenant() }));
  dessinerJournee();
}
/** Guide de la position actuelle vers la prochaine étape (carte « Prochaine étape »). @returns {Promise<void>} */
export async function guiderDIci() {
  recaler();
  await calculerJournee(true);
  if (troncons[0]?.R) voirTrajet('0', true);
  else avertir('Pas de trajet trouvé d’ici : ouvrez votre journée');
}
ecouter('etape-choisie', ajouterEtape);
for (const e of ['preferences', 'ouvertures', 'heure-limite'])
  ecouter(e, () => $('#jDet').open && cleCalcul() !== cleCalculee && calculerJournee());
// Boutons et champs, posés une fois par initialiserJournee() (appelée par js/main.js)
export function initialiserJournee() {
  $('#jDe').querySelector('[value="gps:"]').hidden = !GPS_DISPONIBLE;
  $('#jDet').addEventListener('toggle', () => $('#jDet').open && dessinerJournee());
  $('#jDe').onchange = $('#jDep').onchange = () => {
    modifierJournee(j => {
      j.de = $('#jDe').value;
      if (j.de === 'home:' || j.de === 'gps:') j.deNom = '';
      j.dep = enMinutes($('#jDep').value) ?? j.dep;
    });
    calculerJournee();
  };
  $('#jEnvoyer').onclick = envoyerJournee;
  $('#jRecaler').onclick = () => {
    recaler();
    avertir('Journée recalée : départ d’ici, maintenant');
  };
  initialiserJourneeRecue();
  $('#jOrdre').onclick = async () => {
    const b = $('#jOrdre');
    b.disabled = true; // le calcul peut durer une seconde
    await new Promise(r => setTimeout(r, 30));
    await ranger().finally(() => (b.disabled = false));
  };
  $('#jEffacer').onclick = () => {
    modifierJournee(j => Object.assign(j, { de: 'home:', deNom: '', etapes: [] }));
    dessinerJournee();
  };
  $('#jDet').addEventListener('change', (/** @type {any} */ e) => {
    const { jpause, jh } = e.target.dataset;
    if (jpause === undefined && jh === undefined) return;
    modifierJournee(j => {
      if (jpause !== undefined && j.etapes[jpause]) j.etapes[jpause].pause = +e.target.value;
      if (jh !== undefined && j.etapes[jh]) j.etapes[jh].h = enMinutes(e.target.value) ?? null;
    });
    calculerJournee();
  });
  $('#jDet').addEventListener('click', (/** @type {any} */ e) => {
    const voir = e.target.closest('[data-jvoir]'),
      b = e.target.closest('[data-jact]');
    const guide = e.target.closest('[data-jguide]');
    if (voir) return voirTrajet(voir.dataset.jvoir);
    if (guide) return voirTrajet(guide.dataset.jguide, true);
    if (!b) return;
    const i = +b.dataset.i;
    modifierJournee(j => {
      const [x] = j.etapes.splice(i, 1);
      if (b.dataset.jact === 'haut' && x) j.etapes.splice(Math.max(0, i - 1), 0, x);
    });
    dessinerJournee();
  });
}
