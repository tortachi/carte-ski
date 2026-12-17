/*
 * Partage d'un point par lien (rendez-vous, position).
 */
import { PRJ } from '../base/constantes.js';
import { signaler } from '../base/evenements.js';
import { cut, HOSTED, toast } from '../base/outils.js';
import { focusOn } from '../carte/deplacement.js';
import { ouvrirFiche } from '../carte/panneau.js';
import { unPRJ } from '../carte/relief.js';
import { mine, persist, RDV_IN } from '../etat.js';
/* ================= Partage d'un point ================= */
export async function shareXY(n, x, y) {
  const [lo, la] = unPRJ(x, y);
  const ll = la.toFixed(5) + ',' + lo.toFixed(5);
  const apple = `https://maps.apple.com/?ll=${ll}&q=${encodeURIComponent(n)}`;
  const url = HOSTED ? `${location.origin}${location.pathname}?pt=${ll}&n=${encodeURIComponent(n)}` : apple;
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
    toast('Lien copié');
  } catch (e) {
    toast(text);
  }
}
export function readShared() {
  try {
    const q = new URLSearchParams(location.search);
    const pt = q.get('pt');
    if (!pt) return;
    const [la, lo] = pt.split(',').map(Number);
    if (!isFinite(la) || !isFinite(lo)) return;
    const n = cut(q.get('n') || 'Point partagé', 40);
    const [x, y] = PRJ(lo, la);
    if (x < -3000 || x > 5000 || y < -3000 || y > 5000) {
      history.replaceState(null, '', location.pathname);
      toast('Point reçu hors du domaine skiable');
      return;
    }
    const id = 'sh' + Math.round(la * 1e5) + '_' + Math.round(lo * 1e5);
    if (!mine.some(m => m.id === id)) {
      mine.push({ id, n, t: 'rdv', x, y, own: 1, ts: 'reçu le ' + new Date().toLocaleDateString('fr-FR') });
      persist();
      signaler('mes-points');
    }
    history.replaceState(null, '', location.pathname);
    setTimeout(() => {
      if (RDV_IN) return;
      focusOn(x, y, 5);
      ouvrirFiche(id);
    }, 300);
  } catch (e) {}
}
