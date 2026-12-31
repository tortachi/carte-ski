// @ts-check
/*
 * Compléments du carnet, calculés à l'ouverture : journées côte à côte, record par piste, attente par remontée et
 * séjours passés.
 */
import { distanceTexte, dureeTexte, html, squelette } from '../base/outils.js';
import { PISTES, REMONTEES } from '../etat.js';
import { lireTrace } from '../gps/trace-stockage.js';
import { joursAvecTrace } from '../gps/traces.js';
import { attentes, passagesPiste } from '../logique/passages.js';
import { regrouperSejours } from '../logique/sejours.js';
import { statsDesJours } from './carnet.js';
const jourCourt = (/** @type {string} */ d) =>
  new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' });
/** @type {(entetes: string[], lignes: any[][]) => string} */
const tableauHTML = (entetes, lignes) =>
  html`<div class="defile">
    <table class="tab">
      <thead>
        <tr>
          ${entetes.map(e => html`<th scope="col">${e}</th>`)}
        </tr>
      </thead>
      <tbody>
        ${lignes.map(
          l =>
            html`<tr>
              ${l.map((c, i) => (i ? html`<td>${c}</td>` : html`<th scope="row">${c}</th>`))}
            </tr>`
        )}
      </tbody>
    </table>
  </div>`;
/** @type {(dz: number) => string} */
const metres = dz => Math.round(dz).toLocaleString('fr-FR') + ' m';
const VIDE_GPS = html`<p class="small">Enregistrez une trace GPS sur la carte pour voir ces chiffres.</p>`;
/** Dénivelé d'un jour : le plus grand des deux, pistes cochées ou GPS. @type {(D: Awaited<ReturnType<typeof statsDesJours>>[string]) => number} */
const descendu = D =>
  Math.max(
    D.p.reduce((a, p) => a + p.dz, 0),
    D.trk?.desc ?? 0
  );

/** @type {Record<string, () => string | Promise<string>>} */
const PARTIES = {
  async jours() {
    const J = await statsDesJours(),
      ks = Object.keys(J).sort();
    if (ks.length < 2) return html`<p class="small">Il faut au moins deux journées dans le carnet.</p>`;
    return tableauHTML(
      ['Jour', 'Pistes', 'Dénivelé', 'Distance', 'Max', 'Durée'],
      ks.map(d => {
        const { u, trk } = J[d];
        return [
          jourCourt(d),
          u?.length ?? 0,
          metres(descendu(J[d])),
          trk ? distanceTexte(trk.dist) : '–',
          trk?.vmax ? Math.round(trk.vmax) + ' km/h' : '–',
          trk?.dur ? dureeTexte(trk.dur) : '–'
        ];
      })
    );
  },
  pistes() {
    /** @type {Map<string, { n: string, f: number, t: number }>} */
    const m = new Map(),
      // d'un seul tenant et assez longue : sinon le chrono ne veut rien dire
      lignes = PISTES.filter(p => p.n && p.s.length === 1 && p.L >= 400).map(p => ({
        n: p.id,
        t: p.n,
        L: p.L,
        s: p.s[0]
      }));
    for (const d of joursAvecTrace()) {
      const points = lireTrace(d);
      for (const l of lignes)
        for (const t of passagesPiste(points, l)) {
          const x = m.get(l.n);
          m.set(l.n, { n: l.t, f: (x?.f ?? 0) + 1, t: Math.min(t, x?.t ?? Infinity) });
        }
    }
    if (!m.size) return VIDE_GPS;
    return html`${tableauHTML(
        ['Piste', 'Fois', 'Meilleur temps'],
        [...m.values()]
          .sort((a, b) => b.f - a.f || a.n.localeCompare(b.n, 'fr'))
          .map(x => [x.n, x.f, dureePrecise(x.t)])
      )}
      <p class="small">
        Pistes suivies de haut en bas, d'un seul tenant. Les pistes ouvertes à tous ne sont pas un circuit : restez
        maître de votre vitesse.
      </p>`;
  },
  attente() {
    /** @type {Map<string, number[]>} */
    const m = new Map();
    for (const d of joursAvecTrace())
      for (const a of attentes(lireTrace(d), /** @type {any} */ (REMONTEES))) m.set(a.n, [...(m.get(a.n) ?? []), a.s]);
    if (!m.size) return VIDE_GPS;
    const moyenne = (/** @type {number[]} */ l) => l.reduce((a, b) => a + b, 0) / l.length;
    return html`${tableauHTML(
        ['Remontée', 'Fois', 'Moyenne', 'Au plus'],
        [...m]
          .sort((a, b) => moyenne(b[1]) - moyenne(a[1]))
          .map(([n, l]) => [n, l.length, dureePrecise(moyenne(l)), dureePrecise(Math.max(...l))])
      )}
      <p class="small">Temps passé à moins de 80 m du départ, pauses sur place comprises.</p>`;
  },
  async sejours() {
    const J = await statsDesJours(),
      s = regrouperSejours(Object.keys(J));
    if (!s.length) return html`<p class="small">Aucune journée dans le carnet.</p>`;
    return tableauHTML(
      ['Séjour', 'Jours', 'Pistes', 'Dénivelé'],
      s.map(l => [
        l.length > 1 ? `${jourCourt(l[0])} – ${jourCourt(l[l.length - 1])}` : jourCourt(l[0]),
        l.length,
        new Set(l.flatMap(d => J[d].p.map(p => p.n || p.id))).size,
        metres(l.reduce((a, d) => a + descendu(J[d]), 0))
      ])
    );
  }
};
/** @type {(s: number) => string} */
const dureePrecise = s => `${Math.floor(s / 60)} min ${String(Math.round(s) % 60).padStart(2, '0')}`;
export function initialiserCarnetPlus() {
  document.querySelectorAll('[data-carnet]').forEach(x => {
    const d = /** @type {any} */ (x);
    d.addEventListener('toggle', async () => {
      if (!d.open) return;
      const z = d.lastElementChild;
      z.innerHTML = squelette('Calcul…', 2);
      await new Promise(r => setTimeout(r)); // le dessin passe avant le calcul
      z.innerHTML = html`${await PARTIES[d.dataset.carnet]()}`;
    });
  });
}
