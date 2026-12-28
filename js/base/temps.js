// @ts-check
/*
 * Heure de la station (Europe/Paris), quel que soit le fuseau réglé sur le téléphone, et mode essai
 * (l'appli se croit un autre jour). Horaires des remontées, météo et traces GPS restent justes même si le
 * téléphone est réglé sur un autre fuseau horaire.
 */
import { lireBrut, lireJson } from './stockage.js';
/* ---- Heure de la station (Europe/Paris), quel que soit le fuseau réglé sur le téléphone ---- */
export const FUSEAU = 'Europe/Paris';
const FORMAT_PARIS = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSEAU,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});
/* Mode essai (Séjour › Mode essai) : l'appli se croit à un autre jour, pour l'essayer avant le séjour.
 * DECALAGE_ESSAI = décalage en millisecondes ajouté à l'horloge du téléphone ; l'heure avance ensuite normalement.
 * Seules la date et l'heure « de la station » sont décalées : les délais (météo vieille d'une heure,
 * dernière sauvegarde…) restent comptés en vrai temps. */
export let DECALAGE_ESSAI = 0;
{
  const s = lireJson(lireBrut('tvi3.sim'));
  if (s && Number.isFinite(s.off)) DECALAGE_ESSAI = s.off;
}
/** heure du téléphone en millisecondes, décalée en mode essai @type {() => number} */
export const maintenant = () => Date.now() + DECALAGE_ESSAI;
// { year, month, day, hour, minute, second } à Paris pour l'instant t (millisecondes)
/** @type {(t?: number) => Record<string, number>} */
const partiesParis = (t = maintenant()) => {
  /** @type {Record<string, number>} */
  const o = {};
  for (const p of FORMAT_PARIS.formatToParts(t)) if (p.type !== 'literal') o[p.type] = +p.value;
  return o;
};
// jour « AAAA-MM-JJ » à Paris
/** jour à Paris « AAAA-MM-JJ » de l'instant t (ms) @type {(t?: number) => string} */
export const jourDe = (t = maintenant()) => {
  const o = partiesParis(t);
  return o.year + '-' + String(o.month).padStart(2, '0') + '-' + String(o.day).padStart(2, '0');
};
// secondes depuis minuit à Paris
/** secondes depuis minuit à Paris @type {(t?: number) => number} */
export const secondesDe = (t = maintenant()) => {
  const o = partiesParis(t);
  return o.hour * 3600 + o.minute * 60 + o.second;
};
/** heure de la station (mode essai compris) dans une Date dont getDay(), getHours()… donnent l'heure de Paris
 * @type {(t?: number) => Date} */
export const dateStation = t => {
  const o = partiesParis(t);
  return new Date(o.year, o.month - 1, o.day, o.hour, o.minute, o.second);
};
/** @type {() => number} */
export const minutesMaintenant = () => Math.floor(secondesDe() / 60);
// jour « AAAA-MM-JJ » décalé de n jours (calcul sur le calendrier, sans souci de changement d'heure)
/** @type {(d: string, n: number) => string} */
export const ajouterJours = (d, n) => {
  const t = new Date(d + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
// décalage de l'heure de Paris sur l'heure universelle à l'instant t (millisecondes : 1 h l'hiver, 2 h l'été)
/** @type {(t: number) => number} */
const decalageParis = t => {
  const o = partiesParis(t);
  return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - Math.floor(t / 1000) * 1000;
};
// instant (millisecondes) correspondant au jour d à sec secondes après minuit, heure de Paris.
// Le décalage est relu à l'instant trouvé : pris une seule fois, il était faux d'une heure les nuits de
// changement d'heure (le 28 mars 2027 à 1 h, on trouvait 0 h).
/** instant (ms) du jour d à sec secondes après minuit, heure de Paris @type {(d: string, sec: number) => number} */
export const heureParis = (d, sec) => {
  const g = Date.parse(d + 'T00:00:00Z') + sec * 1000;
  return g - decalageParis(g - decalageParis(g));
};
// jour « AAAA-MM-JJ » à Paris aujourd'hui, et demain
/** @type {() => string} */
export const aujourdhui = () => jourDe();
/** @type {() => string} */
export const demain = () => ajouterJours(aujourdhui(), 1);
