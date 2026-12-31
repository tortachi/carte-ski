# Développement

## Installer

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

```sh
npm install                       # une seule fois : outils de test et de mise en forme
npm run fonds                     # fonds de carte, calques de soleil et relief (13 Mo, voir donnees.md)
npx playwright install chromium webkit   # une seule fois : navigateurs des tests
```

Les modules ne se chargent pas depuis un fichier ouvert directement (`file://`) : pour essayer l'appli sur
son ordinateur, passer par un petit serveur, par exemple `npx serve .` ou `python3 -m http.server`, puis
ouvrir `http://localhost:…`.

## Mettre à jour l'appli

```sh
git checkout -b ma-correction     # une branche par changement
# … modifications …
# changement visible pour le groupe ? une ligne dans js/base/nouveautes.js (voir plus bas)
npm run format                    # remet le code en forme (Prettier)
npm run sw                        # régénère sw.js : indispensable, sinon les téléphones gardent l'ancienne version
npm test                          # vérifie code, données, trajets, réglages et hors ligne
```

Puis ouvrez une pull request vers `main`. Les tests y tournent automatiquement (onglet **Actions**). Une fois
fusionnée sur `main`, l'automatisation **Tests et publication** relance les tests et, s'ils passent, publie le
site sur GitHub Pages (une à deux minutes) : une version qui ne passe pas les tests n'arrive jamais sur les
téléphones.

Réglage nécessaire une fois pour toutes : **Settings › Pages › Source = « GitHub Actions »**.

`npm run sw` calcule une empreinte de tous les fichiers de l'appli : dès que l'un d'eux change, la version
change, et chaque téléphone télécharge la nouvelle version à sa prochaine ouverture avec du réseau (ou
tout de suite avec le bouton « Version … » en bas de l'onglet Séjour). Le test `hors-ligne` échoue si on a
oublié de la régénérer. Le fonctionnement est expliqué dans [comprendre-le-code.md](comprendre-le-code.md).

### Nouveautés

Chaque changement visible pour les utilisateurs s'ajoute dans `js/base/nouveautes.js`, en tête de liste, à la date
du jour (plusieurs changements du même jour vont dans la même entrée). Ces phrases sont lues par le groupe dans
**Séjour › Nouveautés** (les 6 premiers points du dernier jour, le reste replié : mettre l'essentiel en premier), et chaque téléphone affiche « Appli mise à jour » une fois après avoir reçu une version
plus récente. Écrire pour un skieur, pas pour un développeur : « la météo se charge plus vite », pas « une seule
requête ». Pendant le séjour, c'est aussi ce qui permet de dire quelle version a apporté un problème.

## Commandes

| Commande                | Rôle                                                                          |
| ----------------------- | ----------------------------------------------------------------------------- |
| `npm test`              | tous les tests                                                                |
| `npm run test:court`    | les tests, échecs seulement (`-- tests/parcours.test.mjs` : un seul fichier)  |
| `npm run format`        | remet le code en forme (`format:check` vérifie seulement)                     |
| `npm run lint`          | ESLint sur `js`, `tests` et `tools` (règles de base ; configuration dans `eslint.config.js`) |
| `npm run types`         | vérifie les types de tout `js/` (TypeScript, sans compilation) |
| `npm run sw`            | régénère `sw.js`                                                              |
| `npm run fonds`         | télécharge fonds, calques et relief (`-- --paquet` : fabrique leur archive)   |
| `npm run soleil`        | refait les calques d'ombre et l'ensoleillement des pistes                     |
| `npm run vendor`        | refait `vendor/three.js` après une mise à jour de three.js                    |
| `npm run veille-osm`    | nouveautés OpenStreetMap depuis la dernière veille (voir donnees.md)          |
| `npm run controle-site` | contrôle du site en ligne (voir plus bas)                                     |
| `python3 tools/fond-schema.py` | fabrique `schema-fond.webp`, le fond du plan schématique (à lancer à la main après une mise à jour des fonds ; Python 3 et Pillow) |

## Règles du code

- **Français** partout : noms de variables et de fonctions, commentaires, messages.
- **Couches sans cycle** : voir [comprendre-le-code.md](comprendre-le-code.md). Un nouveau fichier va dans
  le dossier de son thème et dans `js/main.js`, à sa place dans l'ordre.
- **Taille** : 400 lignes au plus par fichier de `js/` (le test `code` le vérifie) ; au-delà, découper.
- Chaque fichier commence par un commentaire qui dit ce qu'il fait.

### Sécurité

`index.html` déclare une politique de sécurité (CSP). Elle n'autorise que les scripts du site (pas de
`onclick="…"` ni de `<script>` écrit dans la page) et ne laisse contacter qu'Open-Meteo, l'IGN et le
fichier `remontees.json` de ce dépôt et le bulletin d'avalanche publié par le dépôt carte-rando
(raw.githubusercontent.com). Pour un
nouveau site externe, l'ajouter dans la balise `Content-Security-Policy`, sinon il sera bloqué.

Le site ne peut pas interdire son affichage dans une autre page (`<iframe>`) : `frame-ancestors` ne se pose pas dans une balise `<meta>`, et GitHub Pages n'envoie pas d'en-tête personnalisé. Sans authentification ni donnée personnelle sur le site, le risque est faible ; à reconsidérer si le site change.

Les styles aussi ne viennent que des fichiers du site : pas de `style="…"` dans le HTML ni dans les gabarits
(le test `code` le vérifie) ; une valeur calculée se pose depuis le script (`el.style.width = …`, voir
`largeurBarres` dans `js/base/outils.js`).

Le HTML s'écrit avec le gabarit `` html`…` `` (`js/base/outils.js`) : tout ce qui est inséré par `${…}` est
échappé, sauf un autre gabarit `html` ou un `brut('…')` (texte fixe écrit dans le code). On affecte le résultat
directement (``el.innerHTML = html`…` ``) ; un tableau de gabarits s'insère tel quel, sans `.join('')`. Pendant
les tests, toute chaîne brute affectée à `innerHTML` est signalée comme une erreur (`gardeHTML` dans
`tests/aide.mjs`), et le texte affiché de chaque écran ne doit contenir ni balise ni `&lt;`.
- Nouveau fichier de tests : appeler `preparer()` (`tests/aide.mjs`) une fois, puis `openApp` ou `ouvrir` dans chaque test.

### Chargement, vide, erreur

Une zone qui attend un résultat affiche `squelette('Calcul…', 4)` ; un échec s'affiche au même endroit avec
`afficherErreur(zone, titre, texte, relancer)` (bouton « Réessayer »), jamais seulement dans un message bref ; une
liste vide dit quoi faire ensuite. Tout ce qui se touche fait 44 px de haut au moins (test `parcours`).

### Erreurs

Chaque erreur JavaScript est signalée à l'écran et gardée (20 dernières) ; on les lit dans
Séjour › Journal des erreurs (visible seulement s'il y en a), avec un bouton pour les copier.
Si un module ne se charge pas, aucun autre ne tourne : `js/secours.js`, chargé à part et sans import, affiche alors la
panne avec « Réessayer » et la note au journal.

## Tests

`npm test` lance toutes les séries de `tests/`. Les tests dans un navigateur tournent sous Chromium ;
`npm run test:safari` les relance sous **WebKit**, le moteur de Safari, donc de tous les iPhone (même sur un
iPhone, Chrome et Firefox utilisent WebKit). Sur GitHub, chaque pull request passe sous les deux, et le site n'est
publié que si les deux sont verts. Un test qui ne passe que sous Chromium signale un vrai problème pour les iPhone.

Séries :

- `code` : relecture par ESLint, module par module ; couches et absence de cycle ; taille des fichiers ;
  types (TypeScript) ; `js/main.js` importe tous les modules, sauf ceux de `js/carte/a-la-demande.js` ;
- `demarrage-panne` : fichier manquant ou abîmé au démarrage, message et journal ;
- `logique` : réseau et calcul d'itinéraire dans Node, sans navigateur ;
- `soleil` : position du soleil, calques d'ombre et ensoleillement des pistes refaits à l'identique (à 2 % près) ;
- `generateurs` : `tools/donnees/` refait le relief à l'identique et un réseau aux mêmes temps de trajet ;
- `donnees` : `data.json`, `graph.json`, réglages de saison, noms du plan officiel, heure de Paris
  (changements d'heure compris) ;
- `appli` et `appli-…` (carte, trajets, aujourdhui, gps, donnees-locales) : l'appli dans un vrai navigateur (Chromium) : démarrage sans erreur, retour possible depuis chaque
  remontée vers chaque village, niveaux, fermetures, heure limite, point le plus proche, dates du séjour,
  import de sauvegarde, vue 3D ;
- `apparence` : contrastes et accessibilité (axe-core), en clair et en sombre, rien qui déborde en largeur ;
- `parcours` : zones tactiles, chargements ratés, recherche vide, choix d'un lieu par son nom, clavier ;
- `hors-ligne` : `sw.js` à jour et complet ;
- `mise-a-jour` : la nouvelle version attend, puis s'installe au bon moment ; bouton « Version » ;
- `fonds` : fonds présents conformes à `tools/fonds.json`, archive sûre ;
- `vendor` : `vendor/three.js` est bien fabriqué à partir du paquet three.js déclaré ;
- `surveillance` : quand ouvrir, compléter ou fermer le ticket de panne du site ;
- `veille-osm` : comparaison et rapport de la veille OSM, sur des données inventées.
- `robot` : touche l'appli au hasard ; le hasard est rejouable. Un échec donne le numéro de la suite et les derniers
  gestes. Chercher plus loin : `ROBOT=12,13 GESTES=1000 npm run test:court -- tests/robot.test.mjs`.
- `marges-iphone` : aucun bouton sous l'encoche ni sous la barre du bas, téléphone droit ou couché.

Un seul fichier : `node --test tests/logique.test.mjs`.

Si Playwright ne trouve pas le navigateur de test (« Navigateur de test … absent »), lancer
`npx playwright install chromium`, ou indiquer un navigateur déjà installé :
`PW_NAVIGATEUR_CHEMIN=/chemin/vers/chrome-headless-shell npm run test:court`.

Sur GitHub, `tools/navigateur-ci.sh` installe le navigateur et garde ses paquets système d'une exécution à l'autre : le
serveur Ubuntu, parfois très lent, bloquait les publications. Si « Navigateur de test » échoue quand même, ce n'est pas le
code : relancer une fois avec « Re-run failed jobs ».

## Contrôle du site en ligne

`npm run controle-site` vérifie ce que les téléphones reçoivent vraiment de GitHub Pages : même version que le
dépôt, tous les fichiers de `sw.js` présents (ceux du démarrage identiques au dépôt), démarrage dans Chromium
sans erreur ni blocage de la CSP, puis redémarrage hors ligne une fois tout mis en cache. Météo et tuiles IGN en
direct ne sont pas vérifiées. Code de sortie : 0 tout va bien, 1 problème, 2 contrôle impossible.

Il tourne tout seul (`.github/workflows/surveillance.yml`) : après chaque publication et chaque mercredi matin. Après
trois contrôles ratés de suite, un ticket « Site en ligne : problème détecté » est ouvert (`tools/surveillance.mjs`) ; il
est complété si la panne dure et se ferme seul quand tout remarche. Contrôle impossible : pas de ticket, mais
l'automatisation échoue et GitHub prévient par courriel. Une tâche planifiée de Claude Code fait aussi le contrôle
chaque matin et ne prévient qu'en cas de problème.

### Types (TypeScript)

`npm run types` vérifie tout `js/` (`jsconfig.json`) : 0 erreur. Tous les fichiers commencent par `// @ts-check`, et le test `code` y refuse toute valeur de type inconnu (`noImplicitAny`) : position, étape de trajet, réseau et guidage ont un type nommé (`js/etat.js`, `js/trajet/etapes.js`, `js/trajet/trace.js`). `vendor/three.js` (fichier généré par `tools/vendor.mjs`) porte `// @ts-nocheck` : ses types ne sont pas vérifiés. Pour les éléments du DOM, un cast `/** @type {any} */` ne se met que sur l'expression, pas sur ce qui suit ; une liste de nœuds se type entière (`/** @type {NodeListOf<any>} */`).

## Dépendances

Dependabot propose chaque mois les nouvelles versions (actions GitHub, outils, three.js) par une pull request
(`.github/dependabot.yml`). Fusionner seulement si les tests sont verts ; pour three.js, refaire
`npm run vendor` et vérifier la vue 3D sur un téléphone.

Le paquet 'three' de `devDependencies` sert uniquement à fabriquer `vendor/three.js` : il n'est pas chargé par le site, qui n'utilise que ce fichier. Les deux versions doivent donc toujours rester identiques (`npm run vendor` après chaque mise à jour).
