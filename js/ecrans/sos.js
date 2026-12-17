/*
 * Écran SOS : position à donner aux secours, piste et remontée les plus proches.
 */
import { CN } from '../base/constantes.js';
import { $, GEO, html, IOS, km, raw, toast } from '../base/outils.js';
import { nearestLift, nearestPiste } from '../carte/geometrie.js';
import { heights, unPRJ, zAt } from '../carte/relief.js';
import { ME, PO } from '../etat.js';
import { GEO_HELP, GPS_DENIED, gpsStart, setGPS_DENIED } from '../gps/suivi.js';
import { quandEcran } from './navigation.js';
const dms = (v, p, n) => {
  const a = Math.abs(v),
    d = Math.floor(a),
    m = Math.floor((a - d) * 60),
    s = ((a - d) * 60 - m) * 60;
  return `${d}°${String(m).padStart(2, '0')}′${s.toFixed(1).padStart(4, '0')}″ ${v >= 0 ? p : n}`;
};
export async function renderSos() {
  const o = $('#sosPos');
  if (!GEO) {
    o.innerHTML = raw(
      "<p>La position GPS n'est pas disponible ici (ouvrez la carte depuis son adresse en https ou depuis l'icône installée). Donnez aux secours le nom de la piste et le numéro de la balise la plus proche.</p>"
    );
    return;
  }
  if (!ME && GPS_DENIED) {
    o.innerHTML = html`<p>
        La localisation est refusée pour ce site. Donnez aux secours le nom de la piste et le numéro de la balise la
        plus proche, ou autorisez la position (${GEO_HELP}) puis touchez Réessayer.
      </p>
      <button class="btn ghost" id="sosRetry">Réessayer</button>`;
    $('#sosRetry').onclick = () => {
      setGPS_DENIED(false);
      renderSos();
    };
    return;
  }
  if (!ME) {
    gpsStart();
    o.innerHTML = raw(
      "<p>Recherche de votre position… Si rien ne s'affiche, vérifiez que la localisation est autorisée pour Safari.</p>"
    );
    setTimeout(() => {
      if ($('#vSos').classList.contains('on')) renderSos();
    }, 4000);
    return;
  }
  await heights();
  const [lo, la] = unPRJ(ME.x, ME.y);
  const np = nearestPiste(ME.x, ME.y),
    nl = nearestLift(ME.x, ME.y);
  const z = Math.round(zAt(ME.x, ME.y));
  const secs = PO.filter(o => o.t === 'serv' && o.sv.includes('sec'))
    .map(o => ({ o, d: Math.hypot(o.x - ME.x, o.y - ME.y) * 10 }))
    .sort((a, b) => a.d - b.d);
  const ps = secs[0];
  // position ancienne (GPS qui ne capte plus, sous un abri, en forêt…) : on le dit, aux secours aussi
  const age = Math.floor((Date.now() - ME.t) / 60000),
    old = isFinite(age) && age >= 2;
  const pz =
    np.p && np.d < 150
      ? `${np.p.n || 'piste ' + CN[np.p.c].toLowerCase() + ' sans nom'} (${CN[np.p.c].toLowerCase()}) à ${Math.round(np.d)} m`
      : 'hors piste';
  const msg = `URGENCE ski. Position${old ? ` relevée il y a ${age} min` : ''} : ${la.toFixed(5)}, ${lo.toFixed(5)} (±${Math.round(ME.acc)} m), altitude ≈ ${z} m. Près de : ${pz}${nl.l ? ', remontée ' + nl.l.n + ' à ' + Math.round(nl.d) + ' m' : ''}. Domaine Tignes – Val d'Isère. https://maps.apple.com/?ll=${la.toFixed(5)},${lo.toFixed(5)}`;
  o.innerHTML = html`<p class="fs18 my4">
      <b>${la.toFixed(5)}, ${lo.toFixed(5)}</b><br /><span class="small"
        >${dms(la, 'N', 'S')} · ${dms(lo, 'E', 'O')} · précision ± ${Math.round(ME.acc)} m</span
      >
    </p>
    <p>
      Altitude ≈ <b>${z} m</b><br />Piste :
      <b>${pz}</b
      >${nl.l ? html`<br />Remontée la plus proche : <b>${nl.l.n}</b> à ${Math.round(nl.d)} m` : ''}${ps ? html`<br />Poste de secours le plus proche : <b>${ps.o.n}</b> à ${km(ps.d)}` : ''}
    </p>
    ${old ? html`<div class="warn">Position relevée il y a ${age} min : le GPS ne capte plus. Mettez-vous à découvert si possible, puis touchez Actualiser.</div>` : ''}
    <div class="row">
      <a
        class="ibtn nodeco btn acc"
        href="sms:${IOS || /Macintosh/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(msg)}"
        >Envoyer par SMS</a
      ><button class="btn ghost" id="sosShare">Partager</button
      ><button class="btn ghost" id="sosRef">Actualiser</button>
    </div>
    <p class="small">
      Regardez aussi le numéro sur la balise de piste la plus proche : c'est ce que les secours demandent en premier.
    </p>`;
  $('#sosShare').onclick = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ text: msg });
        return;
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(msg);
      toast('Message copié');
    } catch (e) {}
  };
  $('#sosRef').onclick = renderSos;
}
quandEcran('vSos', renderSos);
