// @ts-check
/*
 * Écran « Chercher » : liste des pistes, remontées et points. Sert aussi à choisir par son nom le départ ou
 * l'arrivée d'un trajet (loupe à côté de « De » et « À », voir choixLieu).
 */
import { CHEMINS, longueurChemin, NOM_CHEMIN } from '../base/chemins.js';
import { NOM_COULEUR, NOM_GROUPE, TYPES_DAMAGE, TYPES_POINTS } from '../base/constantes.js';
import { ecouter, signaler } from '../base/evenements.js';
import { $, cle, distanceTexte, html } from '../base/outils.js';
import { NOM_SERVICE, VILLAGES } from '../base/plan-officiel.js';
import { faites, favoris, mesPoints, PISTES, POINTS, REMONTEES } from '../etat.js';
import { preparerRecherche } from '../logique/recherche.js';
import { parDistance, pisteRetenue } from './tri-pistes.js';
import { choisirLieuDepuis, choisirValeur } from '../trajet/lieux.js';
import { ouvrirItineraire } from './itineraire.js';
import { PAGES, SYNONYMES } from './mots-cles.js';
import { afficherEcran, ouvrirDepuisCarte, retourCarte } from './navigation.js';
/* ================= Chercher ================= */
const ORDRE_PISTES = ['n', 'r', 'f', 'h', 'b', 'v'];
const ORDRE_REMONTEES = ['Téléphérique', 'Funiculaire', 'Télécabine', 'Télésiège', 'Téléski'];
/** @typedef {import('../etat.js').Element} Element */
/** @type {(l: Element) => boolean} */
const remonteeListee = l => l.t !== 'Tapis' && !l.hide;
/** @type {(t: string) => string} */
const pluriel = t => (t === 'Fil neige' ? 'Fils neige' : t + 's');
// menu « Afficher » : tout, une couleur de piste, ou un type de remontée (« p:r », « l:Télésiège »…)
function remplirMenuAfficher() {
  const sel = $('#kind'),
    v = sel.value,
    nb = (/** @type {string} */ n, /** @type {unknown[]} */ a) => `${n} (${a.length})`,
    opt = (/** @type {string} */ val, /** @type {string} */ txt) => html`<option value="${val}">${txt}</option>`,
    ls = REMONTEES.filter(remonteeListee),
    types = [...ORDRE_REMONTEES, ...new Set(ls.map(l => l.t).filter(t => !ORDRE_REMONTEES.includes(t)))];
  sel.innerHTML = html`${opt('', 'Tout')}
    <optgroup label="Pistes">
      ${ORDRE_PISTES.map(c =>
        opt(
          'p:' + c,
          nb(
            NOM_GROUPE[c],
            PISTES.filter(p => p.n && p.c === c)
          )
        )
      )}
    </optgroup>
    <optgroup label="Remontées">
      ${opt('l', nb('Toutes les remontées', ls))}
      ${types.map(
        t =>
          ls.some(l => l.t === t) &&
          opt(
            'l:' + t,
            nb(
              pluriel(t),
              ls.filter(l => l.t === t)
            )
          )
      )}
    </optgroup>`;
  sel.value = v;
}
// null, ou 'from', 'to', 'etape' quand on choisit le départ, l'arrivée ou une étape de la journée
/** @type {import('../trajet/lieux.js').Choix | null} */
let choixLieu = null;
// Groupes dépliés à la main. Sans recherche ni filtre, tout est replié : une dizaine de lignes au lieu de 250.
const deplies = new Set();
/** @type {(id: string, titre: string, lignes: string[], ouvert: boolean) => string} */
function groupe(id, titre, lignes, ouvert) {
  return html`<details class="grp" data-g="${id}" ${ouvert || deplies.has(id) ? 'open' : ''}>
    <summary><h3>${titre}</h3></summary>
    ${lignes}
  </details>`;
}
// Rien trouvé : dire pourquoi (filtre actif ou nom inconnu) et proposer la sortie
/** @type {(q: string, filtre: boolean) => string} */
function listeVide(q, filtre) {
  const menu = $('#etat').value ? '#etat' : '#kind',
    nom = $(menu).selectedOptions[0].text.replace(/ \(\d+\)$/, '');
  return html`<div class="vide">
    <b>Aucun résultat${q ? html` pour « ${q} »` : ''}${filtre ? html` dans « ${nom} »` : ''}</b>
    <p>
      ${filtre ? 'Le nom est peut-être dans une autre catégorie.' : 'Essayez avec moins de lettres. Quelques pistes n’ont pas de nom : touchez-les sur la carte.'}
    </p>
    <div class="row jcenter">
      ${filtre && html`<button class="btn" type="button" data-vide="filtre">Chercher partout</button>`}
      <button class="btn ghost" type="button" data-vide="texte">Effacer la recherche</button>
    </div>
  </div>`;
}
/** @type {(p: Element) => string} */
const genrePiste = p => `${SYNONYMES.piste} ${NOM_COULEUR[p.c]} ${SYNONYMES[p.c] || ''}`;
/** @type {(o: Element) => string} */
const genreServices = o => o.sv.map((/** @type {string} */ s) => `${NOM_SERVICE[s]} ${SYNONYMES[s] || ''}`).join(' ');
let listeARefaire = false; // demandée pendant que l'écran Chercher est caché : faite à son ouverture
export const afficherListe = () => dessinerListe(false);
// tolerant : seconde passe, quand rien ne correspond exactement, qui accepte les fautes de frappe
/** @type {(tolerant: boolean) => void} */
function dessinerListe(tolerant) {
  listeARefaire = !$('#vList').classList.contains('on');
  if (listeARefaire) return;
  if (!$('#kind').options.length) remplirMenuAfficher();
  const q = cle($('#q').value || '');
  const m = preparerRecherche(q, tolerant);
  const so = $('#sort').value;
  // filtre du menu « Afficher » : k = '' (tout), 'p' (pistes d'une couleur) ou 'l' (remontées) ; v = couleur ou type
  const [k, v] = ($('#kind').value || '').split(':'),
    voirPistes = k !== 'l',
    choix = choixLieu ? '' : $('#etat').value, // pistes faites, à faire, favorites ou bien notées
    voirRemontees = k !== 'p' && !choix,
    filtre = !!k || !!choix;
  const prow = (/** @type {Element} */ p) =>
    html`<div class="item">
      <button type="button" class="nm" data-act="show" data-id="${p.id}">
        <b><span class="k-${p.c} dot"></span>${p.n}</b
        ><small
          >${NOM_COULEUR[p.c]} · ${distanceTexte(p.L)} · ${p.dz} m D- · max ${p.max}
          %${p.g && TYPES_DAMAGE[p.g] ? ' · ' + TYPES_DAMAGE[p.g] : ''}</small
        ></button
      ><button
        class="tg f"
        aria-label="Favori : ${p.n}"
        aria-pressed="${favoris.has(p.id)}"
        data-act="fav"
        data-id="${p.id}"
      >
        ${favoris.has(p.id) ? '★' : '☆'}</button
      ><button
        class="tg d"
        aria-label="Faite : ${p.n}"
        aria-pressed="${faites.has(p.id)}"
        data-act="done"
        data-id="${p.id}"
      >
        ✓
      </button>
    </div>`;
  const orow = (/** @type {Element} */ x, /** @type {string} */ sub) =>
    html`<div class="item">
      <button type="button" class="nm" data-act="show" data-id="${x.id}"><b>${x.n}</b><small>${sub}</small></button
      >${!x.own && html`<button class="tg f" aria-label="Favori : ${x.n}" aria-pressed="${favoris.has(x.id)}" data-act="fav" data-id="${x.id}">${favoris.has(x.id) ? '★' : '☆'}</button>`}
    </div>`;
  /** @type {(a: Element, b: Element) => number} */
  const srt =
    so === 'n' ? (a, b) => a.n.localeCompare(b.n, 'fr') : so === 'pres' ? parDistance() : (a, b) => b[so] - a[so];
  /** @type {string[]} */
  const h = [];
  let total = 0;
  /** @type {(id: string, titre: string, lignes: string[], ouvert?: boolean) => void} */
  const ajouter = (id, titre, lignes, ouvert = !!q || filtre) => {
    total += lignes.length;
    h.push(groupe(id, titre, lignes, ouvert));
  };
  const vs = choixLieu ? VILLAGES.filter(x => x[0] !== 'valdaille' && m(x[1])) : [];
  if (!filtre && vs.length)
    ajouter(
      'village',
      `Villages (${vs.length})`,
      vs.map(
        x =>
          html`<div class="item">
            <button type="button" class="nm" data-lieu="v:${x[0]}"><b>${x[1]}</b><small>Village</small></button>
          </div>`
      ),
      true
    );
  // pages de l'appli : à partir de trois lettres, pour ne pas gêner la recherche d'une piste
  // (SOS reste proposé partout, même en choisissant le départ d'un trajet)
  const is = q.length > 2 ? PAGES.filter(x => (!choixLieu || x[0] === 'vSos') && m(x[1], x[3])) : [];
  if (is.length)
    ajouter(
      'infos',
      `Dans l’appli (${is.length})`,
      is.map(
        x =>
          html`<div class="item">
            <button type="button" class="nm" data-info="${x[0]}"><b>${x[1]}</b><small>${x[2]}</small></button>
          </div>`
      )
    );
  const ms = mesPoints.filter(x => m(x.n));
  if (!filtre && ms.length && (q || choixLieu))
    ajouter(
      'mes',
      `Mes points (${ms.length})`,
      ms.map(x => orow(x, (TYPES_POINTS[x.t] || TYPES_POINTS.vue)[2]))
    );
  if (voirPistes && so === 'n') {
    for (const c of k === 'p' ? [v] : ORDRE_PISTES) {
      const ps = PISTES.filter(p => p.n && p.c === c && m(p.n, genrePiste(p)) && pisteRetenue(p, choix)).sort(srt);
      if (ps.length)
        ajouter('p:' + c, html`<span class="k-${c} dot"></span>${NOM_GROUPE[c]} (${ps.length})`, ps.map(prow));
    }
  } else if (voirPistes) {
    const ps = PISTES.filter(p => p.n && m(p.n, genrePiste(p)) && (k !== 'p' || p.c === v) && pisteRetenue(p, choix))
      .sort(srt)
      .slice(0, 80);
    if (ps.length) ajouter('tri', 'Pistes par ' + $('#sort').selectedOptions[0].text.toLowerCase(), ps.map(prow), true);
  }
  const ls = REMONTEES.filter(
    l => remonteeListee(l) && m(l.n, `${l.t} ${SYNONYMES.remontee}`) && (!v || k !== 'l' || l.t === v)
  ).sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  if (voirRemontees && ls.length && (q || so === 'n' || k === 'l'))
    ajouter(
      'l',
      `${k === 'l' && v ? pluriel(v) : 'Remontées'} (${ls.length})`,
      ls.map(l => orow(l, l.t + ' · +' + (l.top - l.bot) + ' m · ' + distanceTexte(l.L)))
    );
  const cs = CHEMINS.filter(c => m(c.n, `${NOM_CHEMIN[c.t]} ${SYNONYMES[c.t] || ''}`));
  if (!filtre && cs.length)
    ajouter(
      'c',
      `À pied et ski de fond (${cs.length})`,
      cs.map(c => orow(c, NOM_CHEMIN[c.t] + ' · ' + distanceTexte(longueurChemin(c))))
    );
  const rs = POINTS.filter(o => o.t === 'resto' && o.n && m(o.n, SYNONYMES.resto)).sort((a, b) =>
    a.n.localeCompare(b.n, 'fr')
  );
  if (!filtre && rs.length)
    ajouter(
      'resto',
      `Restaurants (${rs.length})`,
      rs.map(o => orow(o, o.vil ? 'Restaurant du village' : "Restaurant d'altitude"))
    );
  const ss = POINTS.filter(o => o.t === 'serv' && m(o.n, genreServices(o))).sort((a, b) =>
    a.n.localeCompare(b.n, 'fr')
  );
  if (!filtre && ss.length)
    ajouter(
      'serv',
      `Toilettes, secours, infos (${ss.length})`,
      ss.map(o => orow(o, o.sv.map((/** @type {string} */ s) => NOM_SERVICE[s]).join(' · ')))
    );
  // pharmacies, magasins, snowparks… : trouvés par leur nom ou leur genre (« pharmacie », « location »)
  for (const [t, titre] of [
    ['sante', 'Santé'],
    ['loc', 'Location de skis'],
    ['park', 'Snowparks'],
    ['com', 'Alimentation'],
    ['util', 'Services des villages'],
    ['stat', 'Parkings'],
    ['dab', 'Distributeurs de billets'],
    ['dae', 'Défibrillateurs']
  ]) {
    const os = POINTS.filter(o => o.t === t && m(o.n, `${o.sb} ${SYNONYMES[o.sb] || ''} ${SYNONYMES[t] || ''}`)).sort(
      (a, b) => a.n.localeCompare(b.n, 'fr')
    );
    if (!filtre && os.length)
      ajouter(
        t,
        `${titre} (${os.length})`,
        os.map(o => orow(o, o.sb))
      );
  }
  if (!total && q && !filtre && !tolerant) return dessinerListe(true);
  $('#list').innerHTML = h.length ? html`${h}` : listeVide($('#q').value.trim(), filtre);
  $('#listN').classList.toggle('vh', !total); // rien trouvé : le cadre le dit déjà à l'écran
  const s = total > 1 ? 's' : '';
  $('#listN').textContent =
    total && tolerant
      ? `Rien d’exact, mais ${total} nom${s} proche${s}`
      : q || filtre
        ? `${total || 'Aucun'} résultat${s}`
        : '';
}
// « Le plus proche » : seulement sans recherche en cours, et pas quand on choisit un lieu pour un trajet
const actualiser = () => {
  $('.nearbox').hidden = !!choixLieu || !!$('#q').value.trim();
  afficherListe();
};
/* ================= Choisir le départ ou l'arrivée par son nom ================= */
function revenirAuTrajet() {
  const w = choixLieu;
  afficherEcran('vToday'); // remet choixLieu à null
  ouvrirItineraire();
  if (w === 'etape') {
    $('#jDet').scrollIntoView({ block: 'nearest' });
    return $('#jAjout').focus();
  }
  $(w === 'from' ? '#rFrom' : '#rTo').focus({ preventScroll: true });
}
/** @type {(w: import('../trajet/lieux.js').Choix | null) => void} */
function preparerEcran(w) {
  choixLieu = w;
  $('#srchT').textContent = w
    ? { from: 'Choisir le départ', to: "Choisir l'arrivée", etape: 'Choisir une étape' }[w]
    : 'Chercher';
  $('#srchBack').textContent = w ? '← Retour' : '← Carte';
  $('#vList').classList.toggle('choix', !!w);
  if (w) $('#q').value = $('#kind').value = $('#etat').value = '';
  actualiser();
}
// écran quitté sans choisir (onglet, bouton retour du téléphone) : il redevient l'écran Chercher
ecouter('ecran', pv => pv !== 'vList' && choixLieu && preparerEcran(null));
ecouter('ecran', pv => pv === 'vList' && listeARefaire && afficherListe());
ecouter('liste', afficherListe);
// Recherche : champs, liste et boutons, posés une fois par initialiserChercher() (appelée par js/main.js)
export function initialiserChercher() {
  $('#q').addEventListener('input', actualiser);
  $('#list').addEventListener('click', (/** @type {any} */ e) => {
    const s = e.target.closest('summary');
    if (s) {
      const d = s.parentElement;
      if (d.open) deplies.delete(d.dataset.g);
      else deplies.add(d.dataset.g);
      return;
    }
    const b = e.target.closest('[data-vide]');
    if (b) {
      if (b.dataset.vide === 'filtre') $('#kind').value = $('#etat').value = '';
      else $('#q').value = '';
      actualiser();
      $('#q').focus();
      return;
    }
    const info = e.target.closest('[data-info]');
    if (info) {
      const id = info.dataset.info;
      if (id.startsWith('v')) return ouvrirDepuisCarte(id, id === 'vSos' ? '' : '#contenu');
      afficherEcran('vMe');
      const partie = $('#' + id);
      (partie.matches('details') ? partie : partie.querySelector('details')).open = true;
      partie.scrollIntoView();
      partie.querySelector('summary').focus({ preventScroll: true });
      return;
    }
    const l = choixLieu && e.target.closest('[data-lieu], [data-act="show"]');
    if (!l) return;
    e.stopPropagation(); // la ligne choisit le lieu au lieu d'ouvrir sa fiche (js/carte/fiche.js)
    if (l.dataset.lieu) choisirValeur(choixLieu, l.dataset.lieu);
    else choisirLieuDepuis(choixLieu, l.dataset.id);
    const etape = choixLieu === 'etape';
    revenirAuTrajet();
    if (!etape) signaler('trajet-change');
  });
  /** @type {NodeListOf<any>} */ (document.querySelectorAll('[data-chercher]')).forEach(b => {
    b.onclick = () => {
      ouvrirDepuisCarte('vList', '#q');
      preparerEcran(b.dataset.chercher);
    };
  });
  $('#srchBtn').onclick = () => {
    preparerEcran(null);
    ouvrirDepuisCarte('vList');
  };
  $('#srchBack').onclick = () => (choixLieu ? revenirAuTrajet() : retourCarte('#srchBtn'));
  $('#etat').addEventListener('change', afficherListe);
  $('#sort').addEventListener('change', afficherListe);
  $('#kind').addEventListener('change', afficherListe);
  // pastilles de couleur : un raccourci vers le menu « Afficher » ; un second toucher revient à « Tout »
  const marquer = () =>
    document.querySelectorAll('#puces button').forEach(b => {
      b.setAttribute('aria-pressed', String(/** @type {any} */ (b).dataset.kind === $('#kind').value));
    });
  $('#kind').addEventListener('change', marquer);
  ecouter('ecran', pv => pv === 'vList' && marquer());
  $('#puces').addEventListener('click', (/** @type {any} */ e) => {
    const b = /** @type {any} */ (e.target).closest('[data-kind]');
    if (!b) return;
    if (!$('#kind').options.length) return;
    $('#kind').value = $('#kind').value === b.dataset.kind ? '' : b.dataset.kind;
    $('#kind').dispatchEvent(new Event('change'));
  });
}
