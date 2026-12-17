/*
 * Écran « Chercher » : liste des pistes, remontées et points.
 */
import { NOM_COULEUR, NOM_GROUPE, TYPES_DAMAGE } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, brut, cle, distanceTexte, html } from '../base/outils.js';
import { faites, favoris, PISTES, POINTS, REMONTEES } from '../etat.js';
/* ================= Chercher ================= */
const ORDRE_PISTES = ['n', 'r', 'f', 'h', 'b', 'v'];
const ORDRE_REMONTEES = ['Téléphérique', 'Funiculaire', 'Télécabine', 'Télésiège', 'Téléski'];
const remonteeListee = l => l.t !== 'Tapis' && !l.hide;
const pluriel = t => (t === 'Fil neige' ? 'Fils neige' : t + 's');
// menu « Afficher » : tout, une couleur de piste, ou un type de remontée (« p:r », « l:Télésiège »…)
function remplirMenuAfficher() {
  const sel = $('#kind'),
    v = sel.value,
    nb = (n, a) => `${n} (${a.length})`,
    opt = (val, txt) => html`<option value="${val}">${txt}</option>`,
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
export function afficherListe() {
  if (!$('#kind').options.length) remplirMenuAfficher();
  const q = cle($('#q').value || '');
  const m = s => cle(s || '').includes(q);
  const so = $('#sort').value;
  // filtre du menu « Afficher » : k = '' (tout), 'p' (pistes d'une couleur) ou 'l' (remontées) ; v = couleur ou type
  const [k, v] = ($('#kind').value || '').split(':'),
    voirPistes = k !== 'l',
    voirRemontees = k !== 'p',
    filtre = !!k;
  const prow = p =>
    html`<div class="item">
      <button type="button" class="nm" data-act="show" data-id="${p.id}">
        <b><span class="k-${p.c} dot"></span>${p.n}</b
        ><small
          >${NOM_COULEUR[p.c]} · ${distanceTexte(p.L)} · ${p.dz} m D- · max ${p.max}
          %${p.g && TYPES_DAMAGE[p.g] ? ' · ' + TYPES_DAMAGE[p.g] : ''}</small
        ></button
      ><button class="tg f" aria-label="Favori" aria-pressed="${favoris.has(p.id)}" data-act="fav" data-id="${p.id}">
        ${favoris.has(p.id) ? '★' : '☆'}</button
      ><button class="tg d" aria-label="Faite" aria-pressed="${faites.has(p.id)}" data-act="done" data-id="${p.id}">
        ✓
      </button>
    </div>`;
  const orow = (x, sub) =>
    html`<div class="item">
      <button type="button" class="nm" data-act="show" data-id="${x.id}"><b>${x.n}</b><small>${sub}</small></button
      ><button class="tg f" aria-label="Favori" aria-pressed="${favoris.has(x.id)}" data-act="fav" data-id="${x.id}">
        ${favoris.has(x.id) ? '★' : '☆'}
      </button>
    </div>`;
  const srt = so === 'n' ? (a, b) => a.n.localeCompare(b.n, 'fr') : (a, b) => b[so] - a[so];
  const h = [];
  if (voirPistes && so === 'n') {
    for (const c of k === 'p' ? [v] : ORDRE_PISTES) {
      const ps = PISTES.filter(p => p.n && p.c === c && m(p.n)).sort(srt);
      if (ps.length)
        h.push(
          html`<div class="grp">
            <h3><span class="k-${c} dot"></span>${NOM_GROUPE[c]} (${ps.length})</h3>
            ${ps.map(prow)}
          </div>`
        );
    }
  } else if (voirPistes) {
    const ps = PISTES.filter(p => p.n && m(p.n) && (k !== 'p' || p.c === v))
      .sort(srt)
      .slice(0, 80);
    h.push(
      html`<div class="grp">
        <h3>Pistes par ${$('#sort').selectedOptions[0].text.toLowerCase()}</h3>
        ${ps.map(prow)}
      </div>`
    );
  }
  const ls = REMONTEES.filter(l => remonteeListee(l) && m(l.n) && (!v || k !== 'l' || l.t === v)).sort((a, b) =>
    a.n.localeCompare(b.n, 'fr')
  );
  if (voirRemontees && ls.length && (q || so === 'n' || k === 'l'))
    h.push(
      html`<div class="grp">
        <h3>${k === 'l' && v ? pluriel(v) : 'Remontées'} (${ls.length})</h3>
        ${ls.map(l => orow(l, l.t + ' · +' + (l.top - l.bot) + ' m · ' + distanceTexte(l.L)))}
      </div>`
    );
  const rs = POINTS.filter(o => o.t === 'resto' && o.n && m(o.n)).sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  if (!filtre && rs.length && q)
    h.push(
      html`<div class="grp">
        <h3>Restaurants (${rs.length})</h3>
        ${rs.map(o => orow(o, o.vil ? 'Restaurant du village' : "Restaurant d'altitude"))}
      </div>`
    );
  $('#list').innerHTML = h.length ? html`${h}` : brut('<p class="lead">Aucun résultat.</p>');
}
$('#q').addEventListener('input', () => {
  const e = !$('#q').value.trim();
  $('.nearbox').hidden = !e;
  afficherListe();
});
$('#sort').addEventListener('change', afficherListe);
$('#kind').addEventListener('change', afficherListe);
ecouter('liste', afficherListe);
