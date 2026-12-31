// @ts-check
/*
 * Fiche détail (en bas de l'écran) d'une piste, d'une remontée ou d'un point, et ses boutons.
 */
import { centrerAuDessusFiche } from '../aujourdhui/cartes.js';
import { longueurChemin, NOM_CHEMIN } from '../base/chemins.js';
import {
  FERMETURES_PIETONS,
  CSS_COULEUR,
  cuisineTexte,
  lienAvis,
  NOM_COULEUR,
  NOM_NIVEAU,
  NOTES_PISTES,
  NOTES_REMONTEES,
  SECURITE,
  CARTES_RESTOS,
  PRIX_RESTOS,
  TEXTE_PRIX,
  TYPES_DAMAGE,
  TYPES_POINTS
} from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, avertir, cle, distanceTexte, enMinutes, heureTexte, html } from '../base/outils.js';
import { NOM_SECTEUR, NOM_SERVICE } from '../base/plan-officiel.js';
import { ecrire } from '../base/stockage.js';
import { plusPiste, plusResto } from './fiche-plus.js';
import { attentesFiche } from '../gps/attentes.js';
import { etatHoraires, horaireTexte } from '../logique/horaires.js';
import { aujourdhui, dateStation, minutesMaintenant } from '../base/temps.js';
import { afficherCarnet } from '../ecrans/carnet.js';
import { afficherListe } from '../ecrans/chercher.js';
import { ouvrirItineraire } from '../ecrans/itineraire.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { afficherSejour } from '../ecrans/reglages.js';
import { heureFermeture } from '../logique/itineraire.js';
import { etatRemontee } from '../ouvertures/etat-ouvertures.js';
import { bandeauAnnuler, blocOuvertureFiche } from '../ouvertures/interface.js';
import {
  changerMesPoints,
  enregistrerChoix,
  faites,
  FAITES_LE,
  favoris,
  MA_POSITION,
  mesPoints,
  REGLAGES,
  trouverElement
} from '../etat.js';
import { arreterGps, lireTrace, supprimerTrace } from '../gps/suivi.js';
import { remettreTrace } from '../gps/trace-stockage.js';
import { arreterRevoir, revoirJournee } from '../gps/revoir.js';
import { afficherTraces, exporterGpx, montrerTrace } from '../gps/traces.js';
import { ligneNeige } from '../meteo/soleil-neige.js';
import { niveauRetour, reseauOuNul } from '../trajet/calcul.js';
import { choisirLieuDepuis } from '../trajet/lieux.js';
import { idsEvites } from '../trajet/preferences.js';
import { calculerTrajet } from '../trajet/resultat.js';
import { dessinerFaites } from './dessin.js';
import { centreDe } from './geometrie.js';
import { fermerFiche, montrerPanneau, surligner } from './panneau.js';
/* ================= Fiche détail ================= */
/** @typedef {import('../etat.js').Element} Element */
/** @type {(id: string) => string} */
function boutonFavori(id) {
  return html`<button class="btn ghost" data-act="fav" data-id="${id}">
    ${favoris.has(id) ? '★ Favori' : '☆ Favori'}
  </button>`;
}
// Même disposition pour toutes les fiches : « Y aller », puis les 2 actions propres à l'élément,
// le reste (favori d'une piste, partir d'ici, envoyer) sous « Plus… »
/** @type {(id: string, main: string[]) => string} */
function boutonsFiche(id, main) {
  const vis = main.slice(0, 2),
    more = [
      ...main.slice(2),
      html`<button class="btn ghost" data-act="from" data-id="${id}">Partir d'ici</button>`,
      html`<button class="btn ghost" data-act="etape" data-id="${id}">Ajouter à ma journée</button>`,
      html`<button class="btn ghost" data-tact="rdv" data-id="${id}">Envoyer à l'autre</button>`
    ];
  return html`<button class="btn acc w100" data-act="goto" data-id="${id}">Y aller</button>
    ${vis.length ? html`<div class="row fiche-sec mt6">${vis}</div>` : ''}
    <details class="plus">
      <summary class="btn ghost">Plus…</summary>
      <div class="row">${more}</div>
    </details>`;
}
/** « Éviter » : la piste ou la remontée ne sert plus dans les trajets. @type {(id: string) => string} */
function boutonEviter(id) {
  const oui = idsEvites().includes(id);
  return html`<button class="btn ghost" data-evite="${id}" aria-pressed="${oui}">
    ${oui ? '✓ Évitée' : 'Éviter dans mes trajets'}
  </button>`;
}
/** @type {(p: Element) => string} */
function profilSvg(p) {
  /** @type {number[]} */
  const z = p.pr;
  if (!z || z.length < 2) return '';
  const mx = Math.max(...z),
    mn = Math.min(...z),
    W = 300,
    H = 58,
    pad = 4;
  const sx = (/** @type {number} */ i) => pad + (i * (W - 2 * pad)) / (z.length - 1),
    sy = (/** @type {number} */ v) => pad + ((mx - v) / (mx - mn || 1)) * (H - 2 * pad);
  const pts = z.map((v, i) => sx(i).toFixed(1) + ',' + sy(v).toFixed(1)).join(' ');
  return html`<svg
      class="prof"
      viewBox="0 0 ${W} ${H}"
      preserveAspectRatio="none"
      role="img"
      aria-label="Profil de la piste"
    >
      <polygon
        points="${pad},${H} ${pts} ${W - pad},${H}"
        fill="${p.c === 'n' ? 'currentColor' : CSS_COULEUR[p.c]}"
        opacity=".18"
      />
      <polyline
        points="${pts}"
        fill="none"
        stroke="${p.c === 'n' ? 'currentColor' : CSS_COULEUR[p.c]}"
        stroke-width="2.5"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <p class="small">Profil sur le relief IGN${p.s.length > 1 && ' · plus long tronçon, ' + distanceTexte(p.pL)}</p>`;
}
// la même heure que dans le calcul de trajet
/** @type {(l: import('../logique/itineraire.js').Remontee & Element) => string} */
function fermetureRemontee(l) {
  const r = etatRemontee(l.id);
  return heureTexte(heureFermeture(l, REGLAGES, r && r.fin ? enMinutes(r.fin) : -1));
}
/* Fiche détail : une fonction par sorte d'élément (piste, remontée, point), chacune renvoie son HTML */
/** @type {(it: Element, id: string) => string} */
function fichePiste(it, id) {
  const nt = NOTES_PISTES[cle(it.n)],
    sec = SECURITE[it.c],
    note = html`${nt ? html`<p class="note">${nt}</p>` : ''}${sec ? html`<p class="note sec-${it.c}">${sec}</p>` : ''}`;
  const acts = [
    html`<button class="btn ghost" data-act="done" data-id="${id}" aria-pressed="${faites.has(id)}">
      ${faites.has(id) ? '✓ Faite' : 'Marquer faite'}
    </button>`,
    boutonFavori(id),
    boutonEviter(id)
  ];
  return html`<h3><span class="badge k-${it.c}">${NOM_COULEUR[it.c]}</span>${it.n || 'Piste sans nom'}</h3>
    <div class="kv4">
      <div><b>${distanceTexte(it.L)}</b>longueur</div>
      <div><b>${it.dz} m</b>dénivelé</div>
      <div><b>${it.avg} %</b>pente moy.</div>
      <div><b>${it.max} %</b>pente max</div>
    </div>
    <div class="meta">
      De ${it.top} m à ${it.bot}
      m${it.g && TYPES_DAMAGE[it.g] && ' · ' + TYPES_DAMAGE[it.g]}${!it.n && " · nom absent d'OSM"}${it.s.length > 1 && ' · ' + it.s.length + ' tronçons'}
    </div>
    ${profilSvg(it)}${note}${ligneNeige(it)}${plusPiste(it)}${boutonsFiche(id, acts)}`;
}
// Itinéraire piéton ou piste de ski de fond (js/base/chemins.js)
/** @type {(it: import('../base/chemins.js').Chemin & Element, id: string) => string} */
function ficheChemin(it, id) {
  return html`<h3><span class="badge k-${it.t}">${NOM_CHEMIN[it.t]}</span>${it.n}</h3>
    <div class="meta">${distanceTexte(longueurChemin(it))} tracés · tracé OpenStreetMap</div>
    <p class="note">${it.nt}</p>
    <p class="small">Ouverture non suivie par l'appli : à vérifier auprès de la station.</p>
    ${boutonsFiche(id, [boutonFavori(id)])}`;
}
// Piétons et ski de fond, d'après les listes de Tignes et de Val d'Isère (ACCES_REMONTEES) ; absente : interdite
/** @type {(it: Element) => string} */
function accesRemontee(it) {
  if (!it.acc) return 'Piéton : non · Ski de fond : non';
  const oui = (/** @type {boolean} */ b) => (b ? 'oui' : 'non'),
    finPietons = FERMETURES_PIETONS.get(it.id); // seulement si elle est plus tôt que pour les skieurs
  return `Piéton : ${oui(it.acc.pieton)}${it.acc.pieton && it.acc.note ? ' (' + it.acc.note + ')' : ''}${it.acc.pieton && finPietons ? ', jusqu’à ' + heureTexte(finPietons) : ''} · Ski de fond : ${oui(it.acc.fond)}`;
}
/** @type {(it: import('../logique/itineraire.js').Remontee & Element, id: string) => string} */
function ficheRemontee(it, id) {
  const tr = it.L / it.v / 60;
  const warns = [
    it.hard && 'Téléski difficile (bons skieurs)',
    it.last && 'Dernière remontée de retour vers ' + NOM_SECTEUR[it.last] + ' : ne la ratez pas',
    it.acc?.pieton &&
      !it.acc.montee &&
      !['Tapis', 'Téléski'].includes(it.t) &&
      'Se redescend sans skier : les piétons y sont admis dans les deux sens (à confirmer sur place)',
    it.beg && 'Conseillée aux débutants pour rentrer à ' + NOM_SECTEUR[it.beg]
  ].filter(Boolean);
  const serv =
    it.sv &&
    html`<p class="note">
      ${it.sv.t && html`<b>Au sommet</b> : ${it.sv.t.map((/** @type {string} */ c) => NOM_SERVICE[c]).join(', ')}<br />`}${it.sv.b && html`<b>Au départ</b> : ${it.sv.b.map((/** @type {string} */ c) => NOM_SERVICE[c]).join(', ')}`}
    </p>`;
  // retour vers la maison depuis le sommet : calculé après l'affichage de la fiche
  reseauOuNul().then(G => {
    const el = $('#liftRet');
    if (!G || !el || !G.lift[it.i]) return;
    const L = niveauRetour(G, G.lift[it.i][1]);
    if (L > REGLAGES.lvl)
      el.innerHTML = html`<div class="warn">
        ${L > 3 && REGLAGES.mode !== 'ski' ? 'Au sommet, aucune remontée permise dans ce mode ne ramène à la maison.' : L > 3 ? 'Au sommet, aucune piste ne ramène à la maison : redescente en remontée.' : 'Au sommet, le retour vers la maison demande le niveau ' + NOM_NIVEAU[L] + " (d'après les tracés OSM)."}
      </div>`;
  });
  return html`<h3><span class="badge bg-head">${it.t}</span>${it.n}</h3>
    ${blocOuvertureFiche(it)}
    <div class="kv4">
      <div><b>+${it.top - it.bot} m</b>montée</div>
      <div><b>${distanceTexte(it.L)}</b>longueur</div>
      <div><b>${Math.max(1, Math.round(tr))} min</b>trajet</div>
      <div><b>${fermetureRemontee(it)}</b>fermeture*</div>
    </div>
    <div class="meta">De ${it.bot} m à ${it.top} m${it.o && ' · ' + it.o + ' places'}</div>
    <div class="meta">${accesRemontee(it)}</div>
    <p class="note">
      ${it.ap && 'Funiculaire souterrain : tracé approximatif. '}${NOTES_REMONTEES[cle(it.n)] || ''}
      <span class="small">*Heure indicative, à vérifier sur place.</span>
    </p>
    ${warns.map(t => html`<div class="bg-snowink warn">${t}</div>`)}${serv} ${attentesFiche(it.n)}
    <div id="liftRet"></div>
    ${boutonsFiche(id, [boutonFavori(id), boutonEviter(id)])}`;
}
// Horaires : texte lisible, puis ouvert ou fermé en ce moment quand le texte est compris
/** @type {(it: Element) => string} */
function horairesFiche(it) {
  if (!it.op) return it.t === 'resto' ? 'Horaires non renseignés' : '';
  const e = etatHoraires(it.op, dateStation());
  if (!e) return 'Horaires : ' + it.op;
  return 'Horaires : ' + horaireTexte(it.op) + (e.ouvert ? ` · ouvert jusqu’à ${e.ferme}` : ' · fermé en ce moment');
}
// Appeler, site web, avis : de vrais boutons, assez grands pour des gants
/** @type {(it: Element & { n: string, x: number, y: number }) => string} */
function liensPoint(it) {
  const tel = it.ph && it.ph.split(/[;,]/)[0].trim(),
    lien = (/** @type {string} */ href, /** @type {string} */ texte) =>
      html`<a class="ibtn jcenter nodeco btn ghost" href="${href}" target="_blank" rel="noopener">${texte}</a>`,
    L = [
      tel &&
        html`<a class="ibtn jcenter nodeco btn ghost" href="tel:${tel.replace(/\(0\)|[^\d+]/g, '')}"
          >Appeler le ${tel}</a
        >`,
      it.we && /^https?:\/\//i.test(it.we) && lien(it.we, 'Site web'),
      it.t === 'resto' && it.n && CARTES_RESTOS[cle(it.n)] && lien(CARTES_RESTOS[cle(it.n)], 'Menu et prix'),
      it.t === 'resto' && it.n && lien(lienAvis(it), 'Avis (Google Maps)')
    ].filter(Boolean);
  return L.length ? html`<div class="row mt8">${L}</div>` : '';
}
/** @type {(it: Element & { n: string, x: number, y: number }, id: string) => string} */
function fichePoint(it, id) {
  const pt = TYPES_POINTS[it.t] ? it.t : 'vue',
    tn = TYPES_POINTS[pt][2];
  const info = [
    it.sb,
    it.e && it.e + ' m',
    horairesFiche(it),
    it.cu && 'Cuisine : ' + cuisineTexte(it.cu),
    it.t === 'resto' && it.n && PRIX_RESTOS[cle(it.n)] && 'Prix indicatif : ' + TEXTE_PRIX[PRIX_RESTOS[cle(it.n)]],
    it.t === 'banc' && it.ba === 'yes' && 'avec dossier',
    it.ts && 'Ajouté le ' + it.ts
  ]
    .filter(Boolean)
    .join(' · ');
  return html`<h3><span class="badge pt-${pt}">${tn}</span>${it.n || tn}</h3>
    ${info && html`<div class="meta">${info}</div>`}${it.nt && html`<p class="note">${it.nt}</p>`}${liensPoint(it)}${
      it.sv &&
      html`<p class="note">${it.sv.map((/** @type {string} */ c) => NOM_SERVICE[c]).join(' · ')}</p>
        <p class="small">D'après le plan officiel 2026-27.</p>`
    }${it.t === 'pique' && !it.own && html`<p class="note">Table ou aire de pique-nique référencée dans OpenStreetMap.</p>`}
    ${it.t === 'sante' && html`<p class="note">Horaires à vérifier avant de vous déplacer. En cas d’urgence, appelez le 112.</p>`}
    ${it.t === 'dae' && html`<p class="note">Appelez d’abord le 112. Emplacement relevé dans OpenStreetMap ; d’autres défibrillateurs existent.</p>`}
    ${(it.t === 'com' || it.t === 'dab') && html`<p class="small">Position OpenStreetMap ; horaires à vérifier sur place.</p>`}
    ${it.t === 'park' && html`<p class="small">Position OpenStreetMap ; ouverture selon la neige, à vérifier sur place.</p>`}
    ${it.t === 'resto' ? plusResto(it, id) : ''}
    ${boutonsFiche(id, [it.own ? html`<button class="btn ghost" data-act="del" data-id="${id}">Supprimer</button>` : boutonFavori(id)])}`;
}
/** @type {(id: string) => void} */
export function ecrireFiche(id) {
  const it = trouverElement(id);
  if (!it) return;
  $('#lay').classList.remove('on');
  surligner(id);
  /** @type {Record<string, (it: any, id: string) => string>} */
  const fiches = { p: fichePiste, l: ficheRemontee, c: ficheChemin };
  const h = (fiches[it.k] || fichePoint)(/** @type {any} */ (it), id);
  // « Plus… » reste ouvert quand la fiche se redessine (favori, journée…)
  const more = $('#sheet').classList.contains('on') && $('#sheet').dataset.id === id && $('#sheetBody .plus[open]');
  $('#sheetBody').innerHTML = h;
  if (more && $('#sheetBody .plus')) $('#sheetBody .plus').open = true;
  montrerPanneau(id);
}
document.addEventListener('click', e => {
  const b = /** @type {any} */ (e.target).closest('[data-act]');
  if (!b) return;
  const id = b.dataset.id,
    a = b.dataset.act;
  if (b.tagName === 'A') e.preventDefault();
  if (a === 'done') {
    if (faites.has(id)) {
      faites.delete(id);
      delete FAITES_LE[id];
    } else {
      faites.add(id);
      FAITES_LE[id] = aujourdhui();
    }
    ecrire('tvi3.doneAt', FAITES_LE);
  } else if (a === 'fav') {
    favoris.has(id) ? favoris.delete(id) : favoris.add(id);
  } else if (a === 'del') {
    changerMesPoints(mesPoints.filter(m => m.id !== id));
    fermerFiche();
    signaler('mes-points');
  } else if (a === 'show') {
    const it = trouverElement(id);
    if (!it) {
      avertir('Élément introuvable');
      return;
    }
    afficherEcran('vMap');
    if (it) {
      const [x, y] = centreDe(it);
      centrerAuDessusFiche(x, y);
      ecrireFiche(id);
    }
    return;
  } else if (a === 'mesave') {
    if (MA_POSITION) {
      mesPoints.push({
        id: 'm' + Date.now(),
        n: 'Point GPS ' + heureTexte(minutesMaintenant()),
        t: 'rdv',
        x: MA_POSITION.x,
        y: MA_POSITION.y,
        own: 1,
        ts: new Date().toLocaleDateString('fr-FR')
      });
      enregistrerChoix();
      signaler('mes-points');
      avertir('Point ajouté à vos points');
    }
    return;
  } else if (a === 'gpsoff') {
    arreterGps();
    fermerFiche();
    avertir('GPS arrêté');
    return;
  } else if (a === 'trkview') {
    montrerTrace(id);
    return;
  } else if (a === 'trkfilm') {
    revoirJournee(id);
    return;
  } else if (a === 'trkgpx') {
    exporterGpx(id);
    return;
  } else if (a === 'trkdel') {
    const points = lireTrace(id);
    supprimerTrace(id);
    afficherTraces();
    afficherCarnet();
    arreterRevoir();
    $('#gTrk').innerHTML = '';
    // un appui à côté de « GPX » ne doit pas faire perdre une journée
    bandeauAnnuler('Trace supprimée.', () => {
      remettreTrace(id, points);
      afficherTraces();
      afficherCarnet();
    });
    return;
  } else if (a === 'cshow') {
    const it = trouverElement(id);
    if (!it) return;
    afficherEcran('vMap');
    const [x, y] = centreDe(it);
    centrerAuDessusFiche(x, y);
    ecrireFiche(id);
    return;
  } else if (a === 'goto' || a === 'from') {
    choisirLieuDepuis(a === 'goto' ? 'to' : 'from', id);
    afficherEcran('vToday');
    ouvrirItineraire();
    calculerTrajet();
    return;
  } else if (a === 'etape') {
    choisirLieuDepuis('etape', id);
    return;
  }
  enregistrerChoix();
  dessinerFaites();
  afficherListe();
  afficherSejour();
  if ($('#vMe').classList.contains('on')) afficherCarnet();
  if (a !== 'del' && $('#sheet').classList.contains('on')) ecrireFiche(id);
});
ecouter('fiche', ecrireFiche);
ecouter('preferences', () => $('#sheet').classList.contains('on') && ecrireFiche($('#sheet').dataset.id));
