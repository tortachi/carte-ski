/*
 * Fonds de carte : images IGN fournies avec l'appli (plan et photo), tuiles IGN en direct quand on zoome,
 * et téléchargement de la « Carte détaillée hors ligne ».
 */
import { BB, KX, KY, PRJ } from '../base/constantes.js';
import { ecouter } from '../base/evenements.js';
import { $, barW, HOSTED, html, raw, svg, toast } from '../base/outils.js';
import { bgMode, LI, PI, ST, X0 } from '../etat.js';
import { k, sizeText, toSvg, tx, ty, unit } from './deplacement.js';

/* fond IGN */
export const NT = 4,
  HX = 7,
  HY = 6,
  HL0 = 6.86,
  HLA = 45.515,
  HD = 0.03,
  HDL = 0.021;
export const hLoaded = new Set();
let hiDone = false;
const bgImg = (f, lo0, lo1, la0, la1) => {
  const [x0, y0] = PRJ(lo0, la1),
    [x1, y1] = PRJ(lo1, la0);
  return html`<image
    href="fond/${f}.webp"
    x="${x0}"
    y="${y0}"
    width="${(x1 - x0).toFixed(1)}"
    height="${(y1 - y0).toFixed(1)}"
    preserveAspectRatio="none"
  />`;
};
export function drawBg() {
  const g = $('#gBg');
  hiDone = false;
  hLoaded.clear();
  g.setAttribute('class', 'bg-' + bgMode);
  svg.classList.toggle('photo', bgMode === 'ortho');
  if (typeof sizeText === 'function' && X0 !== undefined) sizeText();
  g.innerHTML = html`${bgImg(bgMode + '_lo', BB[0], BB[1], BB[2], BB[3])}<g id="gHi"></g><g id="gHi2"></g
    ><g id="gWp"></g><g id="gWc"></g>`;
  wK.clear();
  hiBg();
  document.querySelectorAll('#bgSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.bg === bgMode));
}
function viewRect() {
  const r = svg.getBoundingClientRect();
  const a = toSvg(r.left, r.top),
    b = toSvg(r.right, r.bottom);
  return [(a.x - tx) / k, (a.y - ty) / k, (b.x - tx) / k, (b.y - ty) / k];
}
export function hiBg() {
  const eco = ST && ST.eco;
  wmts();
  if (!hiDone && k >= 1.8) {
    hiDone = true;
    const dlo = (BB[1] - BB[0]) / NT,
      dla = (BB[3] - BB[2]) / NT;
    const s = [];
    for (let i = 0; i < NT; i++)
      for (let j = 0; j < NT; j++)
        s.push(
          bgImg(`${bgMode}_${i}_${j}`, BB[0] + i * dlo, BB[0] + (i + 1) * dlo, BB[3] - (j + 1) * dla, BB[3] - j * dla)
        );
    $('#gHi').innerHTML = html`${s}`;
  }
  if (k < 3.2 || eco) return;
  const [vx0, vy0, vx1, vy1] = viewRect();
  const s = [];
  for (let i = 0; i < HX; i++)
    for (let j = 0; j < HY; j++) {
      const id = i + '_' + j;
      if (hLoaded.has(id)) continue;
      const lo0 = HL0 + i * HD,
        la1 = HLA - j * HDL;
      const [x0, y0] = PRJ(lo0, la1),
        [x1, y1] = PRJ(lo0 + HD, la1 - HDL);
      if (x1 < vx0 || x0 > vx1 || y1 < vy0 || y0 > vy1) continue;
      hLoaded.add(id);
      s.push(bgImg(`${bgMode}_h${i}_${j}`, lo0, lo0 + HD, la1 - HDL, la1));
    }
  if (s.length) $('#gHi2').insertAdjacentHTML('beforeend', html`${s}`);
}

/* tuiles IGN détaillées (WMTS, version installée, mises en cache par le service worker) */
const wK = new Set();
const WL = {
  plan: ['GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'],
  ortho: ['ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'],
  cont: ['ELEVATION.CONTOUR.LINE', 'image/png']
};
export const wURL = (L, z, x, y) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${WL[L][0]}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILECOL=${x}&TILEROW=${y}&FORMAT=${WL[L][1]}`;
export const t2lo = (x, z) => (x / 2 ** z) * 360 - 180,
  t2la = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
export const lo2t = (lo, z) => Math.floor(((lo + 180) / 360) * 2 ** z),
  la2t = (la, z) => {
    const r = (la * Math.PI) / 180;
    return Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * 2 ** z);
  };
export const PRJf = (lo, la) => [(lo - 6.85) * KX, (45.53 - la) * KY];
export function wmts() {
  const gp = $('#gWp'),
    gc = $('#gWc');
  if (!gp) return;
  if (!HOSTED || (ST && ST.eco) || k < 6) {
    if (wK.size) {
      gp.innerHTML = '';
      gc.innerHTML = '';
      wK.clear();
    }
    return;
  }
  const mc = (10 * unit()) / k;
  const zo = mc < 1.6 ? 18 : 17;
  const lays =
    bgMode === 'ortho'
      ? [['ortho', 17, gp], ...(zo > 17 ? [['ortho', 18, gp]] : [])]
      : [
          ['plan', 17, gp],
          ['cont', 17, gc]
        ];
  const [vx0, vy0, vx1, vy1] = viewRect();
  const lo0 = vx0 / KX + 6.85,
    lo1 = vx1 / KX + 6.85,
    laN = 45.53 - vy0 / KY,
    laS = 45.53 - vy1 / KY;
  const want = new Set();
  for (const [L, z, g] of lays) {
    const x0 = lo2t(lo0, z),
      x1 = lo2t(lo1, z),
      y0 = la2t(laN, z),
      y1 = la2t(laS, z);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 140) continue;
    const h = [];
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const kk = L + z + '/' + x + '/' + y;
        want.add(kk);
        if (wK.has(kk) || Date.now() - (wFail.get(kk) || 0) < 30000) continue;
        wK.add(kk);
        const [a, b] = PRJf(t2lo(x, z), t2la(y, z)),
          [c, d] = PRJf(t2lo(x + 1, z), t2la(y + 1, z));
        h.push(
          html`<image
            data-k="${kk}"
            href="${wURL(L, z, x, y)}"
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
        wK.delete(im.dataset.k);
        im.remove();
      }
    })
  );
}
// Tuile en échec (pas de réseau) : retirée, puis redemandée au prochain déplacement de la carte après 30 s,
// ou dès le retour du réseau. Avant, elle restait masquée tant qu'on ne quittait pas cette zone.
const wFail = new Map();
document.addEventListener(
  'error',
  e => {
    const t = e.target;
    if (t && t.dataset && t.dataset.k && t.parentNode && /^g(Wp|Wc)$/.test(t.parentNode.id)) {
      wFail.set(t.dataset.k, Date.now());
      wK.delete(t.dataset.k);
      t.remove();
    }
  },
  true
);
window.addEventListener('online', () => {
  wFail.clear();
  if (X0 !== undefined) wmts();
});
/* détail hors ligne : plan + courbes au niveau 17 le long des pistes et remontées */
export function offTiles() {
  const S = new Set();
  const add = (x, y) => {
    const lo = x / KX + 6.85,
      la = 45.53 - y / KY;
    S.add(lo2t(lo, 17) + '/' + la2t(la, 17));
  };
  PI.forEach(p =>
    p.s.forEach(s => {
      for (let i = 0; i < s.length; i += 2) add(s[i], s[i + 1]);
    })
  );
  LI.forEach(l => {
    const s = l.s;
    for (let i = 0; i < s.length; i += 2) add(s[i], s[i + 1]);
  });
  return [...S];
}
// où en est la carte détaillée hors ligne (aussi lu par « Prêt à partir ? » dans Aujourd'hui)
export async function offState() {
  const tot = offTiles().length * 2,
    c = await caches.open('tvi-tiles-pack'),
    have = (await c.keys()).length;
  return { have, tot, mo: Math.round(tot * 0.03), ok: have >= tot * 0.95, pc: Math.round((have / tot) * 100) };
}
// texte du bouton de la carte détaillée hors ligne
function offLabel(ok, have, pc, mo) {
  if (offBusy) return 'Téléchargement…';
  if (ok) return 'Mettre à jour';
  if (have) return `Reprendre (${pc} %)`;
  return `Télécharger (${mo} Mo)`;
}
export async function renderOff() {
  const b = $('#layOff');
  if (!HOSTED || !('caches' in window)) {
    b.hidden = true;
    return;
  }
  b.hidden = false;
  const { have, mo, ok, pc } = await offState();
  b.innerHTML = html`<h4>Carte détaillée hors ligne ${ok && html`<span class="small">✓ prête</span>`}</h4>
    <p class="small">Plan détaillé le long des pistes, sans réseau. À faire en wifi.</p>
    <div class="row nowrap">
      <button class="btn ${ok ? 'ghost' : 'acc'} f1" id="offDl">${offLabel(ok, have, pc, mo)}</button
      >${have > 0 && !offBusy && html`<button class="btn ghost" id="offRm">Effacer</button>`}
    </div>
    <div class="offbar" ${have && !ok ? '' : raw(' hidden')} id="offBar"><i data-w="${pc}"></i></div>
    <div class="small" id="offP"></div>`;
  barW(b);
  $('#offDl').onclick = () => offDl();
  if ($('#offRm'))
    $('#offRm').onclick = async () => {
      if (offBusy) return;
      await caches.delete('tvi-tiles-pack');
      renderOff();
    };
}
export let offBusy = false;
export let OFF_TIMEOUT = 15000; // une tuile qui ne répond pas en 15 s est comptée en échec (réseau qui « pend »)
export async function offDl(tiles = offTiles()) {
  if (offBusy) return;
  offBusy = true;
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
        const u = wURL(L, 17, x, y);
        if (!have.has(u)) U.push(u);
      });
    });
    const n = U.length;
    const p = $('#offP');
    const job = async () => {
      while (U.length && !full) {
        const u = U.shift();
        const ab = new AbortController(),
          to = setTimeout(() => ab.abort(), OFF_TIMEOUT);
        try {
          // cache: 'no-store' : le service worker laisse passer la requête sans garder sa propre copie
          // (sinon chaque tuile était stockée deux fois)
          const r = await fetch(u, { mode: 'cors', cache: 'no-store', signal: ab.signal });
          if (r.ok) {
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
    offBusy = false;
  }
  toast(
    full
      ? 'Mémoire du téléphone pleine : téléchargement arrêté. Libérez de la place puis touchez Reprendre'
      : ko
        ? `Terminé avec ${ko} échec${ko > 1 ? 's' : ''} : touchez Reprendre avec un meilleur réseau`
        : 'Détail hors ligne enregistré'
  );
  renderOff();
}
$('#layBtn').addEventListener('click', () =>
  setTimeout(() => {
    if ($('#lay').classList.contains('on')) renderOff();
  }, 0)
);

export const setOFF_TIMEOUT = v => (OFF_TIMEOUT = v); // pour les tests
ecouter('carte-bougee', hiBg);
