// @ts-check
/* ================= Fenêtres : clavier et lecteur d'écran =================
 * À l'ouverture d'une fenêtre (.dlg.on), le focus y entre ; Tab reste dedans ; à la fermeture, il revient
 * sur le bouton qui l'avait ouverte. Les fenêtres s'ouvrent et se ferment en changeant leur classe « on » :
 * on observe donc ce changement plutôt que de modifier chaque bouton. */
const ouvertePar = new Map();
/** @type {(d: any) => any[]} */
const elementsFocalisables = d =>
  [...d.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')].filter(
    x => !x.disabled && x.offsetParent !== null
  );
const surveillanceFenetres = new MutationObserver(ms =>
  ms.forEach(m => {
    const d = m.target,
      on = /** @type {any} */ (d).classList.contains('on');
    if (on && !ouvertePar.has(d)) {
      ouvertePar.set(d, document.activeElement);
      requestAnimationFrame(() => {
        if (d.contains(document.activeElement)) return; // un champ a déjà pris le focus
        const box = /** @type {any} */ (d).firstElementChild;
        box.setAttribute('tabindex', '-1');
        box.focus();
      });
    } else if (!on && ouvertePar.has(d)) {
      const back = ouvertePar.get(d);
      ouvertePar.delete(d);
      if (back && back.isConnected && back !== document.body && typeof back.focus === 'function') back.focus();
    }
  })
);
document
  .querySelectorAll('.dlg')
  .forEach(d => surveillanceFenetres.observe(d, { attributes: true, attributeFilter: ['class'] }));
/* Calques et fiche : ouverts par-dessus la carte sans la bloquer (Tab peut en sortir). Le bouton « Calques » dit s'il
 * est ouvert ; la fiche reçoit le focus quand le bouton touché a disparu (liste, autre écran), et le rend ensuite. */
new MutationObserver(() =>
  document
    .getElementById('layBtn')
    .setAttribute('aria-expanded', String(document.getElementById('lay').classList.contains('on')))
).observe(document.getElementById('lay'), { attributes: true, attributeFilter: ['class'] });
const fiche = document.getElementById('sheet');
let ficheOuverte = false;
new MutationObserver(() => {
  const on = fiche.classList.contains('on'),
    a = document.activeElement;
  if (on === ficheOuverte) return;
  ficheOuverte = on;
  if (on && (a === document.body || !a.getClientRects().length)) fiche.focus({ preventScroll: true });
  else if (!on && fiche.contains(a)) document.getElementById('map').focus({ preventScroll: true });
}).observe(fiche, { attributes: true, attributeFilter: ['class'] });
document.addEventListener('keydown', e => {
  if (e.key === 'Tab') {
    const d = document.querySelector('.dlg.on');
    if (!d) return;
    const f = elementsFocalisables(d);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) {
      e.preventDefault();
      f[f.length - 1].focus();
    } else if (!e.shiftKey && (i === -1 || i === f.length - 1)) {
      e.preventDefault();
      f[0].focus();
    }
    return;
  }
  // éléments rendus cliquables avec role="button" (étapes du trajet) : Entrée et Espace les activent
  if (
    (e.key === 'Enter' || e.key === ' ') &&
    /** @type {any} */ (e.target).matches &&
    /** @type {any} */ (e.target).matches('[role=button]:not(button)')
  ) {
    e.preventDefault();
    /** @type {any} */ (e.target).click();
  }
});
