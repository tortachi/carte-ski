/*
 * Fiche détail (en bas de l'écran) d'une piste, d'une remontée ou d'un point, et ses boutons.
 */
import { centrerAuDessusFiche } from '../aujourdhui/cartes.js';
import {
  CSS_COULEUR,
  lienAvis,
  NOM_COULEUR,
  NOM_NIVEAU,
  NOTES_PISTES,
  NOTES_REMONTEES,
  PRIX_RESTOS,
  TEXTE_PRIX,
  TYPES_DAMAGE,
  TYPES_POINTS
} from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, avertir, cle, distanceTexte, heureTexte, html } from '../base/outils.js';
import { NOM_SECTEUR, NOM_SERVICE } from '../base/plan-officiel.js';
import { ecrire, supprimer } from '../base/stockage.js';
import { aujourdhui, minutesMaintenant } from '../base/temps.js';
import { afficherCarnet } from '../ecrans/carnet.js';
import { afficherListe } from '../ecrans/chercher.js';
import { afficherIdees, modeIdees, montrerIdee } from '../ecrans/idees.js';
import { afficherEcran } from '../ecrans/navigation.js';
import { afficherSejour } from '../ecrans/reglages.js';
import {
  changerMesPoints,
  enregistrerChoix,
  faites,
  FAITES_LE,
  favoris,
  JOURNEE,
  MA_POSITION,
  mesPoints,
  PISTES,
  REGLAGES,
  REMONTEES,
  trouverElement
} from '../etat.js';
import { arreterGps, oublierTrace } from '../gps/suivi.js';
import { afficherTraces, exporterGpx, montrerTrace } from '../gps/traces.js';
import { ETATS_TEXTE, heureEtatDirect } from '../logique/etat-direct.js';
import { horairesPieton, horairesRemontee } from '../logique/itineraire.js';
import { basculerDansJournee } from '../meteo/journee.js';
import { ligneNeige } from '../meteo/soleil-neige.js';
import { niveauRetour, reseauOuNul } from '../trajet/calcul.js';
import { ETAT_DIRECT } from '../trajet/etat-direct.js';
import { choisirLieuDepuis } from '../trajet/lieux.js';
import { calculerTrajet } from '../trajet/resultat.js';
import { dessinerFaites } from './dessin.js';
import { centreDe } from './geometrie.js';
import { fermerFiche, surligner } from './panneau.js';
/* ================= Fiche détail ================= */
function boutonFavori(id) {
  return html`<button class="btn ghost" data-act="fav" data-id="${id}">
    ${favoris.has(id) ? '★ Favori' : '☆ Favori'}
  </button>`;
}
// Même disposition pour toutes les fiches : « Y aller », puis les 2 actions propres à l'élément,
// le reste (favori d'une piste, partir d'ici, envoyer) sous « Plus… »
function boutonsFiche(id, main) {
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
function profilSvg(p) {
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
    <text x="${pad}" y="${H - 1}" font-size="10" fill="currentColor" opacity=".6">
      Profil sur le relief IGN${p.s.length > 1 && ' · plus long tronçon, ' + distanceTexte(p.pL)}
    </text>
  </svg>`;
}
// État du jour (bulletin officiel recopié par la tâche « État en direct ») : rien quand le téléphone ne l'a pas
function ligneEtat(it, extra) {
  if (!it.etat) return '';
  const h = heureEtatDirect(ETAT_DIRECT, aujourdhui());
  return html`<div class="${it.ferme ? 'warn' : 'note'}">
    <b>Aujourd'hui : ${ETATS_TEXTE[it.etat] || it.etat}</b>${extra}${h && ' · bulletin de ' + h.replace(':', ' h ')}
  </div>`;
}
/* Fiche détail : une fonction par sorte d'élément (piste, remontée, point), chacune renvoie son HTML */
function fichePiste(it, id) {
  const nt = NOTES_PISTES[cle(it.n)],
    note = nt
      ? html`<p class="note">${nt}</p>`
      : it.c === 'f' &&
        html`<p class="note">Itinéraire balisé non damé ou hors-piste : vérifier les conditions et l'équipement.</p>`;
  const acts = [
    html`<button class="btn ghost" data-act="done" data-id="${id}" aria-pressed="${faites.has(id)}">
      ${faites.has(id) ? '✓ Faite' : 'Marquer faite'}
    </button>`,
    it.n &&
      html`<button class="btn ghost" data-act="dayadd" data-id="${id}">
        ${JOURNEE.list.includes(id) ? '✓ Dans ma journée' : '+ Ma journée'}
      </button>`,
    boutonFavori(id)
  ].filter(Boolean);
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
    ${ligneEtat(it, it.dam && ' · damée')}${profilSvg(it)}${note}${ligneNeige(it)}${boutonsFiche(id, acts)}`;
}
// Forfait piéton : heures de montée (et de descente) des non-skieurs, d'après tignes.net et valdisere.com
function lignePieton(it) {
  const pi = horairesPieton(it, REGLAGES, aujourdhui());
  if (!pi) return html`<p class="small">Fermée aux piétons.</p>`;
  return html`<p class="note">
    <b>À pied</b> :
    ${pi.descente ? 'montée et descente' : 'montée seulement'}${pi.gratuite ? ', gratuite' : ' avec un forfait piéton'}
    · ${heureTexte(pi.premiere)} – dernière montée
    ${heureTexte(pi.derniereMontee)}${pi.descente && ', dernière descente ' + heureTexte(pi.derniereDescente)}
  </p>`;
}
function ficheRemontee(it, id) {
  const tr = it.L / it.v / 60,
    hr = horairesRemontee(it, REGLAGES);
  const warns = [
    it.hard && 'Téléski difficile (bons skieurs)',
    it.last && 'Dernière remontée de retour vers ' + NOM_SECTEUR[it.last] + ' : ne la ratez pas',
    it.beg && 'Conseillée aux débutants pour rentrer à ' + NOM_SECTEUR[it.beg]
  ].filter(Boolean);
  const serv =
    it.sv &&
    html`<p class="note">
      ${it.sv.t && html`<b>Au sommet</b> : ${it.sv.t.map(c => NOM_SERVICE[c]).join(', ')}<br />`}${it.sv.b && html`<b>Au départ</b> : ${it.sv.b.map(c => NOM_SERVICE[c]).join(', ')}`}
    </p>`;
  // retour vers la maison depuis le sommet : calculé après l'affichage de la fiche
  reseauOuNul().then(G => {
    const el = $('#liftRet');
    if (!G || !el || !G.lift[it.i]) return;
    const L = niveauRetour(G, G.lift[it.i][1]);
    if (L > REGLAGES.lvl)
      el.innerHTML = html`<div class="warn">
        ${L > 3 ? 'Au sommet, aucune piste ne ramène à la maison : redescente en remontée.' : 'Au sommet, le retour vers la maison demande le niveau ' + NOM_NIVEAU[L] + " (d'après les tracés OSM)."}
      </div>`;
  });
  return html`<h3><span class="badge bg-head">${it.t}</span>${it.n}</h3>
    <div class="kv4">
      <div><b>+${it.top - it.bot} m</b>montée</div>
      <div><b>${distanceTexte(it.L)}</b>longueur</div>
      <div><b>${Math.max(1, Math.round(tr))} min</b>trajet</div>
      <div><b>${heureTexte(hr.ouverture)}–${heureTexte(hr.fermeture)}</b>horaires*</div>
    </div>
    <div class="meta">De ${it.bot} m à ${it.top} m${it.o && ' · ' + it.o + ' places'}</div>
    <p class="note">
      ${it.ap && 'Funiculaire souterrain : tracé approximatif. '}${NOTES_REMONTEES[cle(it.n)] || ''}
      <span class="small"
        >*${it.hd ? 'Heures du jour' : 'Heures habituelles'} du bulletin officiel, à vérifier sur place ; fermeture
        plafonnée par vos heures de Séjour › Réglages.</span
      >
    </p>
    ${ligneEtat(it, '')}${lignePieton(it)}${warns.map(t => html`<div class="bg-snowink warn">${t}</div>`)}${serv}
    <div id="liftRet"></div>
    ${boutonsFiche(id, [boutonFavori(id)])}`;
}
function fichePoint(it, id) {
  const pt = TYPES_POINTS[it.t] ? it.t : 'vue',
    tn = TYPES_POINTS[pt][2];
  const info = [
    it.e && it.e + ' m',
    it.op && 'Horaires : ' + it.op,
    it.cu && 'Cuisine : ' + it.cu.replace(/;/g, ', '),
    it.t === 'resto' && it.n && PRIX_RESTOS[cle(it.n)] && 'Prix indicatif : ' + TEXTE_PRIX[PRIX_RESTOS[cle(it.n)]],
    it.ph && 'Tél. ' + it.ph,
    it.t === 'banc' && it.ba === 'yes' && 'avec dossier',
    it.ts && 'Ajouté le ' + it.ts
  ]
    .filter(Boolean)
    .join(' · ');
  return html`<h3><span class="badge pt-${pt}">${tn}</span>${it.n || tn}</h3>
    ${info && html`<div class="meta">${info}</div>`}${it.nt && html`<p class="note">${it.nt}</p>`}${it.we && /^https?:\/\//i.test(it.we) && html`<p class="note"><a href="${it.we}" target="_blank" rel="noopener">Site web</a></p>`}${it.t === 'resto' && it.n && html`<p class="note"><a href="${lienAvis(it)}" target="_blank" rel="noopener">Voir les avis (Google Maps)</a></p>`}${
      it.sv &&
      html`<p class="note">${it.sv.map(c => NOM_SERVICE[c]).join(' · ')}</p>
        <p class="small">D'après le plan officiel 2026-27.</p>`
    }${it.t === 'pique' && !it.own && html`<p class="note">Table ou aire de pique-nique référencée dans OpenStreetMap.</p>`}
    ${boutonsFiche(id, [it.own ? html`<button class="btn ghost" data-act="del" data-id="${id}">Supprimer</button>` : boutonFavori(id)])}`;
}
export function ecrireFiche(id) {
  const el = trouverElement(id);
  if (!el) return;
  // parId garde une copie : l'état du jour est posé sur la piste ou la remontée elle-même
  const vif = el.k === 'p' ? PISTES[el.i] : el.k === 'l' ? REMONTEES[el.i] : null;
  const it = vif ? { ...el, etat: vif.etat, hd: vif.hd, ferme: vif.ferme, dam: vif.dam } : el;
  $('#lay').classList.remove('on');
  surligner(id, it.k !== 'o');
  const h = it.k === 'p' ? fichePiste(it, id) : it.k === 'l' ? ficheRemontee(it, id) : fichePoint(it, id);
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
  } else if (a === 'it') {
    montrerIdee(id);
    return;
  } else if (a === 'dayadd') {
    basculerDansJournee(id);
    if ($('#sheet').classList.contains('on')) ecrireFiche(id);
    return;
  } else if (a === 'dayrm') {
    basculerDansJournee(id);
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
  } else if (a === 'trkgpx') {
    exporterGpx(id);
    return;
  } else if (a === 'trkdel') {
    oublierTrace(id);
    supprimer('tvi3.trk.' + id);
    afficherTraces();
    afficherCarnet();
    $('#gTrk').innerHTML = '';
    avertir('Trace supprimée');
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
    modeIdees('A');
    calculerTrajet();
    return;
  }
  enregistrerChoix();
  dessinerFaites();
  afficherListe();
  afficherSejour();
  afficherIdees();
  if ($('#vMe').classList.contains('on')) afficherCarnet();
  if (a !== 'del' && $('#sheet').classList.contains('on')) ecrireFiche(id);
});
ecouter('fiche', ecrireFiche);
