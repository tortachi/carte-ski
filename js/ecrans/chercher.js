/*
 * Écran « Chercher » : liste des pistes, remontées et points.
 */
import { CN, GR } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, html, key, km, raw } from '../base/outils.js';
import { done, fav, LI, PI, PO } from '../etat.js';
/* ================= Chercher ================= */
export function renderList() {
  const q = key($('#q').value || '');
  const m = s => key(s || '').includes(q);
  const so = $('#sort').value;
  const prow = p =>
    html`<div class="item">
      <button type="button" class="nm" data-act="show" data-id="${p.id}">
        <b><span class="k-${p.c} dot"></span>${p.n}</b
        ><small
          >${CN[p.c]} · ${km(p.L)} · ${p.dz} m D- · max ${p.max} %${p.g && GR[p.g] ? ' · ' + GR[p.g] : ''}</small
        ></button
      ><button class="tg f" aria-label="Favori" aria-pressed="${fav.has(p.id)}" data-act="fav" data-id="${p.id}">
        ${fav.has(p.id) ? '★' : '☆'}</button
      ><button class="tg d" aria-label="Faite" aria-pressed="${done.has(p.id)}" data-act="done" data-id="${p.id}">
        ✓
      </button>
    </div>`;
  const orow = (x, sub) =>
    html`<div class="item">
      <button type="button" class="nm" data-act="show" data-id="${x.id}"><b>${x.n}</b><small>${sub}</small></button
      ><button class="tg f" aria-label="Favori" aria-pressed="${fav.has(x.id)}" data-act="fav" data-id="${x.id}">
        ${fav.has(x.id) ? '★' : '☆'}
      </button>
    </div>`;
  const srt = so === 'n' ? (a, b) => a.n.localeCompare(b.n, 'fr') : (a, b) => b[so] - a[so];
  const h = [];
  if (so === 'n') {
    for (const c of ['n', 'r', 'f', 'b', 'v']) {
      const ps = PI.filter(p => p.n && p.c === c && m(p.n)).sort(srt);
      if (ps.length)
        h.push(
          html`<div class="grp">
            <h3><span class="k-${c} dot"></span>${CN[c]}${c === 'f' ? '' : 's'} (${ps.length})</h3>
            ${ps.map(prow)}
          </div>`
        );
    }
  } else {
    const ps = PI.filter(p => p.n && m(p.n))
      .sort(srt)
      .slice(0, 80);
    h.push(
      html`<div class="grp">
        <h3>Pistes par ${$('#sort').selectedOptions[0].text.toLowerCase()}</h3>
        ${ps.map(prow)}
      </div>`
    );
  }
  const ls = LI.filter(l => l.t !== 'Tapis' && !l.hide && m(l.n)).sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  if (ls.length && (q || so === 'n'))
    h.push(
      html`<div class="grp">
        <h3>Remontées (${ls.length})</h3>
        ${ls.map(l => orow(l, l.t + ' · +' + (l.top - l.bot) + ' m · ' + km(l.L)))}
      </div>`
    );
  const rs = PO.filter(o => o.t === 'resto' && o.n && m(o.n)).sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  if (rs.length && q)
    h.push(
      html`<div class="grp">
        <h3>Restaurants (${rs.length})</h3>
        ${rs.map(o => orow(o, o.vil ? 'Restaurant du village' : "Restaurant d'altitude"))}
      </div>`
    );
  $('#list').innerHTML = h.length ? html`${h}` : raw('<p class="lead">Aucun résultat.</p>');
}
$('#q').addEventListener('input', () => {
  const e = !$('#q').value.trim();
  $('.nearbox').hidden = !e;
  renderList();
});
$('#sort').addEventListener('change', renderList);
ecouter('liste', renderList);
