/*
 * Écran « Chercher » : liste des pistes, remontées et points.
 */
import { NOM_COULEUR, TYPES_DAMAGE } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, brut, cle, distanceTexte, html } from '../base/outils.js';
import { faites, favoris, PISTES, POINTS, REMONTEES } from '../etat.js';
/* ================= Chercher ================= */
export function afficherListe() {
  const q = cle($('#q').value || '');
  const m = s => cle(s || '').includes(q);
  const so = $('#sort').value;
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
  if (so === 'n') {
    for (const c of ['n', 'r', 'f', 'b', 'v']) {
      const ps = PISTES.filter(p => p.n && p.c === c && m(p.n)).sort(srt);
      if (ps.length)
        h.push(
          html`<div class="grp">
            <h3><span class="k-${c} dot"></span>${NOM_COULEUR[c]}${c === 'f' ? '' : 's'} (${ps.length})</h3>
            ${ps.map(prow)}
          </div>`
        );
    }
  } else {
    const ps = PISTES.filter(p => p.n && m(p.n))
      .sort(srt)
      .slice(0, 80);
    h.push(
      html`<div class="grp">
        <h3>Pistes par ${$('#sort').selectedOptions[0].text.toLowerCase()}</h3>
        ${ps.map(prow)}
      </div>`
    );
  }
  const ls = REMONTEES.filter(l => l.t !== 'Tapis' && !l.hide && m(l.n)).sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  if (ls.length && (q || so === 'n'))
    h.push(
      html`<div class="grp">
        <h3>Remontées (${ls.length})</h3>
        ${ls.map(l => orow(l, l.t + ' · +' + (l.top - l.bot) + ' m · ' + distanceTexte(l.L)))}
      </div>`
    );
  const rs = POINTS.filter(o => o.t === 'resto' && o.n && m(o.n)).sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  if (rs.length && q)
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
ecouter('liste', afficherListe);
