# Données

D'où vient chaque fichier de données, comment le refaire, et ce qui ne peut pas l'être.

| Fichier      | Contenu                                                        | Source                            | Refaisable ?               |
| ------------ | -------------------------------------------------------------- | --------------------------------- | -------------------------- |
| `data.json`  | pistes, remontées, points d'intérêt et leurs valeurs calculées | OpenStreetMap, relief IGN         | non (sauf le champ `sun`)  |
| `graph.json` | réseau du calcul de trajet                                     | OpenStreetMap, liaisons à la main | non                        |
| `relief.png` | altitudes (grille 512 × 408)                                   | IGN                               | non                        |
| `fond/`      | fonds de carte IGN, plan et photo                              | IGN (data.geopf.fr)               | non                        |
| `sun/`       | calques d'ombre, 8 h à 18 h                                    | `relief.png` + position du soleil | **oui** : `npm run soleil` |

« Non » veut dire : fabriqué une fois, hors du dépôt, par des scripts qui n'ont pas été gardés. Ces fichiers
se corrigent à la main (ou par les corrections au démarrage décrites plus bas) ; les refaire entièrement
demanderait de réécrire leur fabrication. Pour `graph.json`, on sait déjà que ce n'est pas un simple calcul à
partir de `data.json` : il a 6 131 nœuds (deux fois plus que de points de pistes) et des passages à pied
ajoutés à la main, jusqu'à 1,6 km.

## Corrections sans toucher aux fichiers

Au démarrage, l'appli corrige les données d'OpenStreetMap d'après le plan officiel des pistes
(`js/base/plan-officiel.js`) : noms, couleurs, naturides, remontées fermées, services aux gares, et **jonctions
manquantes** (`PLAN_JONCTIONS`), ajoutées au réseau par `reparerReseau` (`js/logique/reseau.js`). Pour une
liaison qui manque dans le calcul de trajet, c'est là qu'il faut l'ajouter, pas dans `graph.json`.

## Horaires des remontées

`npm run horaires` lit le bulletin officiel d'ouverture de Tignes et de Val d'Isère (Lumiplan,
`bulletinv3.lumiplan.pro`, le même que les pages « ouvertures en temps réel » de tignes.net et valdisere.com) et
réécrit les heures d'ouverture et de fermeture de chaque remontée dans `SAISON.horaires` (`js/base/saison.js`,
entre les commentaires `horaires:debut` et `horaires:fin`). Le calcul de trajet attend l'ouverture de chaque
remontée et prend, pour la fermeture, la plus tôt des deux heures : celle du bulletin, ou celle des réglages du
téléphone (« liaisons » ou « fermeture »). Une remontée absente du bulletin suit « ouverture » et les réglages.
Les noms du bulletin que l'outil ne sait pas rapprocher de `data.json` sont listés : les ajouter à
`CORRESPONDANCES` (remontées) ou `NOMS_PISTES` (pistes) dans `tools/horaires.mjs`. `-- --verifier` compare
sans rien écrire.

Les horaires changent pendant l'hiver : relancer peu avant le séjour, puis `npm run format`, `npm run sw` et
`npm test`.

Les remontées ouvertes aux piétons (`SAISON.pietons`, `js/base/saison.js`) viennent des pages « forfait
piéton » de tignes.net et valdisere.com : heures de première montée, dernière montée et dernière descente par
période à Tignes, montée seulement pour certaines. La case « À pied » d'« Aller à… » calcule un trajet sans
piste, par ces remontées et les navettes ; les télésièges que les piétons redescendent reçoivent dans le réseau
une descente réservée aux piétons (arête de type 7, `reparerReseau`). À revoir chaque saison.

Des tronçons sans nom dans OSM sont nommés d'après le plan et le bulletin (`PLAN_NOMS_TRONCONS`, par
identifiant `u:…`) ; Les Chartreux n'a pas de tracé à part (il se confond avec le bas d'Henri). Le nombre de
places manquant dans OSM est dans `PLAN_PLACES`.

Les durées de trajet des remontées viennent des fiches de remontees-mecaniques.net (`DUREES_REMONTEES` dans
`js/base/plan-officiel.js`) ; une remontée absente garde la vitesse moyenne de son type.

## État en direct

Le jour même, l'appli sait quelles pistes et remontées sont ouvertes, fermées ou arrêtées, lesquelles sont
damées, et les heures du jour. Le bulletin ne se laisse pas lire depuis une page web (pas d'en-tête CORS) : la
tâche GitHub « État en direct » (`.github/workflows/etat-direct.yml`) lance `node tools/horaires.mjs --etat`
toutes les 15 minutes, de 6 h à 19 h environ, de décembre à avril, et publie `etat.json` seul sur la branche
`etat-direct` (une seule version, sans historique). L'appli le lit sur `raw.githubusercontent.com` dès qu'elle
a du réseau (`js/trajet/etat-direct.js`), le garde pour la journée, grise sur la carte ce qui est fermé et le
retire des trajets (`js/logique/etat-direct.js`). Sans réseau ou sans fichier du jour, elle fait comme avant.

Format : `{ v: 1, lu, maj: { station: 'AAAA-MM-JJ HH:MM' }, r: { clé de remontée: [état, ouverture, fermeture,
station] }, p: { id de piste: [état, damée 0/1, station] } }`, états `o` ouverte, `f` fermée, `p` prévue, `r`
retardée, `s` arrêtée, `h` hors période. Seules comptent les stations dont le bulletin date du jour ; les pistes
d'une station seulement une fois l'une d'elles ouverte (avant l'ouverture, le bulletin les dit toutes fermées).

GitHub met en pause les tâches planifiées d'un dépôt sans activité depuis 60 jours : avant le séjour, vérifier
dans l'onglet Actions que « État en direct » est active (sinon « Enable workflow »), et la lancer une fois à la
main (« Run workflow »). Les pistes du bulletin absentes de l'appli (sans nom dans OSM) sont listées dans le
journal de la tâche.

## Veille OpenStreetMap

`npm run veille-osm` compare les pistes et remontées d'OSM avec la photo prise à la veille précédente
(`tools/osm/reference.json`, créée au premier `--maj`) et liste ce qui a été ajouté, retiré ou modifié, en signalant ce qui touche une
piste ou une remontée de `data.json`. Il ne modifie jamais `data.json` : c'est à vous de décider, plan officiel
en main. Options : `--rapport fichier.md` pour garder le rapport, `--maj` pour mettre la référence à jour.
Une tâche planifiée de Claude Code la lance chaque lundi matin et ouvre une pull request s'il y a du nouveau.

## Relief

`relief.png` donne l'altitude de chaque case d'une grille de 512 × 408 sur le cadre `CADRE_GEO`
(`js/base/constantes.js`), en décimètres, codée dans les couleurs : rouge × 256 + vert. Une case fait environ
41 m. Lecture : `js/carte/relief.js` (appli) et `lireRelief` dans `tools/soleil.mjs` (Node).

## Fonds de carte

`fond/` contient, pour le plan IGN (`plan_…`) et la photo aérienne (`ortho_…`) :

- `_lo` : tout le domaine en une image basse définition (affichée d'abord) ;
- `_I_J` : 4 × 4 images du domaine ;
- `_hI_J` : 7 × 6 images détaillées (2,3 m par pixel) de la zone centrale ;
- `_3d` : la texture de la vue 3D.

Au-delà, l'appli charge les tuiles IGN en direct (avec du réseau), et peut les garder hors ligne (« Carte
détaillée hors ligne »).

## Calques de soleil

```sh
npm run soleil                 # refait sun/oHHMM.png et le champ « sun » des pistes de data.json
npm run soleil -- --verifier   # compare seulement avec les fichiers actuels
```

Calcul pour le jour `calquesSoleil` de `js/base/saison.js` (milieu du séjour) : voir
[comprendre-le-code.md](comprendre-le-code.md#soleil-jslogiquesoleiljs). Après les avoir refaits, publier une
nouvelle archive des fonds (ci-dessous), puis `npm run sw` et `npm test`.

## Où sont rangés fonds, calques et relief

Ces images (13 Mo) ne sont **pas dans Git** : chaque version alourdirait le dépôt pour toujours. Elles sont
dans une **Release GitHub** (onglet Releases du dépôt), une archive `.tar.gz` par version, décrite par
`tools/fonds.json` :

```json
{
  "version": "fonds-2026-27-10c2a0b6",
  "adresse": "https://github.com/…/fonds-2026-27-10c2a0b6.tar.gz",
  "sha256": "10c2a0b6…",
  "fichiers": 142
}
```

`npm run fonds` télécharge cette archive, vérifie son empreinte `sha256` (une archive abîmée ou remplacée est
refusée) et la déballe. Les tests et la publication du site font de même. Le test `fonds` vérifie que les
fichiers présents sont bien ceux de `tools/fonds.json`.

### Publier de nouveaux fonds (ou calques, ou relief)

1. Remplacer les fichiers dans `fond/`, `sun/` ou `relief.png`.
2. `npm run fonds -- --paquet` : fabrique `fonds-<saison>-<empreinte>.tar.gz` et met à jour
   `tools/fonds.json`. La même liste de fichiers donne toujours exactement la même archive.
3. Publier l'archive dans une Release dont l'étiquette est la version :
   - avec [GitHub CLI](https://cli.github.com) :
     ```sh
     V=$(node -p "require('./tools/fonds.json').version")
     gh release create "$V" "$V.tar.gz" --title "Fonds de carte $V" --latest=false
     ```
   - ou sur github.com : Releases › **Draft a new release**, étiquette = la version, joindre le fichier.
4. `npm run sw`, `npm test`, puis envoyer `tools/fonds.json` (et `data.json` si l'ensoleillement a changé)
   par une pull request.

Ne supprimez pas les anciennes Releases : un retour arrière (voir [sejour.md](sejour.md)) en a besoin.

L'automatisation `.github/workflows/fonds.yml` vérifie avant les tests que la Release existe. Si elle manque
mais que les fichiers sont encore dans l'historique Git (passage aux Releases), elle la crée elle-même.
