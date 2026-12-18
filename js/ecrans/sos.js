/*
 * Écran SOS : position à donner aux secours, piste et remontée les plus proches.
 */
import { NOM_COULEUR } from '../base/constantes.js';
import { $, avertir, brut, distanceTexte, EST_IOS, GPS_DISPONIBLE, html, squelette } from '../base/outils.js';
import { pisteLaPlusProche, remonteeLaPlusProche } from '../carte/geometrie.js';
import { altitudeEn, altitudes, deprojeter } from '../carte/relief.js';
import { MA_POSITION, POINTS } from '../etat.js';
import { AIDE_GPS, changerGPS_REFUSE, demarrerGps, GPS_REFUSE } from '../gps/suivi.js';
import { quandEcran } from './navigation.js';
const degresMinutes = (v, p, n) => {
  const a = Math.abs(v),
    d = Math.floor(a),
    m = Math.floor((a - d) * 60),
    s = ((a - d) * 60 - m) * 60;
  return `${d}°${String(m).padStart(2, '0')}′${s.toFixed(1).padStart(4, '0')}″ ${v >= 0 ? p : n}`;
};
export async function afficherSos() {
  const o = $('#sosPos');
  if (!GPS_DISPONIBLE) {
    o.innerHTML = brut(
      "<p>La position GPS n'est pas disponible ici (ouvrez la carte depuis son adresse en https ou depuis l'icône installée). Donnez aux secours le nom de la piste et le numéro de la balise la plus proche.</p>"
    );
    return;
  }
  if (!MA_POSITION && GPS_REFUSE) {
    o.innerHTML = html`<p>
        La localisation est refusée pour ce site. Donnez aux secours le nom de la piste et le numéro de la balise la
        plus proche, ou autorisez la position (${AIDE_GPS}) puis touchez Réessayer.
      </p>
      <button class="btn ghost" id="sosRetry">Réessayer</button>`;
    $('#sosRetry').onclick = () => {
      changerGPS_REFUSE(false);
      afficherSos();
    };
    return;
  }
  if (!MA_POSITION) {
    demarrerGps();
    // une seule fois : relancé toutes les 4 s, il ferait répéter la phrase aux lecteurs d'écran
    if (!$('#sosAttente'))
      o.innerHTML = html`<p id="sosAttente">
          Recherche de votre position… <b>N'attendez pas pour appeler</b> : donnez le nom de la piste et le numéro de la
          balise la plus proche.
        </p>
        ${squelette('Recherche de votre position…', 2)}`;
    setTimeout(() => {
      if ($('#vSos').classList.contains('on')) afficherSos();
    }, 4000);
    return;
  }
  await altitudes();
  const [lo, la] = deprojeter(MA_POSITION.x, MA_POSITION.y);
  const np = pisteLaPlusProche(MA_POSITION.x, MA_POSITION.y),
    nl = remonteeLaPlusProche(MA_POSITION.x, MA_POSITION.y);
  const z = Math.round(altitudeEn(MA_POSITION.x, MA_POSITION.y));
  const precision =
    MA_POSITION.acc === null || !Number.isFinite(MA_POSITION.acc)
      ? 'précision inconnue'
      : `±${Math.round(MA_POSITION.acc)} m`;
  const secs = POINTS.filter(o => o.t === 'serv' && o.sv.includes('sec'))
    .map(o => ({ o, d: Math.hypot(o.x - MA_POSITION.x, o.y - MA_POSITION.y) * 10 }))
    .sort((a, b) => a.d - b.d);
  const ps = secs[0];
  // position ancienne (GPS qui ne capte plus, sous un abri, en forêt…) : on le dit, aux secours aussi
  const age = Math.floor((Date.now() - MA_POSITION.t) / 60000),
    old = isFinite(age) && age >= 2;
  const qualiteGpsFaible = !Number.isFinite(MA_POSITION.acc) || MA_POSITION.acc < 0 || MA_POSITION.acc > 500;
  const pz =
    np.p && np.d < 150
      ? `${np.p.n || 'piste ' + NOM_COULEUR[np.p.c].toLowerCase() + ' sans nom'} (${NOM_COULEUR[np.p.c].toLowerCase()}) à ${Math.round(np.d)} m`
      : 'hors piste';
  const msg = `URGENCE ski. Position${old ? ` relevée il y a ${age} min` : ''} : ${la.toFixed(5)}, ${lo.toFixed(5)} (${precision}), altitude ≈ ${z} m. Près de : ${pz}${nl.l ? ', remontée ' + nl.l.n + ' à ' + Math.round(nl.d) + ' m' : ''}. Domaine Tignes – Val d'Isère. https://maps.apple.com/?ll=${la.toFixed(5)},${lo.toFixed(5)}`;
  o.innerHTML = html`<p class="fs18 my4">
      <b>${la.toFixed(5)}, ${lo.toFixed(5)}</b><br /><span class="small"
        >${degresMinutes(la, 'N', 'S')} · ${degresMinutes(lo, 'E', 'O')} · ${precision}</span
      >
    </p>
    <p>
      Altitude ≈ <b>${z} m</b><br />Piste :
      <b>${pz}</b
      >${nl.l ? html`<br />Remontée la plus proche : <b>${nl.l.n}</b> à ${Math.round(nl.d)} m` : ''}${ps ? html`<br />Poste de secours le plus proche : <b>${ps.o.n}</b> à ${distanceTexte(ps.d)}` : ''}
    </p>
    ${old ? html`<div class="warn">Position relevée il y a ${age} min : le GPS ne capte plus. Mettez-vous à découvert si possible, puis touchez Actualiser.</div>` : ''}
    ${qualiteGpsFaible ? html`<div class="warn">Position GPS imprécise. Donnez aussi le nom de la piste et le numéro de la balise.</div>` : ''}
    <div class="row">
      <a
        class="ibtn nodeco btn acc"
        href="sms:${EST_IOS || /Macintosh/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(msg)}"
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
      avertir('Message copié');
    } catch (e) {}
  };
  $('#sosRef').onclick = afficherSos;
}
quandEcran('vSos', afficherSos);
