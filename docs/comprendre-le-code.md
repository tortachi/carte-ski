# Comprendre le code

Ce document explique les idées qui ne se voient pas en lisant un seul fichier. Pour le rôle de chaque
fichier, lire son commentaire d'en-tête : chacun en a un.

## Vue d'ensemble

L'appli est un site statique : pas de serveur à nous, pas de compilation. Le navigateur charge `index.html`,
qui charge `js/main.js`, qui importe les modules de `js/` dans l'ordre (la vue 3D, le plan schématique,
l'image du séjour et les nouveautés arrivent après le démarrage : `js/carte/a-la-demande.js`). `js/demarrage.js`, chargé en
dernier, lit `data.json` et le stockage du téléphone, remplit l'état (`js/etat.js`), puis dessine les écrans.

Les seuls échanges réseau sont : les fichiers du site (GitHub Pages), la météo (Open-Meteo), les tuiles IGN en
direct quand on zoome, et l'état des remontées (`remontees.json` de ce dépôt, sur raw.githubusercontent.com ; sa mise à jour est suspendue, voir
[sejour.md](sejour.md#état-des-remontées-en-direct)). Tout le reste (calcul de trajet, soleil, GPS) se fait sur le téléphone.

## Couches

Les dossiers de `js/` forment des couches. Une couche n'importe que les couches du dessous :

| Couche            | Contenu                                                                          |
| ----------------- | -------------------------------------------------------------------------------- |
| `base/`           | saison, outils, événements, stockage, heure de Paris, constantes, plan officiel  |
| `logique/`        | calculs « purs » : réseau, itinéraire (Dijkstra), soleil. Testés sans navigateur |
| `etat.js`         | état global : pistes, remontées, points, réglages, position GPS                  |
| `carte/`          | carte 2D : dessin, déplacement, fonds, fiche                                     |
| `trajet/`, `gps/` | calcul de trajet côté appli, suivi et guidage GPS                                |
| `meteo/`, `ski/`  | météo, soleil et neige, planning, « le plus proche »                             |
| `vue3d/`          | vue 3D (three.js)                                                                |
| `schema/`         | plan schématique, façon plan de la station (bouton « Schéma » de la carte)       |
| `ecrans/`, …      | écrans (Aujourd'hui, Chercher, Séjour, SOS…), résumé, sauvegarde                 |
| `demarrage.js`    | démarrage                                                                        |

Deux règles, vérifiées par `tests/code.test.mjs` :

- `base/` n'importe que `base/`, et `logique/` que `base/` et `logique/` : ces couches ne touchent ni à la
  page ni à l'état global, on peut donc les tester dans Node (`tests/logique.test.mjs`).
- **Aucun cycle** : si A importe B, B n'importe pas A (même par un détour). Un cycle rend l'ordre de chargement
  fragile (une variable lue avant d'exister) et le code difficile à suivre.

### Comment une couche du bas prévient une couche du haut : les événements

Le GPS doit faire redessiner l'écran « Aujourd'hui », mais il est en dessous et ne peut pas l'importer. Il
**signale** un événement, l'écran s'y est **abonné** au chargement (`js/base/evenements.js`) :

```js
// js/aujourdhui/ecran.js (en haut)            // js/gps/suivi.js (en bas)
ecouter('aujourdhui', afficherAujourdhui);
signaler('aujourdhui');
```

La liste des événements et de leurs abonnés est en tête de `js/base/evenements.js`. Les écrans utilisent
`quandEcran(id, f)` (`js/ecrans/navigation.js`) pour être redessinés quand ils apparaissent.

### Variables partagées

Un module ES ne peut pas réaffecter une variable importée (`import { REGLAGES } …; REGLAGES = …` est refusé).
Chaque variable partagée qui change a donc une fonction `changerX` à côté de sa déclaration
(`changerMA_POSITION`, `changerGUIDAGE`…, dans `js/etat.js`). Les objets et tableaux, eux, se modifient sur place.

## Unités

- Coordonnées de carte : 1 unité = 10 m, obtenues de lon/lat par `projeter` (`js/base/constantes.js`).
- Heures : en minutes depuis minuit (540 = 9 h), **toujours à l'heure de Paris**, même si le téléphone est
  réglé sur un autre fuseau (`minutesMaintenant`, `aujourdhui`, `heureParis` dans `js/base/temps.js`).
- Jours : texte `AAAA-MM-JJ`.

## Calcul de trajet

### Le réseau (`js/logique/reseau.js`)

`graph.json` décrit un **graphe** : des nœuds (points sur le domaine, avec leur altitude) reliés par des
arêtes orientées (on descend une piste dans un seul sens). Chaque arête a un type : piste, montée en remontée,
passage à pied, descente en remontée, navette, piste à pied, train violet.

Au démarrage :

1. `reparerReseau` (« stitch », couture) : dans les tracés OpenStreetMap, deux bouts de piste se touchent
   parfois sans être reliés. Quand deux nœuds sont à moins de 8 m l'un de l'autre et à la même altitude
   (8 m près), on ajoute un court passage à pied dans les deux sens, sinon des secteurs entiers seraient
   coupés. Les jonctions du plan officiel (`PLAN_JONCTIONS`) sont ajoutées aussi.
2. `compacterReseau` range les arêtes par nœud de départ dans des tableaux typés (`Int32Array`…) : les
   arêtes du nœud `u` sont les indices `off[u]` à `off[u+1] - 1`. C'est plus rapide et plus léger que des
   objets.

### Dijkstra (`js/logique/itineraire.js`)

`plusCourtChemin` cherche le trajet le plus **rapide** (pas le plus court). Principe de l'algorithme de
Dijkstra : on part du nœud de départ ; à chaque étape on prend, parmi les nœuds atteints, celui qu'on atteint
le plus tôt (une « file de priorité », ici un tas binaire `push`/`pop`), et on regarde ses arêtes. Le premier
nœud d'arrivée sorti de la file est atteint par le trajet le plus rapide.

Particularité : le coût d'une arête dépend de **l'heure** à laquelle on y arrive. Une remontée fermée est
impossible, une navette fait attendre son prochain passage, le train violet a des horaires fixes. La vitesse
dépend du niveau de la piste et du rythme choisi (`REGLAGES.pace`), les pistes trop difficiles sont ignorées.

`retourPossible` répond à « depuis quels nœuds peut-on encore rentrer au village ? » : un parcours du
graphe à l'envers, en remontant les arêtes depuis la maison (sans tenir compte des horaires). Il donne le niveau minimal pour
rentrer depuis un point (`niveauRetour`, `js/trajet/calcul.js`) ; l'heure limite pour rentrer, elle, refait des Dijkstra
(`dernierDepart` dans `js/trajet/calcul.js`).

### Préférences et journée (`gouts.js`, `detour.js`, `journee.js`, `rythme.js` dans `js/logique/`)

- **Préférence** (`REGLAGES.gout`) : Dijkstra réduit alors un _poids_ au lieu de la durée ; l'heure réelle est suivie à
  part (`temps`), pour les fermetures et l'heure d'arrivée. Un plus court chemin n'ajoute jamais de boucle : « plus de
  descente » essaie donc de passer par le haut de chaque remontée, dans la limite de 30 minutes.
- **Évitées** (`tvi3.evite`) : jamais prises, sauf s'il n'y a pas d'autre chemin (l'appli le dit). L'heure limite de
  retour les ignore, ainsi que la préférence : elle doit rester la vraie.
- **Ma journée** (`tvi3.journee`, `js/trajet/journee.js`) : les trajets s'enchaînent d'une étape à l'autre. Une piste
  choisie se rejoint en haut et se quitte en bas. Quand le guidage
  atteint une étape (`guidage-arrive`), elle devient le départ de la suite. Le lien d'envoi garde la journée après le `#` :
  le navigateur ne l'envoie pas au serveur (`journee-donnees.js`).
  « Meilleur ordre » (`journee-calcul.js`) estime la durée entre chaque paire de lieux, garde les ordres prometteurs, puis
  les recalcule avec les vraies heures ; c'est exact au plus rapide, approché avec une autre préférence.
- **Voix** (`js/gps/voix.js`) : le guidage appelle `annoncer(clé, phrase)` à chaque position ; une clé n'est dite qu'une fois
  par trajet, et la phrase du moment coupe la précédente. Une étape de moins de 300 m est dite avec la suivante.
- **Revoir la journée** : `filmer` resserre les arrêts à 20 s et les trous du GPS, puis `imageDuFilm` donne la position, l'heure
  et la vitesse à chaque instant ; `js/gps/revoir.js` dessine.
- **Rythme mesuré** : temps passé à descendre sur les pistes d'après les traces, comparé à `VITESSES`, borné à 1,4 pour ne
  pas faire partir trop tard.

### La marche (`js/logique/marche.js`)

Une position, une pharmacie ou un restaurant n'est presque jamais posé sur un nœud du réseau. `noeudsAPied` donne les
nœuds qu'on peut rejoindre à pied, chacun avec son **temps de marche** (`marche`), et Dijkstra l'ajoute au départ comme
à l'arrivée. Si aucun nœud n'est assez près, la liste est vide : l'appli dit qu'elle ne connaît pas de chemin, elle
n'annonce pas une arrivée au point le plus proche. Dans un même village, `marcheVillage` estime la marche directe.

Un village est repéré par ses gares principales. `noeudsAutourDuVillage` ajoute les bas de piste d'où l'on y va à pied
(1 km au plus) : sans cela, le glacier de la Grande Motte, qui finit aux Lanches, n'avait « aucune descente » vers Val
Claret. Remontées fermées et skieur encore en haut : `js/trajet/encore-en-haut.js` dit où descendre, ou d'ouvrir SOS.

`tests/audit-trajets.test.mjs` calcule des centaines de trajets et vérifie ce qui doit toujours être vrai : le total des
étapes égale la durée, partir plus tard ne fait pas arriver plus tôt, l'heure limite de retour est exacte.

## Soleil (`js/logique/soleil.js`)

- `positionSoleil(jour, minutes)` : azimut et hauteur du soleil à Val d'Isère (formules courtes, ±1°).
- `ombres(relief, azimut, hauteur)` : pour chaque case du relief, la pente tourne-t-elle le dos au soleil, et
  sinon, un rayon lancé vers le soleil (pas de 15 m) rencontre-t-il une montagne plus haute ?

Les 21 calques `sun/oHHMM.png` (8 h à 18 h, toutes les 30 min) et le champ `sun` de chaque piste de
`data.json` (21 chiffres, 0 = à l'ombre, 9 = au soleil) en sont tirés par `npm run soleil`
(`tools/soleil.mjs`), pour le jour `SAISON.calquesSoleil`. L'appli ne fait que les lire.

## Stockage sur le téléphone (`js/base/stockage.js`)

- Petites données (réglages, pistes faites, favoris, points) : `localStorage` (environ 5 Mo sur Safari).
- Grosses données (traces GPS jour par jour, météo) : IndexedDB, sans cette limite. IndexedDB ne répond qu'en
  différé : tout est lu une fois au démarrage et gardé en mémoire, chaque écriture part aussitôt.

Le reste de l'appli ne voit que `lire` / `ecrire`. Les clés commencent par `tvi3.` (`tvi3.done` pistes
faites, `tvi3.fav` favoris…).

## Hors ligne : le service worker

Un service worker est un script que le navigateur garde installé et qui intercepte les requêtes de la page.

1. **Installation** : `sw.js` télécharge tous les fichiers du site dans un cache nommé d'après la version
   (`CORE` indispensables, puis `REST` : fonds et calques). La page affiche la progression.
2. **Ensuite** : chaque fichier demandé est servi depuis ce cache, avec ou sans réseau.
3. **Mise à jour** : `npm run sw` met dans `sw.js` une empreinte de tous les fichiers ; dès qu'un fichier
   change, `sw.js` change et le navigateur installe la nouvelle version **à côté** de l'ancienne. Elle attend
   (« waiting ») que la page lui dise de prendre la main à un moment sûr (`js/appli/mise-a-jour.js`), puis la
   page se recharge : l'ancien code ne reçoit jamais les fichiers de la nouvelle version.
   Jamais pendant un guidage ni sur l'écran SOS. Les fichiers inchangés (`EMPREINTES`) sont recopiés de l'ancien
   cache ; un fond qui n'arrive pas garde son ancienne image et est repris au lancement suivant. Un fichier
   indispensable dont le contenu ne correspond pas à son empreinte (serveur encore à l'ancienne version) fait échouer
   l'installation : l'ancienne version reste, et le navigateur réessaie plus tard.

Le détail est en tête de `tools/sw-body.js`.

## Plan schématique (`js/schema/`)

Le bouton « Schéma » de la carte ouvre un plan dessiné par l'appli, dans l'esprit du plan des pistes de la
station : vue « cavalière » depuis le nord, l'ouest à gauche comme sur la carte, et plus un point est haut ou
au sud, plus il monte à l'écran (`projeterSchema`, `js/logique/schema.js`). Les villages sont donc en bas, les
glaciers en haut. Le relief est une suite de lignes de crête tirées de `relief.png`, de la plus lointaine à la
plus proche, chacune cachant celles de derrière. Les tracés sont simplifiés (`simplifier`) puis lissés
(`cheminLisse`) ; les remontées sont des traits droits entre leurs gares.

Le dessin (SVG) est fait une fois, à la première ouverture (`dessin-schema.js`). Le zoom change la taille du
SVG, et le défilement natif sert au déplacement (`vue-schema.js`). Les étiquettes gardent la même taille à
l'écran ; à chaque zoom, `etiquettesVisibles` garde, par priorité (villages, longues pistes, remontées),
celles qui ne se chevauchent pas. Les calques masqués sur la carte le sont aussi sur le plan.

## Vue 3D (`js/vue3d/`)

three.js est figé dans `vendor/three.js` (`npm run vendor`, voir `tools/vendor.mjs`) et chargé seulement à
l'ouverture de la 3D. `monter3d` (`vue-3d.js`) monte la scène morceau par morceau :

```js
const V = { T, H, img }; // three.js, altitudes, fond
installerScene(V); // ajoute V.cam, V.R (moteur de rendu), V.hAt (altitude)…
installerCalques(V); // s'en sert, ajoute V.layers (pistes…), V.LB (étiquettes)
// … rendu, panorama, toucher, survol, détails
```

Chaque morceau lit dans l'objet `V` ce qu'ont créé les précédents et y ajoute ce qu'il partage. À la
fermeture (`fermer3d`), tout est libéré : la 3D occupe plus de 100 Mo, et Safari recharge une appli trop
gourmande, ce qui couperait le suivi GPS.

## HTML sûr

Le HTML s'écrit avec le gabarit `` html`…` `` (`js/base/outils.js`) : tout ce qui est inséré par `${…}` est
échappé (un nom de point perso contenant `<script>` s'affiche tel quel au lieu de s'exécuter), sauf un autre
gabarit `html` ou un `brut('…')` (texte fixe écrit dans le code). Voir aussi « Sécurité » dans
[developpement.md](developpement.md).

## Types

`js/base/`, `js/logique/`, `js/donnees/`, `js/gps/`, `js/trajet/`, `js/ouvertures/` et `js/ski/` commencent par `// @ts-check` et décrivent leurs données en commentaires JSDoc
(`@typedef Piste`, `@param {Reseau} G`…). `npm run types` les fait vérifier par TypeScript : un champ mal
nommé ou un paramètre oublié est signalé, sans changer le code ni ajouter de compilation.
