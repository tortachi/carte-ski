// @ts-check
/*
 * Séjour › Pense-bête : fiche médicale (reprise dans SOS), forfait, objets laissés, réservations, départ, et dépenses
 * partagées. Gardé sur ce téléphone (tvi3.pense) ; rien n'est envoyé.
 */
import { $, avertir, couper, estHeure, estJour, html, objet, partager, tableau } from '../base/outils.js';
import { ecrire, lire } from '../base/stockage.js';
import { aujourdhui } from '../base/temps.js';
import { centimes, comptes, euros } from '../logique/depenses.js';
import { quandEcran } from './navigation.js';
const CLE = 'tvi3.pense';
/** Champs simples : [clé, nom, exemple, longueur]. @typedef {[string, string, string, number]} Champ */
/** @type {Champ[]} */
const MEDICAL = [
  ['nom', 'Nom et âge', '', 60],
  ['prevenir', 'Personne à prévenir et son téléphone', '', 80],
  ['groupe', 'Groupe sanguin', 'O+', 10],
  ['allergies', 'Allergies', 'Pénicilline…', 120],
  ['traitements', 'Traitements et maladies', '', 160],
  ['assurance', 'Assurance : nom, contrat, téléphone', '', 120]
];
/** @type {Champ[]} */
const AFFAIRES = [
  ['forfait', 'Numéro de forfait (à donner en cas de perte)', '', 40],
  ['voiture', 'Voiture garée', 'Parking, étage, place', 80],
  ['casier', 'Casier à skis', 'Magasin, numéro', 80],
  ['depart', 'Départ', 'Clés avant 10 h, navette à 11 h', 200],
  ['budget', 'Budget du séjour, en euros', '800', 10]
];
/** @typedef {{ j: string, h: string, n: string }} Reservation */
/** @type {() => { txt: Record<string, string>, resa: Reservation[], gens: string[], dep: import('../logique/depenses.js').Depense[] }} */
function charger() {
  const p = objet(lire(CLE, {})),
    t = objet(p.txt);
  /** @type {Record<string, string>} */
  const txt = {};
  for (const [k] of [...MEDICAL, ...AFFAIRES]) if (typeof t[k] === 'string') txt[k] = t[k];
  const gens = tableau(p.gens).filter(g => typeof g === 'string' && g);
  return /** @type {any} */ ({
    txt,
    resa: tableau(p.resa)
      .map(objet)
      .filter(r => estJour(r.j) && estHeure(r.h) && typeof r.n === 'string')
      .sort((a, b) => (a.j + a.h < b.j + b.h ? -1 : 1)),
    gens,
    dep: tableau(p.dep)
      .map(objet)
      .filter(d => gens.includes(d.q) && Number.isInteger(d.c) && d.c > 0 && typeof d.n === 'string')
  });
}
/** @type {(change: (p: ReturnType<typeof charger>) => void) => boolean} */
function modifier(change) {
  const p = charger();
  change(p);
  return ecrire(CLE, p);
}
/** @type {(c: Champ, v: string) => any} */
const champ = ([k, nom, ex, max], v) =>
  html`<label class="note-resto" for="pb-${k}">${nom}</label>
    <input
      type="text"
      id="pb-${k}"
      data-pense="${k}"
      maxlength="${max}"
      autocomplete="off"
      placeholder="${ex}"
      value="${v}"
    />`;
/** Partie dépliable, ouverte si elle l'était. @type {(id: string, titre: string, corps: any) => any} */
const partie = (id, titre, corps) => {
  const ouverte = /** @type {any} */ (document.getElementById(id))?.open;
  return html`<details class="more" id="${id}" ${ouverte ? 'open' : ''}>
    <summary>${titre}</summary>
    ${corps}
  </details>`;
};
/** Fiche médicale pour les secours, en lecture (écran SOS). @type {() => string} */
export function ficheMedicaleHTML() {
  const { txt } = charger(),
    lignes = MEDICAL.filter(([k]) => txt[k]);
  return html`<h3>Fiche médicale</h3>
    ${
      lignes.length
        ? html`<ul class="small temps-jour">
            ${lignes.map(([k, nom]) => html`<li><span>${nom}</span><b>${txt[k]}</b></li>`)}
          </ul>`
        : html`<p class="small">
            Vide. À remplir dans Séjour › Pense-bête : personne à prévenir, allergies, traitements, assurance.
          </p>`
    }`;
}
/** @type {(p: ReturnType<typeof charger>) => any} */
function depensesHTML({ gens, dep, txt }) {
  const c = comptes(gens, dep),
    budget = centimes(txt.budget || '');
  return html`<form id="pbGens" class="row">
      <label class="note-resto w100" for="pbQui">Qui partage ?</label>
      <input type="text" id="pbQui" maxlength="20" autocomplete="off" placeholder="Prénom" class="f1 minw0" />
      <button class="btn ghost">Ajouter</button>
    </form>
    ${gens.length ? html`<div class="chips mt6">${gens.map((g, i) => html`<button type="button" class="chip" data-sansqui="${i}" aria-label="Retirer ${g}">${g} ×</button>`)}</div>` : ''}
    ${
      gens.length
        ? html`<form id="pbDep">
            <label class="note-resto" for="pbQuoi">Dépense</label>
            <input
              type="text"
              id="pbQuoi"
              maxlength="40"
              autocomplete="off"
              placeholder="Courses, restaurant…"
              required
            />
            <label class="note-resto" for="pbMontant">Montant en euros</label>
            <input type="text" id="pbMontant" inputmode="decimal" maxlength="10" autocomplete="off" required />
            <label class="note-resto" for="pbPar">Payé par</label>
            <select id="pbPar">
              ${gens.map(g => html`<option>${g}</option>`)}
            </select>
            <button class="btn acc w100 mt10">Ajouter la dépense</button>
          </form>`
        : ''
    }
    ${dep.map(
      (d, i) =>
        html`<div class="ligne-dep small">
          <span>${d.n} (${d.q})</span><b>${euros(d.c)}</b
          ><button type="button" class="btn ghost sm" data-sansdep="${i}" aria-label="Retirer ${d.n}">×</button>
        </div>`
    )}
    ${
      dep.length
        ? html`<div class="pad10 card">
            <p>
              Total <b>${euros(c.total)}</b>${gens.length > 1 ? html`, soit ${euros(c.part)} chacun` : ''}.
              ${budget ? (c.total <= budget ? `Reste ${euros(budget - c.total)} sur le budget.` : `Budget dépassé de ${euros(c.total - budget)}.`) : ''}
            </p>
            ${c.virements.map(v => html`<p>${v.de} doit <b>${euros(v.c)}</b> à ${v.a}</p>`)}
            <button type="button" class="btn ghost" data-comptes>Envoyer les comptes</button>
          </div>`
        : ''
    }`;
}
function afficher() {
  const p = charger(),
    remplis = (/** @type {Champ[]} */ l) => l.map(c => champ(c, p.txt[c[0]] ?? ''));
  $('#penseOut').innerHTML = html`<p class="small">
      Gardé sur ce téléphone et dans votre fichier de sauvegarde. Rien n'est envoyé.
    </p>
    ${partie(
      'pbMed',
      'Fiche médicale et assurance',
      html`${remplis(MEDICAL)}
        <p class="small">Visible dans SOS, sans code, pour qui vous porte secours.</p>`
    )}
    ${partie('pbAff', 'Forfait, voiture, casier, départ', remplis(AFFAIRES))}
    ${partie(
      'pbResa',
      `Réservations${p.resa.length ? ` (${p.resa.length})` : ''}`,
      html`${p.resa.map(
          (r, i) =>
            html`<div class="ligne-dep small">
              <span
                >${new Date(r.j + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
                à ${r.h}</span
              ><b>${r.n}</b
              ><button type="button" class="btn ghost sm" data-sansresa="${i}" aria-label="Retirer ${r.n}">×</button>
            </div>`
        )}
        <form id="pbR">
          <label class="note-resto" for="pbRn">Restaurant ou activité</label>
          <input
            type="text"
            id="pbRn"
            maxlength="80"
            autocomplete="off"
            placeholder="Nom, nombre de personnes, téléphone"
            required
          />
          <label class="note-resto" for="pbRj">Jour et heure</label>
          <div class="row">
            <input type="date" id="pbRj" value="${aujourdhui()}" required /><input
              type="time"
              id="pbRh"
              value="12:30"
              aria-label="Heure"
              required
            />
          </div>
          <button class="btn acc w100 mt10">Ajouter la réservation</button>
        </form>`
    )}
    ${partie('pbArgent', `Dépenses partagées${p.dep.length ? ` (${p.dep.length})` : ''}`, depensesHTML(p))}`;
}
/** @type {(e: any) => void} */
function envoyer(e) {
  e.preventDefault();
  let ok;
  if (e.target.id === 'pbGens') {
    const n = couper($('#pbQui').value.trim(), 20);
    if (!n) return;
    if (charger().gens.includes(n)) return void avertir(`${n} est déjà dans la liste`);
    ok = modifier(p => p.gens.push(n));
  } else if (e.target.id === 'pbDep') {
    const c = centimes($('#pbMontant').value);
    if (c === null) return void avertir('Montant à écrire comme 12,50');
    ok = modifier(p => p.dep.push({ q: $('#pbPar').value, c, n: $('#pbQuoi').value.trim() || 'Dépense' }));
  } else ok = modifier(p => p.resa.push({ j: $('#pbRj').value, h: $('#pbRh').value, n: $('#pbRn').value.trim() }));
  if (ok) afficher();
}
/** @type {(e: any) => void} */
function clic(e) {
  const b = e.target.closest('button');
  if (!b) return;
  const { sansqui, sansdep, sansresa } = b.dataset;
  if (sansqui) {
    const p = charger(),
      g = p.gens[+sansqui];
    if (p.dep.some(d => d.q === g)) return void avertir(`${g} a payé une dépense : retirez-la d’abord`);
    modifier(x => x.gens.splice(+sansqui, 1));
  } else if (sansdep) modifier(p => p.dep.splice(+sansdep, 1));
  else if (sansresa) modifier(p => p.resa.splice(+sansresa, 1));
  else if ('comptes' in b.dataset) {
    const p = charger(),
      c = comptes(p.gens, p.dep);
    return void partager(
      {
        text: [
          `Dépenses du séjour : ${euros(c.total)}, ${euros(c.part)} chacun.`,
          ...c.virements.map(v => `${v.de} doit ${euros(v.c)} à ${v.a}.`)
        ].join('\n')
      },
      'Comptes copiés'
    );
  } else return;
  afficher();
}
quandEcran('vMe', afficher);
export function initialiserPense() {
  const z = $('#penseOut');
  z.addEventListener('submit', envoyer);
  z.addEventListener('click', clic);
  z.addEventListener('change', (/** @type {any} */ e) => {
    const k = e.target.dataset.pense;
    if (k && modifier(p => (p.txt[k] = e.target.value.trim()))) avertir('Enregistré');
  });
}
