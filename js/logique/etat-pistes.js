// @ts-check
/*
 * État supposé des pistes à une heure donnée. Une piste est supposée ouverte si l'on peut y skier depuis une
 * remontée supposée ouverte à cette heure : on part du haut ou du pied des remontées ouvertes, on suit les
 * pistes vers le bas et les remontées ouvertes vers le haut. Les heures de fermeture viennent de
 * js/base/saison.js (pas de l'état publié en direct) : c'est une estimation. Pur calcul, sans accès à la page.
 */

/**
 * @param {{ N: number, off: ArrayLike<number>, to: ArrayLike<number>, ty: ArrayLike<number>, rf: ArrayLike<number>, lift: (number[] | undefined)[] }} G réseau
 * @param {string[]} idsRemontees identifiants des remontées, dans l'ordre de G.lift (ordre de data.json)
 * @param {number} minutes heure visée, en minutes depuis minuit
 * @param {{ ouverture: number, fermeture: number, fermetures: Map<string, number> }} h heures : ouverture, fermeture par défaut, fermeture par remontée
 * @returns {Set<number>} indices des pistes supposées ouvertes
 */
export function pistesSupposees(G, idsRemontees, minutes, h) {
  const remonteeOuverte = i => {
    const fin = h.fermetures.get(idsRemontees[i]) ?? h.fermeture;
    return minutes >= h.ouverture && minutes < fin;
  };
  const atteint = new Uint8Array(G.N),
    file = [],
    ouvertes = new Set();
  const atteindre = n => {
    if (!atteint[n]) {
      atteint[n] = 1;
      file.push(n);
    }
  };
  G.lift.forEach((ends, i) => {
    if (ends && remonteeOuverte(i)) ends.forEach(atteindre);
  });
  while (file.length) {
    const u = /** @type {number} */ (file.pop());
    for (let j = G.off[u]; j < G.off[u + 1]; j++) {
      const t = G.ty[j];
      if (t === 0) {
        ouvertes.add(G.rf[j]);
        atteindre(G.to[j]);
      } else if ((t === 1 || t === 3) && remonteeOuverte(G.rf[j])) {
        atteindre(G.to[j]);
      }
    }
  }
  return ouvertes;
}
