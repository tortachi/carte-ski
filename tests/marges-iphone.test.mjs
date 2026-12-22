// Marges de l'iPhone (encoche, barre du bas, coins) : aucun bouton dessous, téléphone droit ou couché. Les navigateurs de
// test n'ont pas d'encoche : le serveur remplace env(safe-area-inset-…) par les marges d'un vrai iPhone.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, serve } from './aide.mjs';

let browser;
before(async () => (browser = await lancerNavigateur()));
after(() => browser?.close());

const ECRANS = [
  ['droit', { width: 393, height: 852 }, { top: 59, bottom: 34, left: 0, right: 0 }],
  ['couché', { width: 852, height: 393 }, { top: 0, bottom: 21, left: 59, right: 59 }],
  ['couché, petit', { width: 667, height: 375 }, { top: 0, bottom: 21, left: 47, right: 47 }]
];
// chaque vue de l'appli, ouverte comme par l'utilisateur
const VUES = {
  'Aujourd’hui': () => afficherEcran('vToday'),
  Chercher: () => afficherEcran('vList'),
  Séjour: () => afficherEcran('vMe'),
  SOS: () => afficherEcran('vSos'),
  Carte: () => afficherEcran('vMap'),
  Fiche: () => ouvrirFiche(PISTES.find(x => x.n).id),
  Calques: () => (fermerFiche(), $('#layBtn').click()),
  'Rendez-vous': () => ($('#layX').click(), ouvrirRendezVous(PISTES.find(x => x.n).id), $('#rdvOn').click()),
  Schéma: () => ($('#rdvCancel').click(), $('#bSch').click()),
  '3D': () => ($('#xsch').click(), ouvrir3d()),
  Panorama: () => $('#pano3d').click()
};
// ce qui se touche et dépasse dans une marge ; dans une partie qui défile, le haut et le bas ne comptent pas
function sousLesMarges(m) {
  const defile = (e, axe) => {
    for (let q = e.parentElement; q && q !== document.body; q = q.parentElement)
      if (
        /auto|scroll/.test(getComputedStyle(q)['overflow' + axe]) &&
        (axe === 'Y' ? q.scrollHeight > q.clientHeight + 2 : q.scrollWidth > q.clientWidth + 2)
      )
        return true;
    return false;
  };
  return [...document.querySelectorAll('button,summary,select,input,a[href],h1,h2')].flatMap(e => {
    const r = e.getBoundingClientRect(),
      la = r.width && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!la || !(e === la || e.contains(la)) || e.closest('#toast')) return [];
    const Y = !defile(e, 'Y'),
      X = !defile(e, 'X'),
      ou = [
        Y && r.top < m.top - 1 && 'haut',
        Y && r.bottom > innerHeight - m.bottom + 1 && 'bas',
        X && r.left < m.left - 1 && 'gauche',
        X && r.right > innerWidth - m.right + 1 && 'droite'
      ].filter(Boolean);
    return ou.length ? [`${e.id || e.textContent.trim().slice(0, 25)} (${ou.join(', ')})`] : [];
  });
}

for (const [nom, viewport, marges] of ECRANS)
  test(`iPhone ${nom} : aucun bouton sous l’encoche ni sous la barre du bas`, async () => {
    const server = await serve({
      rewrite: (f, c) =>
        f.endsWith('.css')
          ? String(c)
              .replace(/env\(safe-area-inset-(\w+)\)/g, (_, cote) => marges[cote] + 'px')
              .replaceAll('(display-mode:standalone)', 'all')
          : c
    });
    const { page: p, errors } = await openApp(browser, server.url, { viewport, serviceWorkers: 'block' });
    const trouves = {};
    for (const [vue, ouvrir] of Object.entries(VUES)) {
      await p.evaluate(ouvrir);
      await p.waitForTimeout(350); // fin des glissements
      const L = await p.evaluate(sousLesMarges, marges);
      if (L.length) trouves[vue] = L;
    }
    assert.deepEqual(trouves, {});
    await p.close();
    server.close();
    assert.deepEqual(errors, []);
  });

test('fenêtre du rendez-vous : la case à cocher est à côté de son texte, de taille normale', async () => {
  const server = await serve();
  const { page: p } = await openApp(browser, server.url);
  const r = await p.evaluate(() => {
    ouvrirRendezVous(PISTES.find(x => x.n).id);
    const c = $('#rdvOn').getBoundingClientRect(),
      l = $('#rdvOn').parentElement.getBoundingClientRect();
    return { large: c.width, ligne: l.height, aGauche: c.left - l.left < 8 };
  });
  assert.ok(r.large >= 20 && r.large <= 30, `case de ${r.large} px`);
  assert.ok(r.ligne >= 44 && r.ligne <= 60, `ligne de ${r.ligne} px`);
  assert.ok(r.aGauche);
  await p.close();
  server.close();
});
