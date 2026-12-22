/*
 * Fonds de carte : images IGN fournies avec l'appli (plan et photo), tuiles IGN en direct quand on zoome,
 * et téléchargement de la « Carte détaillée hors ligne ».
 */
import { CADRE_GEO, METRES_PAR_LAT, METRES_PAR_LON, projeter } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, avertir, brut, carteSvg, EN_LIGNE_HTTPS, html, largeurBarres } from '../base/outils.js';
import { CARTE_X, fondCarte, PISTES, REGLAGES, REMONTEES } from '../etat.js';
import { ajusterTextes, unite, versCarte, versSvg, zoom } from './deplacement.js';

/* fond IGN */
export const NB_TUILES = 4,
  NB_TUILES_DETAIL_X = 7,
  NB_TUILES_DETAIL_Y = 6,
  LON_DETAIL = 6.86,
  LAT_DETAIL = 45.515,
  PAS_LON_DETAIL = 0.03,
  PAS_LAT_DETAIL = 0.021;
export const detailsCharges = new Set();
let detailsFaits = false;
const imageFond = (f, lo0, lo1, la0, la1) => {
  const [x0, y0] = projeter(lo0, la1),
    [x1, y1] = projeter(lo1, la0);
  return html`<image
    href="fond/${f}.webp"
    x="${x0}"
    y="${y0}"
    width="${(x1 - x0).toFixed(1)}"
    height="${(y1 - y0).toFixed(1)}"
    preserveAspectRatio="none"
  />`;
};
// Le fond s'arrête au cadre de la carte : ses quatre bords se fondent dans la couleur autour au lieu d'une coupure nette
function bordsFondus() {
  const [x0, y0] = projeter(CADRE_GEO[0], CADRE_GEO[3]),
    [x1, y1] = projeter(CADRE_GEO[1], CADRE_GEO[2]),
    e = 100; // largeur du fondu, en unités de carte
  // le dégradé va du bord (x1, y1) vers l'intérieur (x2, y2)
  const bord = (id, [a, b, c, d], x, y, l, h) =>
    html`<linearGradient id="${id}" x1="${a}" y1="${b}" x2="${c}" y2="${d}"
        ><stop class="bord0" offset=".12" /><stop class="bord1" offset=".3" /><stop class="bord2" offset=".65" /><stop
          class="bord3"
          offset="1" /></linearGradient
      ><rect class="nopt" x="${x}" y="${y}" width="${l}" height="${h}" fill="url(#${id})" />`;
  const [l, h] = [x1 - x0 + 20, y1 - y0 + 20];
  return html`${[
    bord('bordO', [0, 0, 1, 0], x0 - 10, y0 - 10, e, h),
    bord('bordE', [1, 0, 0, 0], x1 + 10 - e, y0 - 10, e, h),
    bord('bordN', [0, 0, 0, 1], x0 - 10, y0 - 10, l, e),
    bord('bordS', [0, 1, 0, 0], x0 - 10, y1 + 10 - e, l, e)
  ]}`;
}
export function dessinerFond() {
  const g = $('#gBg');
  detailsFaits = false;
  detailsCharges.clear();
  g.setAttribute('class', 'bg-' + fondCarte);
  carteSvg.classList.toggle('photo', fondCarte === 'ortho');
  if (typeof ajusterTextes === 'function' && CARTE_X !== undefined) ajusterTextes();
  g.innerHTML = html`${imageFond(fondCarte + '_lo', CADRE_GEO[0], CADRE_GEO[1], CADRE_GEO[2], CADRE_GEO[3])}<g
      id="gHi"
    ></g
    ><g id="gHi2"></g><g id="gWp"></g><g id="gWc"></g>${bordsFondus()}`;
  tuilesIgnPosees.clear();
  fondDetaille();
  document
    .querySelectorAll('#bgSeg button')
    .forEach(b => b.setAttribute('aria-pressed', String(/** @type {any} */ (b).dataset.bg === fondCarte)));
}
// rectangle de la carte vu à l'écran : les quatre coins, car une carte tournée montre un rectangle incliné
function zoneVisible() {
  const r = carteSvg.getBoundingClientRect(),
    coins = [
      [r.left, r.top],
      [r.right, r.top],
      [r.left, r.bottom],
      [r.right, r.bottom]
    ].map(([x, y]) => {
      const s = versSvg(x, y);
      return versCarte(s.x, s.y);
    });
  return [
    Math.min(...coins.map(p => p.x)),
    Math.min(...coins.map(p => p.y)),
    Math.max(...coins.map(p => p.x)),
    Math.max(...coins.map(p => p.y))
  ];
}
function fondDetaille() {
  const eco = REGLAGES && REGLAGES.eco;
  tuilesIgn();
  if (!detailsFaits && zoom >= 1.8) {
    detailsFaits = true;
    const dlo = (CADRE_GEO[1] - CADRE_GEO[0]) / NB_TUILES,
      dla = (CADRE_GEO[3] - CADRE_GEO[2]) / NB_TUILES;
    const s = [];
    for (let i = 0; i < NB_TUILES; i++)
      for (let j = 0; j < NB_TUILES; j++)
        s.push(
          imageFond(
            `${fondCarte}_${i}_${j}`,
            CADRE_GEO[0] + i * dlo,
            CADRE_GEO[0] + (i + 1) * dlo,
            CADRE_GEO[3] - (j + 1) * dla,
            CADRE_GEO[3] - j * dla
          )
        );
    $('#gHi').innerHTML = html`${s}`;
  }
  if (zoom < 3.2 || eco) return;
  const [vx0, vy0, vx1, vy1] = zoneVisible();
  const s = [];
  for (let i = 0; i < NB_TUILES_DETAIL_X; i++)
    for (let j = 0; j < NB_TUILES_DETAIL_Y; j++) {
      const id = i + '_' + j;
      if (detailsCharges.has(id)) continue;
      const lo0 = LON_DETAIL + i * PAS_LON_DETAIL,
        la1 = LAT_DETAIL - j * PAS_LAT_DETAIL;
      const [x0, y0] = projeter(lo0, la1),
        [x1, y1] = projeter(lo0 + PAS_LON_DETAIL, la1 - PAS_LAT_DETAIL);
      if (x1 < vx0 || x0 > vx1 || y1 < vy0 || y0 > vy1) continue;
      detailsCharges.add(id);
      s.push(imageFond(`${fondCarte}_h${i}_${j}`, lo0, lo0 + PAS_LON_DETAIL, la1 - PAS_LAT_DETAIL, la1));
    }
  if (s.length) $('#gHi2').insertAdjacentHTML('beforeend', html`${s}`);
}

/* tuiles IGN détaillées (WMTS, version installée, mises en cache par le service worker) */
const tuilesIgnPosees = new Set();
const COUCHES_IGN = {
  plan: ['GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'],
  ortho: ['ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'],
  cont: ['ELEVATION.CONTOUR.LINE', 'image/png']
};
export const urlTuileIgn = (L, z, x, y) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${COUCHES_IGN[L][0]}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILECOL=${x}&TILEROW=${y}&FORMAT=${COUCHES_IGN[L][1]}`;
export const tuileVersLon = (x, z) => (x / 2 ** z) * 360 - 180,
  tuileVersLat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
export const lonVersTuile = (lo, z) => Math.floor(((lo + 180) / 360) * 2 ** z),
  latVersTuile = (la, z) => {
    const r = (la * Math.PI) / 180;
    return Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * 2 ** z);
  };
export const projeterExact = (lo, la) => [(lo - 6.85) * METRES_PAR_LON, (45.53 - la) * METRES_PAR_LAT];
function tuilesIgn() {
  const gp = $('#gWp'),
    gc = $('#gWc');
  if (!gp) return;
  if (!EN_LIGNE_HTTPS || (REGLAGES && REGLAGES.eco) || zoom < 6) {
    if (tuilesIgnPosees.size) {
      gp.innerHTML = '';
      gc.innerHTML = '';
      tuilesIgnPosees.clear();
    }
    return;
  }
  const mc = (10 * unite()) / zoom;
  const zo = mc < 1.6 ? 18 : 17;
  const lays =
    fondCarte === 'ortho'
      ? [['ortho', 17, gp], ...(zo > 17 ? [['ortho', 18, gp]] : [])]
      : [
          ['plan', 17, gp],
          ['cont', 17, gc]
        ];
  const [vx0, vy0, vx1, vy1] = zoneVisible();
  const lo0 = vx0 / METRES_PAR_LON + 6.85,
    lo1 = vx1 / METRES_PAR_LON + 6.85,
    laN = 45.53 - vy0 / METRES_PAR_LAT,
    laS = 45.53 - vy1 / METRES_PAR_LAT;
  const want = new Set();
  for (const [L, z, g] of lays) {
    const x0 = lonVersTuile(lo0, z),
      x1 = lonVersTuile(lo1, z),
      y0 = latVersTuile(laN, z),
      y1 = latVersTuile(laS, z);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 140) continue;
    const h = [];
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const kk = L + z + '/' + x + '/' + y;
        want.add(kk);
        if (tuilesIgnPosees.has(kk) || Date.now() - (tuilesEchouees.get(kk) || 0) < 30000) continue;
        tuilesIgnPosees.add(kk);
        const [a, b] = projeterExact(tuileVersLon(x, z), tuileVersLat(y, z)),
          [c, d] = projeterExact(tuileVersLon(x + 1, z), tuileVersLat(y + 1, z));
        h.push(
          html`<image
            data-k="${kk}"
            href="${urlTuileIgn(L, z, x, y)}"
            x="${a.toFixed(2)}"
            y="${b.toFixed(2)}"
            width="${(c - a + 0.05).toFixed(2)}"
            height="${(d - b + 0.05).toFixed(2)}"
            preserveAspectRatio="none"
          />`
        );
      }
    if (h.length) g.insertAdjacentHTML('beforeend', html`${h}`);
  }
  [gp, gc].forEach(g =>
    g.querySelectorAll('image').forEach(im => {
      if (!want.has(im.dataset.k)) {
        tuilesIgnPosees.delete(im.dataset.k);
        im.remove();
      }
    })
  );
}
// Tuile en échec (pas de réseau) : retirée, puis redemandée au prochain déplacement de la carte après 30 s,
// ou dès le retour du réseau. Avant, elle restait masquée tant qu'on ne quittait pas cette zone.
const tuilesEchouees = new Map();
document.addEventListener(
  'error',
  e => {
    const t = e.target;
    if (
      /** @type {any} */ (t) &&
      /** @type {any} */ (t).dataset &&
      /** @type {any} */ (t).dataset.k &&
      /** @type {any} */ (t).parentNode &&
      /^g(Wp|Wc)$/.test(/** @type {any} */ (t).parentNode.id)
    ) {
      tuilesEchouees.set(/** @type {any} */ (t).dataset.k, Date.now());
      tuilesIgnPosees.delete(/** @type {any} */ (t).dataset.k);
      /** @type {any} */ (t).remove();
    }
  },
  true
);
window.addEventListener('online', () => {
  tuilesEchouees.clear();
  if (CARTE_X !== undefined) tuilesIgn();
});
/* détail hors ligne : plan + courbes au niveau 17 le long des pistes et remontées */
function tuilesHorsLigne() {
  const S = new Set();
  const add = (x, y) => {
    const lo = x / METRES_PAR_LON + 6.85,
      la = 45.53 - y / METRES_PAR_LAT;
    S.add(lonVersTuile(lo, 17) + '/' + latVersTuile(la, 17));
  };
  PISTES.forEach(p =>
    p.s.forEach(s => {
      for (let i = 0; i < s.length; i += 2) add(s[i], s[i + 1]);
    })
  );
  REMONTEES.forEach(l => {
    const s = l.s;
    for (let i = 0; i < s.length; i += 2) add(s[i], s[i + 1]);
  });
  return [...S];
}
// où en est la carte détaillée hors ligne (aussi lu par « Prêt à partir ? » dans Aujourd'hui)
export async function etatHorsLigne() {
  const tot = tuilesHorsLigne().length * 2,
    c = await caches.open('tvi-tiles-pack'),
    have = (await c.keys()).length;
  return { have, tot, mo: Math.round(tot * 0.03), ok: have >= tot * 0.95, pc: Math.round((have / tot) * 100) };
}
// texte du bouton de la carte détaillée hors ligne
function texteHorsLigne(ok, have, pc, mo) {
  if (horsLigneEnCours) return 'Téléchargement…';
  if (ok) return 'Mettre à jour';
  if (have) return `Reprendre (${pc} %)`;
  return `Télécharger (${mo} Mo)`;
}
export async function afficherHorsLigne() {
  const b = $('#layOff');
  if (!EN_LIGNE_HTTPS || !('caches' in window)) {
    b.hidden = true;
    return;
  }
  b.hidden = false;
  const { have, mo, ok, pc } = await etatHorsLigne();
  b.innerHTML = html`<h4>Carte détaillée hors ligne ${ok && html`<span class="small">✓ prête</span>`}</h4>
    <p class="small">Plan détaillé le long des pistes, sans réseau. À faire en wifi.</p>
    <div class="row nowrap">
      <button class="btn ${ok ? 'ghost' : 'acc'} f1" id="offDl">${texteHorsLigne(ok, have, pc, mo)}</button
      >${have > 0 && !horsLigneEnCours && html`<button class="btn ghost" id="offRm">Effacer</button>`}
    </div>
    <div class="offbar" ${have && !ok ? '' : brut(' hidden')} id="offBar"><i data-w="${pc}"></i></div>
    <div class="small" id="offP"></div>`;
  largeurBarres(b);
  $('#offDl').onclick = () => telechargerHorsLigne();
  if ($('#offRm'))
    $('#offRm').onclick = async () => {
      if (horsLigneEnCours) return;
      await caches.delete('tvi-tiles-pack');
      afficherHorsLigne();
    };
}
export let horsLigneEnCours = false;
export let DELAI_TUILE = 15000; // une tuile qui ne répond pas en 15 s est comptée en échec (réseau qui « pend »)
export async function telechargerHorsLigne(tiles = tuilesHorsLigne()) {
  if (horsLigneEnCours) return;
  horsLigneEnCours = true;
  let ok = 0,
    ko = 0,
    full = false;
  try {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch (e) {}
    if ($('#offDl')) {
      $('#offDl').disabled = true;
      $('#offDl').textContent = 'Téléchargement…';
    }
    if ($('#offRm')) $('#offRm').disabled = true;
    const c = await caches.open('tvi-tiles-pack');
    const have = new Set((await c.keys()).map(r => r.url));
    const U = [];
    tiles.forEach(t => {
      const [x, y] = t.split('/');
      ['plan', 'cont'].forEach(L => {
        const u = urlTuileIgn(L, 17, x, y);
        if (!have.has(u)) U.push(u);
      });
    });
    const n = U.length;
    const p = $('#offP');
    const job = async () => {
      while (U.length && !full) {
        const u = U.shift();
        const ab = new AbortController(),
          to = setTimeout(() => ab.abort(), DELAI_TUILE);
        try {
          // cache: 'no-store' : le service worker laisse passer la requête sans garder sa propre copie
          // (sinon chaque tuile était stockée deux fois)
          const r = await fetch(u, { mode: 'cors', cache: 'no-store', signal: ab.signal });
          // une réponse 200 qui n'est pas une image (page d'erreur, XML) n'est pas gardée hors ligne
          if (r.ok && (r.headers.get('content-type') || '').startsWith('image/')) {
            await c.put(u, r);
            ok++;
          } else ko++;
        } catch (e) {
          if (e && e.name === 'QuotaExceededError') full = true;
          else ko++;
        } finally {
          clearTimeout(to);
        }
        if (p) p.textContent = ko ? `${ko} échec${ko > 1 ? 's' : ''}` : '';
        const bar = $('#offBar');
        if (bar) {
          bar.hidden = false;
          bar.firstChild.style.width = Math.round(((ok + ko) / (n || 1)) * 100) + '%';
        }
      }
    };
    await Promise.all([job(), job(), job(), job()]);
  } catch (e) {
    ko++;
  } finally {
    // quoi qu'il arrive, le bouton redevient utilisable (relancer ou effacer)
    horsLigneEnCours = false;
  }
  avertir(
    full
      ? 'Mémoire du téléphone pleine : téléchargement arrêté. Libérez de la place puis touchez Reprendre'
      : ko
        ? `Terminé avec ${ko} échec${ko > 1 ? 's' : ''} : touchez Reprendre avec un meilleur réseau`
        : 'Détail hors ligne enregistré'
  );
  afficherHorsLigne();
}

ecouter('carte-bougee', fondDetaille);
// Fond de carte : bouton des calques hors ligne (posé une fois par initialiserFonds(), appelée par js/main.js)
export function initialiserFonds() {
  $('#layBtn').addEventListener('click', () =>
    setTimeout(() => {
      if ($('#lay').classList.contains('on')) afficherHorsLigne();
    }, 0)
  );
}
