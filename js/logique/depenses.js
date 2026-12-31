// @ts-check
/*
 * Dépenses du séjour partagées à parts égales : ce que chacun a avancé, et les remboursements les plus courts.
 * Calcul en centimes, testé dans tests/confort.test.mjs.
 */
/** @typedef {{ q: string, c: number, n: string, j?: string }} Depense q : qui a payé ; c : centimes ; n : pour quoi ; j : jour */

/** « 12,50 » → 1250 centimes ; null si ce n'est pas un montant. @type {(t: string) => number | null} */
export function centimes(t) {
  const s = String(t).replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
  const c = Math.round(Number(s) * 100);
  return c > 0 ? c : null;
}
/** 1250 → « 12,50 € » @type {(c: number) => string} */
export const euros = c =>
  (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
/**
 * Soldes et remboursements. Les centimes qui ne se partagent pas vont aux premiers de la liste : la somme reste juste.
 * @param {string[]} gens
 * @param {Depense[]} depenses
 */
export function comptes(gens, depenses) {
  const total = depenses.reduce((a, d) => a + d.c, 0),
    n = gens.length || 1,
    base = Math.floor(total / n),
    reste = total - base * n;
  const soldes = gens.map((q, i) => ({
    q,
    s: depenses.filter(d => d.q === q).reduce((a, d) => a + d.c, 0) - base - (i < reste ? 1 : 0)
  }));
  const doit = soldes.filter(x => x.s < 0).map(x => ({ ...x })),
    recoit = soldes.filter(x => x.s > 0).map(x => ({ ...x }));
  /** @type {{ de: string, a: string, c: number }[]} */
  const virements = [];
  while (doit.length && recoit.length) {
    doit.sort((a, b) => a.s - b.s);
    recoit.sort((a, b) => b.s - a.s);
    const c = Math.min(-doit[0].s, recoit[0].s);
    virements.push({ de: doit[0].q, a: recoit[0].q, c });
    doit[0].s += c;
    recoit[0].s -= c;
    if (!doit[0].s) doit.shift();
    if (!recoit[0].s) recoit.shift();
  }
  return { total, part: Math.round(total / n), soldes, virements };
}
