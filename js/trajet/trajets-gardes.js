// @ts-check
/*
 * Trajets favoris du formulaire « Aller à… » : un départ et une arrivée repris d'un appui (tvi3.trajets).
 * Une remontée y est gardée par son identifiant : son rang change quand les données changent.
 */
import { ecouter, signaler } from '../base/evenements.js';
import { $, avertir, html, objet, tableau } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { REMONTEES } from '../etat.js';
import { lieuxEnPlus, remplirLieux } from './lieux.js';
const CLE = 'tvi3.trajets',
  MAX = 6;
// un trajet gardé : { de, deNom, a, aNom }
/** @type {(v: string) => string} */
const stable = v => v.replace(/^(l[tb]):(\d+)$/, (t, s, i) => (REMONTEES[+i] ? `${s}:${REMONTEES[+i].id}` : t));
/** @type {(v: string) => string} */
function actuel(v) {
  const [, s, id] = /^(l[tb]):(.+)$/.exec(v) ?? [];
  if (!s) return v;
  const i = REMONTEES.findIndex(l => l.id === id);
  return i < 0 ? '' : `${s}:${i}`;
}
/** @type {() => any[]} */
const gardes = () =>
  tableau(lire(CLE, []))
    .map(objet)
    .filter(t => ['de', 'deNom', 'a', 'aNom'].every(k => typeof t[k] === 'string'))
    .slice(0, MAX);
/** @type {(sel: any) => string} */
const nomChoisi = sel => sel.selectedOptions[0]?.text.replace(/ \((haut|bas), .*\)$/, ' ($1)') ?? '';
function afficher() {
  const g = gardes();
  $('#rGardes').innerHTML = html`${g.map(
      (t, i) =>
        html`<span class="garde"
          ><button type="button" class="btn ghost sm" data-garde="${i}">${t.deNom} → ${t.aNom}</button
          ><button
            type="button"
            class="btn ghost sm"
            data-oublier="${i}"
            aria-label="Retirer le trajet ${t.deNom} → ${t.aNom}"
          >
            ×
          </button></span
        >`
    )}<button type="button" class="lnk" data-garder>Garder ce trajet</button>`;
}
/** @param {any} e */
function clic(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const g = gardes();
  if (b.dataset.garde) {
    const t = g[+b.dataset.garde],
      de = actuel(t.de),
      a = actuel(t.a);
    lieuxEnPlus.from = [de, t.deNom];
    lieuxEnPlus.to = [a, t.aNom];
    remplirLieux();
    $('#rFrom').value = de;
    $('#rTo').value = a;
    if (!de || !a) return void avertir('Un des deux lieux n’existe plus : choisissez-en un autre');
    return signaler('trajet');
  }
  if (b.dataset.oublier)
    ecrire(
      CLE,
      g.filter((_, i) => i !== +b.dataset.oublier)
    );
  else {
    const de = $('#rFrom').value,
      a = $('#rTo').value;
    if (!de || !a) return void avertir('Choisissez d’abord le départ et l’arrivée');
    if (g.length >= MAX) return void avertir(`${MAX} trajets au plus : retirez-en un d’abord`);
    const t = { de: stable(de), deNom: nomChoisi($('#rFrom')), a: stable(a), aNom: nomChoisi($('#rTo')) };
    if (!g.some(x => x.de === t.de && x.a === t.a) && !ecrire(CLE, [...g, t])) return;
    avertir('Trajet gardé');
  }
  afficher();
}
ecouter('sejour', () => REMONTEES.length && afficher());
export function initialiserTrajetsGardes() {
  $('#rGardes').addEventListener('click', clic);
  afficher();
}
