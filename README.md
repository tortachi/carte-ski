# Carte Tignes – Val d'Isère

Carte des pistes pour le téléphone, utilisable sans réseau : fonds IGN et vue 3D, calcul de trajet avec
heure d'arrivée, heure limite pour rentrer, pistes au soleil, météo par altitude, suivi GPS, rendez-vous
à deux, résumé du séjour. C'est un site statique (HTML, CSS et JavaScript, sans compilation) publié avec
GitHub Pages.

## Contenu du dépôt

| Chemin                        | Rôle                                                                                                                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`                  | Interface (structure des écrans)                                                                                                                                                    |
| `css/app.css`                 | Styles de l'appli, par partie ; en fin de fichier, les classes utilitaires (`mt0`, `w100`, `f1`…) et de couleur (`k-r`, `pt-resto`…). Pas de `style="…"` : la CSP le refuse         |
| `js/00-saison.js`             | **Réglages de la saison** : dates du séjour par défaut, ouverture, fermetures, navettes, train violet                                                                               |
| `js/01-…16-*.js`              | Le code de l'appli, découpé par thème (voir l'en-tête de chaque fichier)                                                                                                            |
| `js/main.js`                  | Point d'entrée : importe les modules dans l'ordre                                                                                                                                   |
| `data.json`                   | Pistes, remontées et points d'intérêt (OpenStreetMap, corrigés d'après le plan officiel)                                                                                            |
| `graph.json`                  | Réseau utilisé pour le calcul de trajet                                                                                                                                             |
| `fond/`, `sun/`, `relief.png` | Fonds de carte IGN, calques d'ensoleillement, relief de la vue 3D                                                                                                                   |
| `sw.js`                       | Service worker (hors ligne). **Généré** par `tools/build-sw.mjs`, ne pas modifier à la main                                                                                         |
| `tools/`                      | Générateur de `sw.js` ; copie de three.js dans `vendor/` (`npm run vendor`) ; scripts de génération des données dans `tools/donnees/` ; état des pistes Lumiplan dans `tools/etat/` |
| `vendor/`                     | three.js (vue 3D) : copie exacte du paquet npm `three` figé dans `package.json`, vérifiée par le test `vendor`                                                                      |
| `tests/`                      | Tests automatiques                                                                                                                                                                  |

Les fichiers de `js/` sont des modules ES, chargés par `js/main.js` (seul script de `index.html`). Chacun
importe explicitement ce qu'il utilise des autres. Au chargement, un module ne lit que la couche de base
(`00` saison, `01` outils, `02` constantes), qui n'importe aucun fichier suivant : les autres dépendances,
même circulaires, ne servent qu'une fois l'appli lancée (par `15-outils-ski.js`, après lecture de
`data.json`). Une variable modifiée depuis un autre fichier passe par sa fonction `setX` (un import ne se
réaffecte pas). Les principales variables partagées : `PI` (pistes), `LI` (remontées), `PO` (points), `ST` (réglages), `ME` (position GPS),
`G` (réseau de trajet, décrit en tête de `js/06-trajet.js`). Coordonnées de carte : 1 unité = 10 m.
Heures : en minutes depuis minuit (540 = 9 h), toujours à l'heure de Paris (`nowMin`, `todayStr`,
`parisTime` dans `js/01-outils.js`), même si le téléphone est réglé sur un autre fuseau.

Les modules ne se chargent pas depuis un fichier ouvert directement (`file://`) : pour essayer l'appli sur
son ordinateur, passer par un petit serveur, par exemple `npx serve .` ou `python3 -m http.server`, puis
ouvrir `http://localhost:…`.

**Sécurité** : `index.html` déclare une politique de sécurité (CSP). Elle n'autorise que les scripts du site
(pas de `onclick="…"` ni de `<script>` écrit dans la page) et ne laisse contacter qu'Open-Meteo et l'IGN.
Pour un nouveau site externe, l'ajouter dans la balise `Content-Security-Policy`, sinon il sera bloqué.
Les styles aussi ne viennent que des fichiers du site : pas de `style="…"` dans le HTML ni dans les gabarits
(le test `code` le vérifie) ; une valeur calculée se pose depuis le script (`el.style.width = …`, voir `barW`).
Le HTML s'écrit avec le gabarit `` html`…` `` (dans `01-outils.js`) : tout ce qui est inséré par `${…}` est
échappé, sauf un autre gabarit `html` ou un `raw('…')` (texte fixe écrit dans le code). On affecte le résultat
directement (``el.innerHTML = html`…` ``) ; un tableau de gabarits s'insère tel quel, sans `.join('')`. Pendant
les tests, toute chaîne brute affectée à `innerHTML` est signalée comme une erreur (`gardeHTML` dans
`tests/aide.mjs`), et le texte affiché de chaque écran ne doit contenir ni balise ni `&lt;`.

**Erreurs** : chaque erreur JavaScript est signalée à l'écran et gardée (20 dernières) ; on les lit dans
Séjour › Journal des erreurs (visible seulement s'il y en a), avec un bouton pour les copier.

## Mettre à jour l'appli

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

```sh
npm install                 # une seule fois : outils de test et de mise en forme
# … modifications …
npm run format              # remet le code en forme (Prettier)
npm run sw                  # régénère sw.js : indispensable, sinon les téléphones gardent l'ancienne version
npm test                    # vérifie code, données, trajets, réglages et hors ligne
```

Puis envoyez les changements sur la branche `main` : GitHub Pages publie le site en une à deux minutes,
et les mêmes tests y tournent automatiquement (onglet **Actions**).

`npm run sw` calcule une empreinte de tous les fichiers de l'appli : dès que l'un d'eux change, la version
change, et chaque téléphone télécharge la nouvelle version à sa prochaine ouverture avec du réseau (ou
tout de suite avec le bouton « Version … » en bas de l'onglet Séjour). Le test `hors-ligne` échoue si on a
oublié de la régénérer.

La nouvelle version se télécharge en arrière-plan (seulement les fichiers modifiés : les autres sont recopiés depuis la version précédente), puis attend : elle ne remplace l'ancienne qu'à un
moment sûr (en quittant l'appli ou en y revenant, au démarrage suivant, ou avec le bouton « Version … »), jamais
pendant un guidage GPS, et la page se recharge aussitôt. Ainsi l'appli ne mélange jamais le code d'une version
avec les fichiers d'une autre. Le détail est en tête de `tools/sw-body.js` et de la section « Mise à jour » de
`js/15-outils-ski.js`.

### Version du séjour (gel avant le départ)

- **Gel le 13 mars 2027** : après cette date, plus de nouveauté sur `main`, seulement des corrections de bugs.
- Une fois le test complet fait sur les deux iPhone (mode avion compris), la version testée reçoit l'étiquette
  Git **`version-sejour`** :

  c'est l'automatisation `.github/workflows/version-sejour.yml` qui la pose : il suffit d'écrire le numéro de
  commit dans `.github/version-sejour.txt` et de fusionner sur `main` (ou, dans l'onglet **Actions**,
  « Étiquette version-sejour » › **Run workflow** pour étiqueter la dernière version de `main`).

- Pendant le séjour, une correction passe par une branche, `npm test`, puis `main`.
- **Retour arrière** si une correction casse quelque chose : on republie exactement la version étiquetée
  (nouveau commit sur `main`, rien n'est effacé de l'historique) :

  ```sh
  git checkout main && git pull
  git checkout version-sejour -- . && git commit -m "Retour à la version du séjour" && git push
  ```

  GitHub Pages la publie en une à deux minutes ; chaque téléphone la reprend à sa prochaine ouverture avec du
  réseau (ou tout de suite avec le bouton « Version … » de l'onglet Séjour).

### Chaque nouvelle saison

1. Revoir `js/00-saison.js` : dates du séjour, ouverture, fermetures, navettes, horaires du train violet.
   Le dépôt est public : n'y mettez pas votre logement (`maison: null`), réglez-le dans l'appli sur votre téléphone.
2. Revoir les textes d'horaires de l'onglet Séjour (« Infos pratiques ») dans `index.html`.
3. Vérifier les corrections du plan officiel dans `js/03-plan-officiel.js` avec le nouveau plan des pistes.
   Le test `donnees` signale tout nom de piste ou de remontée qui n'existe pas dans `data.json`.
4. `npm run sw` puis `npm test`.

Pistes, remontées et réseau de trajet ne changent pas d'une saison à l'autre sans intervention. Pour les
mettre à jour depuis OpenStreetMap (nouvelle remontée, piste tracée autrement), voir `tools/donnees/README.md` :
les scripts écrivent d'abord à part et comparent avec les fichiers servis.

L'état des remontées et des pistes (ouverture, horaires, damage, enneigement) est relevé dans les bulletins
Lumiplan par la tâche GitHub « État des pistes » et publié sur la branche `etat` : voir `tools/etat/README.md`.
L'appli le télécharge au démarrage puis toutes les 10 minutes (`js/16-etat-pistes.js`). Tant que le bulletin
est celui du jour et jusqu'à une heure après la fermeture, le calcul de trajet évite les remontées et pistes
fermées, attend l'ouverture d'une remontée annoncée plus tard, et suit les horaires du bulletin à la place des
heures de fermeture des réglages ; les fiches affichent l'état du jour. Une piste découpée dans le bulletin
(haut, bas) reste permise si une de ses parties est ouverte. Un trajet préparé le soir pour le lendemain, ou un
bulletin d'un autre jour, n'en tient pas compte.

Les dates du séjour et les heures de fermeture ne sont que des valeurs par défaut : chacun peut les
changer sur son téléphone dans Séjour › Réglages.

## Tests

`npm test` lance neuf séries :

- `tests/code.test.mjs` : relecture automatique du code par ESLint (nom de variable mal tapé ou supprimé,
  import oublié, variable inutilisée, erreurs classiques), module par module ; `sw.js` est relu à part. Il
  vérifie aussi que `js/main.js` importe tous les modules dans l'ordre et que la couche de base n'importe aucun
  fichier suivant ;
- `tests/donnees.test.mjs` : `data.json`, `graph.json`, réglages de saison, noms du plan officiel et heure de
  Paris (changements d'heure compris) ;
- `tests/appli.test.mjs` : l'appli dans un vrai navigateur (Chromium) : démarrage sans erreur, retour
  possible depuis chaque remontée vers chaque village, niveaux, fermetures, heure limite, recherche du
  point le plus proche, dates du séjour, import de sauvegarde, état des pistes du jour dans le trajet ;
- `tests/apparence.test.mjs` : contrastes et accessibilité (axe-core), en clair et en sombre, et rien qui
  déborde en largeur sur un petit téléphone ;
- `tests/hors-ligne.test.mjs` : `sw.js` à jour et complet ;
- `tests/vendor.test.mjs` : `vendor/` est bien la copie du paquet three.js déclaré ;
- `tests/generateurs.test.mjs` : les scripts de `tools/donnees/` reproduisent `graph.json`, `relief.png` et
  les calques d'ombre, et gardent les identifiants de `data.json` ;
- `tests/etat.test.mjs` : lecture des bulletins Lumiplan et rapprochement de leurs noms avec la carte ;
- `tests/mise-a-jour.test.mjs` : mise à jour de l'appli dans le navigateur (la nouvelle version attend, puis
  s'installe au bon moment ; bouton « Version » ; passage depuis une version d'avant ce mécanisme).

Le navigateur de test s'installe une fois avec `npx playwright install chromium`.

## Installer sur un iPhone

1. Ouvrez l'adresse du site (`https://VOTRE-NOM.github.io/carte-ski/`) dans **Safari**, en wifi.
   Patientez une minute : la carte se met en mémoire pour le hors-ligne (environ 14 Mo).
2. Touchez **Partager** › **Sur l'écran d'accueil**.
3. Ouvrez la carte depuis l'icône, touchez le bouton de localisation et **autorisez la position**.
4. La veille du départ, ouvrez-la une fois avec du réseau pour récupérer la dernière version.

Envoyez la même adresse au groupe : chacun a sa propre copie, ses pistes faites et ses points.
Les données restent sur le téléphone : pensez à l'export (Séjour › Sauvegarde).

## Bon à savoir

- Suivi GPS : l'écran doit rester allumé (limite de Safari sur iPhone). Prévoir une batterie externe.
- Météo : Open-Meteo, actualisée quand vous avez du réseau ; sinon la dernière prévision reste affichée.
- Licences (détail dans `LICENSE`) : code de l'appli MIT ; pistes © contributeurs OpenStreetMap (ODbL) ;
  fonds et relief © IGN (Licence Ouverte) ; météo Open-Meteo (CC BY 4.0, gratuit en usage non commercial) ;
  polices Barlow (OFL, texte dans `css/fonts/OFL.txt`) ; three.js (MIT).
- Appli personnelle et non officielle. Mentions (sécurité, confidentialité, hébergeur) : Séjour › À propos.
- Aperçu des liens partagés : `icons/og.jpg` (1200×630) et balises `og:` de `index.html`.
- L'ancienne présentation (`v1/`) a été retirée : elle écrivait dans les mêmes données avec un code plus
  ancien. Elle reste dans l'historique git si besoin.

## À faire

- Prix des restaurants d'altitude : remplir `RESTO_PRIX` dans `js/02-constantes.js` (1 à 4, d'après la carte
  du restaurant ou un ticket) pour Edelweiss, Le Signal, L'Alpage, Gigi, Le Panoramic, Folie Douce / La
  Fruitière, Le Refuge de Solaise, Les Marmottes et Le Palet. Tant qu'un prix vaut `null`, rien n'est affiché ;
  le lien « Voir les avis » marche déjà.
