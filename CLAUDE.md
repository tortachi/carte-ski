# Carte Tignes – Val d'Isère

Site statique en français (HTML, CSS, modules ES, sans compilation), hors ligne, publié sur GitHub Pages quand les
tests passent sur `main`. Usage : téléphone, au soleil, avec des gants, réseau faible.

## Lire peu

- **Jamais en entier** : `package-lock.json`, `sw.js` (généré), `data.json`, `graph.json`, `vendor/`, `fond/`, `sun/`,
  `tools/etat/exemples/`, `tools/donnees/*.json`.
- **Par morceaux** : `index.html` (chercher l'`id`) et les tests (`grep -n "^test(" tests/appli*.mjs`).
- Chaque fichier de `js/` commence par un commentaire qui dit son rôle : `head -5 js/<dossier>/*.js` avant d'ouvrir.
- Les docs, seulement si le sujet le demande : `docs/developpement.md` (règles, tests, publication),
  `docs/comprendre-le-code.md` (idées, calcul de trajet, hors ligne, 3D), `docs/donnees.md`, `docs/sejour.md`.

## Où chercher

| Sujet                                        | Fichiers                                                          |
| -------------------------------------------- | ----------------------------------------------------------------- |
| Dates, horaires, train violet                | `js/base/saison.js`                                               |
| Horaires des navettes                        | `js/trajet/horaires.js`, `js/base/horaires-navettes.js`           |
| Corrections d'après le plan officiel         | `js/base/plan-officiel.js`                                        |
| Outils (`$`, `html`, `avertir`, `squelette`) | `js/base/outils.js`                                               |
| État partagé, événements                     | `js/etat.js`, `js/base/evenements.js`                             |
| Écran Aujourd'hui                            | `js/aujourdhui/ecran.js`, `cartes.js`                             |
| Aller à… : formulaire, calcul, résultat      | `js/trajet/lieux.js`, `calcul.js`, `resultat.js`                  |
| Ma journée ; préférence, pistes évitées       | `js/trajet/journee.js`, `journee-calcul.js`, `journee-carte.js`, `journee-donnees.js`, `preferences.js`                      |
| Carte « Prochaine étape »                    | `js/trajet/prochaine-etape.js`                                      |
| Rythme mesuré d'après les traces             | `js/gps/rythme.js`, `js/logique/rythme.js`                        |
| Marges, plan B d'un trajet ; files d'attente  | `js/trajet/plan-b.js`, `js/logique/marges.js` ; `js/gps/attentes.js`, `js/logique/affluence.js` |
| Batterie faible ; quel forfait               | `js/gps/batterie.js` ; `js/ski/forfait.js`                        |
| Guidage ; repris après une fermeture         | `js/gps/guidage.js`, `js/gps/reprise-guidage.js`                  |
| Guidage à la voix                            | `js/gps/voix.js`                                                  |
| « Revoir la journée » (trace rejouée)        | `js/gps/revoir.js`, `js/logique/revoir.js`                        |
| Détail d'une journée du carnet               | `js/gps/bilan-journee.js`, `js/logique/bilan-journee.js`          |
| Encore en haut après la fermeture            | `js/trajet/encore-en-haut.js`                                     |
| Dijkstra, réseau, soleil (sans page)         | `js/logique/`                                                     |
| Chercher, Séjour, SOS, navigation            | `js/ecrans/` (mots cherchés : `mots-cles.js`)                      |
| Fiche, calques, déplacement de la carte      | `js/carte/`                                                       |
| Remontées fermées, vent                      | `js/ouvertures/`, `js/logique/ouvertures.js`, `tools/etat/`       |
| Fiche médicale, forfait ; signal SOS         | `js/ecrans/pense-bete.js` ; `js/ecrans/signal.js`                 |
| Boucle proposée ; trajets gardés             | `js/trajet/boucle.js` ; `js/trajet/trajets-gardes.js`             |
| Styles                                       | un fichier par partie dans `css/` (voir ci-dessous)               |
| Tests dans le navigateur                     | `tests/appli*.test.mjs` (un par thème), `tests/parcours.test.mjs` |
| Hors ligne, mise à jour                      | `tools/sw-body.js` (modèle de `sw.js`), `js/appli/mise-a-jour.js` |
| Mode essai, sauvegarde, journal, fenêtres    | `js/donnees/`                                                     |
| Suivi GPS, traces, partage, alerte de retour | `js/gps/`                                                         |
| Météo, soleil et neige                       | `js/meteo/`                                                       |
| Dernière descente, planning de la journée    | `js/ski/`                                                         |
| Plan schématique (dessin SVG)                | `js/schema/`, `js/logique/schema.js`                              |
| Vue 3D (relief, calques, toucher)            | `js/vue3d/`                                                       |
| Résumé, image partagée, fraîcheur            | `js/resume/`                                                      |
| Démarrage de l'appli ; en panne              | `js/demarrage.js`, `js/main.js` (liste des modules) ; `js/secours.js` |
| Refaire `graph.json`, `relief.png`           | `tools/donnees/` (`README.md`)                                    |
| Contrôle du site en ligne, ticket de panne   | `tools/controle-site.mjs`, `tools/surveillance.mjs`               |

Styles : `base` (couleurs, en-tête), `carte`, `vue3d`, `ecrans` (cartes, formulaires, listes), `panneaux` (fiche, calques,
onglets, fenêtres, mode gants, grand écran), `utilitaires`, `schema`, `ouvertures`, `etats` (squelettes, erreurs, vide,
message, Chercher), `ecran-noir`. Trouver une règle : `grep -rno "\.sheet[^}]*}" css/`. L'ordre des `<link>` dans `index.html` compte.

## Commandes

```sh
npm ci && npm run fonds                        # une fois (les fonds ne sont pas dans Git)
npm run test:court -- tests/parcours.test.mjs  # un fichier, échecs seulement
npm run test:court                             # tout (2 min), échecs seulement
npm run format && npm run sw                   # avant chaque commit ; sans « sw », le test hors-ligne échoue
```

Pendant le travail, lancer seulement les tests concernés ; tout lancer une fois à la fin.

## Règles (vérifiées par les tests)

- Français partout : noms, commentaires, messages. 400 lignes au plus par fichier de `js/`, aucun cycle d'imports ;
  `js/logique` sans accès à la page ; `js/base` sans accès à la page sauf `outils.js` (sélecteur, messages),
  `stockage.js` (localStorage) et `erreurs.js` (erreurs globales).
- `// @ts-check` et un type JSDoc à tout paramètre partout dans `js/`.
- HTML par le gabarit `` html`…` `` ; ni `style="…"`, ni `onclick="…"`, ni site externe hors CSP (`index.html`).
- Zones tactiles de 44 px, contraste AA en clair et en sombre, échec affiché sur place avec `afficherErreur`.
- Nouveau fichier de `js/` : l'ajouter dans `js/main.js` (sauf vue 3D, plan schématique : `js/carte/a-la-demande.js`). Changement visible : une ligne dans `js/base/nouveautes.js`.

## À ne pas faire

- Pousser sur `main` ou fusionner sans accord : une fusion publie le site sur les téléphones.
- Ajouter des données des stations (horaires, ouvertures) sans vérifier le droit de les réutiliser : le dépôt est public.
- Renommer les clés `tvi3.*` du stockage : les données des téléphones seraient perdues.
