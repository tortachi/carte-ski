// Robot : touche au hasard tout ce qui se touche, comme un doigt maladroit, et vérifie après chaque geste que l'appli
// tient debout. Le hasard est rejouable : chaque suite de gestes vient d'un numéro. En cas d'échec, le message donne ce
// numéro et les derniers gestes. Chercher plus loin : ROBOT=12,13,14 GESTES=1000 npm run test:court -- tests/robot.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { lancerNavigateur, openApp, pret, serve } from './aide.mjs';

// toujours les mêmes numéros à la publication : elle ne doit pas échouer un jour sur deux
const NUMEROS = (process.env.ROBOT || '1,2,3').split(',').map(Number),
  GESTES = Number(process.env.GESTES) || 150;

let server, browser;
before(async () => {
  server = await serve();
  browser = await lancerNavigateur();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// nombres au hasard, toujours les mêmes pour un numéro donné (mulberry32)
const hasard = n => () => {
  n = (n + 0x6d2b79f5) | 0;
  let t = Math.imul(n ^ (n >>> 15), 1 | n);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// tout ce qu'un doigt atteint vraiment à cet instant : visible, dans l'écran, pas caché sous autre chose
function atteignables() {
  return [...document.querySelectorAll('button,summary,select,input,textarea,a[href]')]
    .filter(e => !e.disabled && e.type !== 'file' && !/^(tel|sms|mailto|https?):/.test(e.getAttribute('href') || ''))
    .map(e => {
      const r = e.getBoundingClientRect(),
        x = r.x + r.width / 2,
        y = r.y + r.height / 2,
        la = r.width && x > 0 && y > 0 && x < innerWidth && y < innerHeight && document.elementFromPoint(x, y);
      if (!la || !(e === la || e.contains(la) || e.closest('label')?.contains(la))) return null;
      const d = Object.values(e.dataset).slice(0, 2).join(':');
      return {
        x,
        y,
        nom:
          (e.id ? '#' + e.id : e.tagName.toLowerCase()) +
          (d ? `[${d}]` : '') +
          ' « ' +
          (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 25) +
          ' »',
        genre: e.id || e.dataset.act || e.dataset.tact || e.dataset.v || e.dataset.a3 || e.className || e.tagName,
        sorte:
          e.tagName === 'SELECT'
            ? 'liste'
            : /^(text|search|time|date|number|)$/.test(e.type ?? 'x') && e.tagName !== 'SUMMARY'
              ? 'champ'
              : 'bouton',
        type: e.type
      };
    })
    .filter(Boolean);
}
const TEXTES = {
    time: ['08:00', '12:30', '23:59', ''],
    date: ['2027-03-22', '2027-03-25', ''],
    number: ['0', '-5', '99999', '']
  },
  LIBRES = ['', 'motte', '<b>"\'&', 'é'.repeat(300), '45.45,6.9', '😀'];

for (const numero of NUMEROS)
  test(`robot ${numero} : ${GESTES} gestes au hasard, aucune erreur`, async () => {
    const { page: p, errors } = await openApp(browser, server.url, { serviceWorkers: 'block' });
    p.on('dialog', d => d.accept().catch(() => {}));
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} });
      window.open = () => null;
      // GPS : au centre de Val Claret, toujours à l'heure
      Object.defineProperty(navigator.geolocation, 'watchPosition', {
        configurable: true,
        value: ok => {
          const coords = { latitude: 45.4577, longitude: 6.9007, accuracy: 8 };
          return setTimeout(() => ok({ coords, timestamp: Date.now() }), 50);
        }
      });
    });
    await p.reload();
    await pret(p);
    const de = hasard(numero),
      un = L => L[Math.floor(de() * L.length)],
      vus = {},
      gestes = [];
    const verifier = async () => {
      const etat = await p.evaluate(() => ({
        ecrans: document.querySelectorAll('.view.on').length,
        journal: localStorage.getItem('tvi3.err'),
        largeur: document.documentElement.scrollWidth - innerWidth,
        titres: (document
          .querySelector('.view.on')
          ?.textContent.match(/\b(undefined|NaN|\[object Object\]|Invalid Date)\b/) || [''])[0]
      }));
      assert.deepEqual(
        { ...etat, errors },
        { ecrans: 1, journal: null, largeur: 0, titres: '', errors: [] },
        `robot ${numero}, derniers gestes :\n${gestes.slice(-12).join('\n')}`
      );
    };
    for (let i = 0; i < GESTES; i++) {
      const sort = de();
      try {
        if (sort < 0.08) {
          // toucher ou glisser n'importe où
          const [x, y, x2, y2] = [de() * 390, de() * 800, de() * 390, de() * 800];
          gestes.push(`${i} ${sort < 0.04 ? 'toucher' : 'glisser'} ${x | 0},${y | 0} → ${x2 | 0},${y2 | 0}`);
          await p.mouse.move(x, y);
          await p.mouse.down();
          if (sort >= 0.04) await p.mouse.move(x2, y2, { steps: 3 });
          await p.mouse.up();
        } else if (sort < 0.14) {
          gestes.push(`${i} défiler`);
          await p.mouse.move(195, 400);
          await p.mouse.wheel(0, (de() - 0.4) * 1500);
        } else {
          const L = await p.evaluate(atteignables);
          if (!L.length) continue;
          // de préférence ce qui a été le moins touché, pour aller partout
          const min = Math.min(...L.map(e => vus[e.genre] || 0)),
            e = un(de() < 0.7 ? L.filter(q => (vus[q.genre] || 0) === min) : L);
          vus[e.genre] = (vus[e.genre] || 0) + 1;
          const v = e.sorte === 'champ' ? un(TEXTES[e.type] || LIBRES) : de();
          gestes.push(`${i} ${e.nom}${e.sorte === 'bouton' ? '' : ' = ' + String(v).slice(0, 20)}`);
          if (e.sorte === 'bouton') await p.mouse.click(e.x, e.y);
          else
            await p.evaluate(
              ([x, y, w]) => {
                const c = document.elementFromPoint(x, y)?.closest('select,input,textarea');
                if (!c) return;
                c.value = c.tagName === 'SELECT' ? (c.options[Math.floor(w * c.options.length)]?.value ?? '') : w;
                for (const t of ['input', 'change']) c.dispatchEvent(new Event(t, { bubbles: true }));
              },
              [e.x, e.y, v]
            );
        }
      } catch (e) {
        // un geste qui recharge l'appli (import, mise à jour, mode essai) coupe la lecture : attendre et continuer
        if (!/navigation|context was destroyed|Target page/i.test(e.message)) throw e;
      }
      await pret(p);
      await verifier();
    }
    // et l'appli redémarre avec tout ce que le robot a laissé dans la mémoire
    await p.reload();
    await pret(p);
    gestes.push('rechargement');
    await verifier();
    if (process.env.BAVARD) console.log(Object.keys(vus).length, 'sortes touchées :', JSON.stringify(vus));
    await p.close();
  });
