/*
 * Petits outils partagés par tous les modules : sélecteur $, échappement HTML (esc),
 * clé de recherche sans accents (key), lecture/écriture du stockage local (load/save),
 * contrôles de format (isHM, isDay), conversions d'heures (toMin, fmt) et de distances (km, dur).
 * Les heures sont manipulées en minutes depuis minuit (540 = 9:00).
 */
/* ================= Outils ================= */
const $ = s => document.querySelector(s);
const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const key = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const load = (k, d) => {
  try {
    const v = JSON.parse(localStorage.getItem(k));
    return v ?? d;
  } catch (e) {
    return d;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch (e) {
    return false;
  }
};
const isHM = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const isDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(new Date(d + 'T12:00'));
// coupe un texte à n caractères sans casser un emoji (String.slice coupe au milieu des paires)
const cut = (s, n) => [...String(s ?? '')].slice(0, n).join('');
const arr = v => (Array.isArray(v) ? v : []);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const pick = (v, ok, d) => (ok.includes(v) ? v : d);
const toMin = t => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '');
  return m ? +m[1] * 60 + +m[2] : null;
};
const fmt = m => {
  m = Math.round(m);
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
};
const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const depDefault = () => {
  const m = nowMin();
  return m < OPEN || m > DEP_MAX ? 540 : m;
};
const km = L => (L >= 1000 ? (L / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(L / 10) * 10 + ' m');
const dur = s => {
  const m = Math.round(s / 60);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
};
