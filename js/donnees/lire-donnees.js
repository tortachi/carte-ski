// @ts-check
/*
 * Lecture de data.json, lancée avant le reste : index.html charge ce fichier à part, avant main.js. Sinon la demande
 * attendrait que tous les modules soient arrivés, soit près d'une demi-seconde de plus sur un réseau lent.
 */
export const lectureDonnees = fetch('data.json', { signal: AbortSignal.timeout(40e3) }).then(r => {
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
});
lectureDonnees.catch(() => {}); // l'échec est montré par js/demarrage.js
