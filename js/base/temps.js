/*
 * Heure de la station (Europe/Paris), quel que soit le fuseau réglé sur le téléphone, et mode essai
 * (l'appli se croit un autre jour). Horaires des remontées, météo et traces GPS restent justes même si le
 * téléphone est réglé sur un autre fuseau horaire.
 */
import { lireBrut } from './stockage.js';
/* ---- Heure de la station (Europe/Paris), quel que soit le fuseau réglé sur le téléphone ---- */
export const TZ = 'Europe/Paris';
const PARIS = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});
/* Mode essai (Séjour › Mode essai) : l'appli se croit à un autre jour, pour l'essayer avant le séjour.
 * SIM = décalage en millisecondes ajouté à l'horloge du téléphone ; l'heure avance ensuite normalement.
 * Seules la date et l'heure « de la station » sont décalées : les délais (météo vieille d'une heure,
 * dernière sauvegarde…) restent comptés en vrai temps. */
export let SIM = 0;
try {
  const s = JSON.parse(lireBrut('tvi3.sim'));
  if (s && Number.isFinite(s.off)) SIM = s.off;
} catch (e) {}
export const nowT = () => Date.now() + SIM;
// { year, month, day, hour, minute, second } à Paris pour l'instant t (millisecondes)
const parisParts = (t = nowT()) => {
  const o = {};
  for (const p of PARIS.formatToParts(t)) if (p.type !== 'literal') o[p.type] = +p.value;
  return o;
};
// jour « AAAA-MM-JJ » à Paris
export const dayOf = (t = nowT()) => {
  const o = parisParts(t);
  return o.year + '-' + String(o.month).padStart(2, '0') + '-' + String(o.day).padStart(2, '0');
};
// secondes depuis minuit à Paris
export const secOf = (t = nowT()) => {
  const o = parisParts(t);
  return o.hour * 3600 + o.minute * 60 + o.second;
};
export const nowMin = () => Math.floor(secOf() / 60);
// jour « AAAA-MM-JJ » décalé de n jours (calcul sur le calendrier, sans souci de changement d'heure)
export const addDays = (d, n) => {
  const t = new Date(d + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
// décalage de l'heure de Paris sur l'heure universelle à l'instant t (millisecondes : 1 h l'hiver, 2 h l'été)
const parisOff = t => {
  const o = parisParts(t);
  return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - Math.floor(t / 1000) * 1000;
};
// instant (millisecondes) correspondant au jour d à sec secondes après minuit, heure de Paris.
// Le décalage est relu à l'instant trouvé : pris une seule fois, il était faux d'une heure les nuits de
// changement d'heure (le 28 mars 2027 à 1 h, on trouvait 0 h).
export const parisTime = (d, sec) => {
  const g = Date.parse(d + 'T00:00:00Z') + sec * 1000;
  return g - parisOff(g - parisOff(g));
};
// jour « AAAA-MM-JJ » à Paris aujourd'hui, et demain
export const todayStr = () => dayOf();
export const tomorrowStr = () => addDays(todayStr(), 1);
