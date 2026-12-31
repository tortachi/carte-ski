// @ts-check
/*
 * Compléments des fiches : durée à son rythme, long plat et avis d'une piste ; soleil et notes d'un restaurant.
 */
import { dureeTexte, heureTexte, html } from '../base/outils.js';
import { avisPiste } from '../donnees/notes-pistes.js';
import { blocNoteResto } from '../donnees/notes-restos.js';
import { PISTES, REGLAGES } from '../etat.js';
import { dureePiste, plusLongPlat } from '../logique/detail-piste.js';
import { soleilPiste } from '../logique/gouts.js';
/** @typedef {import('../etat.js').Element} Element */
/** @type {(it: any) => string} */
export function plusPiste(it) {
  const plat = plusLongPlat(it.pr, it.pL || it.L),
    avis = '★'.repeat(avisPiste(it.id).e);
  return html`<p class="small">
    ${dureeTexte(Math.max(60, dureePiste(it, REGLAGES.pace)))} environ à votre
    rythme.${plat ? html` <b>Long plat d'environ ${plat} m</b> : gardez de la vitesse, surtout en snowboard.` : ''}
    ${avis ? html` Mon avis : ${avis}.` : ''}
  </p>`;
}
const PRES = 20; // 200 m : au-delà, l'ombre de la piste ne dit rien du restaurant
/** Heures de soleil au restaurant, d'après la piste la plus proche. @type {(it: Element) => string} */
function soleilResto(it) {
  let d = PRES,
    sun = '';
  for (const p of PISTES)
    for (const s of p.sun ? p.s : [])
      for (let i = 0; i < s.length; i += 2) {
        const e = Math.hypot(s[i] - it.x, s[i + 1] - it.y);
        if (e < d) [d, sun] = [e, p.sun || ''];
      }
  if (!sun) return '';
  const heures = [];
  for (let m = 480; m <= 1080; m += 30) if (soleilPiste(sun, m) >= 0.6) heures.push(m);
  return html`<p class="small">
    ${heures.length ? html`Soleil de <b>${heureTexte(heures[0])}</b> à <b>${heureTexte(heures[heures.length - 1])}</b> environ` : 'Peu de soleil'},
    d'après le relief au printemps et la piste voisine. Ni nuages, ni bâtiments.
  </p>`;
}
/** @type {(it: Element, id: string) => string} */
export const plusResto = (it, id) => html`${it.vil ? '' : soleilResto(it)}${blocNoteResto(id)}`;
