// @ts-check
/*
 * Partage d'un point par lien (rendez-vous, position).
 */
import { projeter } from '../base/constantes.js';
import { signaler } from '../base/evenements.js';
import { avertir, EN_LIGNE_HTTPS, nomSur } from '../base/outils.js';
import { centrerSur } from '../carte/deplacement.js';
import { ouvrirFiche } from '../carte/panneau.js';
import { deprojeter } from '../carte/relief.js';
import { enregistrerChoix, mesPoints, RENDEZ_VOUS_RECU } from '../etat.js';
import { validerPositionGps } from '../logique/gps.js';
/* ================= Partage d'un point ================= */
/** @type {(n: string, x: number, y: number) => Promise<void>} */
export async function partagerPoint(n, x, y) {
  const [lo, la] = deprojeter(x, y);
  const ll = la.toFixed(5) + ',' + lo.toFixed(5);
  const apple = `https://maps.apple.com/?ll=${ll}&q=${encodeURIComponent(n)}`;
  const url = EN_LIGNE_HTTPS ? `${location.origin}${location.pathname}?pt=${ll}&n=${encodeURIComponent(n)}` : apple;
  const text = `${n} : ${ll}`;
  try {
    if (navigator.share) {
      await navigator.share({ title: n, text, url });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text + ' ' + url);
    avertir('Lien copié');
  } catch (e) {
    avertir(text);
  }
}
export function lirePointPartage() {
  try {
    const q = new URLSearchParams(location.search);
    const pt = q.get('pt');
    if (!pt) return;
    const [la, lo] = pt.split(',').map(Number);
    const now = Date.now();
    if (!validerPositionGps({ latitude: la, longitude: lo, timestamp: now }, now)) return;
    const n = nomSur(q.get('n'), 40, 'Point partagé');
    const [x, y] = projeter(lo, la);
    if (x < -3000 || x > 5000 || y < -3000 || y > 5000) {
      history.replaceState(null, '', location.pathname);
      avertir('Point reçu hors du domaine skiable');
      return;
    }
    const id = 'sh' + Math.round(la * 1e5) + '_' + Math.round(lo * 1e5);
    if (!mesPoints.some((/** @type {{ id: string }} */ m) => m.id === id)) {
      mesPoints.push({ id, n, t: 'rdv', x, y, own: 1, ts: 'reçu le ' + new Date().toLocaleDateString('fr-FR') });
      enregistrerChoix();
      signaler('mes-points');
    }
    history.replaceState(null, '', location.pathname);
    setTimeout(() => {
      if (RENDEZ_VOUS_RECU) return;
      centrerSur(x, y, 5);
      ouvrirFiche(id);
    }, 300);
  } catch (e) {}
}
