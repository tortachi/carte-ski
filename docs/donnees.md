# Données

D'où vient chaque fichier de données, comment le refaire, et ce qui ne peut pas l'être.

| Fichier      | Contenu                                                        | Source                            | Refaisable ?               |
| ------------ | -------------------------------------------------------------- | --------------------------------- | -------------------------- |
| `data.json`  | pistes, remontées, points d'intérêt et leurs valeurs calculées | OpenStreetMap, relief IGN         | en partie (voir plus bas)  |
| `graph.json` | réseau du calcul de trajet                                     | OpenStreetMap, liaisons à la main | **oui** : `tools/donnees/` |
| `relief.png` | altitudes (grille 512 × 408)                                   | IGN                               | **oui** : `tools/donnees/` |
| `fond/`      | fonds de carte IGN, plan et photo                              | IGN (data.geopf.fr)               | non                        |
| `sun/`       | calques d'ombre, 8 h à 18 h                                    | `relief.png` + position du soleil | **oui** : `npm run soleil` |

Les programmes d'origine n'ont pas été gardés ; `tools/donnees/` contient ceux qui ont été réécrits d'après les
fichiers (voir [son mode d'emploi](../tools/donnees/README.md)). Le réseau et le relief se refont. `data.json`, corrigé et
complété à la main, ne se refait qu'en partie : le champ `sun` par `npm run soleil`, le reste comme base de départ.
Au quotidien, ces fichiers se corrigent toujours à la main (ou par les corrections au démarrage décrites plus bas).

## Chaque hiver (ou pour un nouveau séjour)

À faire une fois par saison, dans cet ordre :

1. **`js/base/saison.js`** : changer `nom` (ex. « 2027-28 »). `sejour` reste à `null` : le dépôt est public, chacun
   saisit ses dates dans l'appli. Pour skier à une autre période que mars, changer `calquesSoleil`, puis lancer
   `npm run soleil` pour refaire les calques d'ombre.
2. **Horaires** : `ouverture`, `departMax`, `liaisons`, `fermeture` et `fermetures` (heure de fermeture par
   remontée) et `fermeturesPietons` (dernier accès des piétons, s'il est plus tôt), d'après le bulletin officiel. Noter la date du bulletin dans le commentaire, comme
   aujourd'hui (« page officielle du 23 décembre 2026 »).
3. **`data.json`** : vérifier que les pistes et remontées fermées ou réservées (champ `hide`) correspondent au
   plan officiel. `npm run veille-osm` compare OpenStreetMap à `data.json` et écrit un rapport.
4. **Tests** : `npm run test:court -- tests/donnees.test.mjs tests/soleil.test.mjs`, puis une fois tout
   (`npm run test:court`) avant de pousser.

L'état des remontées ne se met plus à jour tout seul : l'automatisation est suspendue tant que les droits sur le
bulletin de Tignes ne sont pas établis (ticket #76, voir [sejour.md](sejour.md#état-des-remontées-en-direct)). Sans
elle, l'appli utilise les heures habituelles de `js/base/saison.js` : les vérifier avec d'autant plus de soin.
Après une publication, `npm run controle-site` vérifie le site en ligne.

## Corrections sans toucher aux fichiers

Au démarrage, l'appli corrige les données d'OpenStreetMap d'après le plan officiel des pistes
(`js/base/plan-officiel.js`) : noms (`PLAN_NOMS`, par identifiant), couleurs, naturides, remontées fermées, vitesse des télésièges à pinces fixes, services aux gares, et **jonctions
manquantes** (`PLAN_JONCTIONS`), ajoutées au réseau par `reparerReseau` (`js/logique/reseau.js`). Pour une
liaison qui manque dans le calcul de trajet, c'est là qu'il faut l'ajouter, pas dans `graph.json`.

Une exception, faite dans `data.json` et `graph.json` : **Stade Olympique**, qu'OpenStreetMap confond avec la Face de
Bellevarde, en est séparée à la jonction avec Joseray (limite lue sur le plan, à une centaine de mètres près).

Pistes de la page officielle des ouvertures (23 décembre 2026) sans tracé connu : Chartreux (dessinée sur le plan
des pistes, mais absente d'OpenStreetMap), Dépôt, Balmes, Lac Ouillette et Zone tranquille de Madeleine (sans nom
sur le plan). Ne pas les dessiner au jugé.

### Accès des piétons et du ski de fond

`ACCES_REMONTEES` (`js/base/plan-officiel.js`) dit, pour chaque remontée : ski de fond permis, piéton permis,
précision (« accès libre » = sans forfait, « forfait piéton »), piétons en montée seulement. Sources, hiver
2026-27 :

- Tignes : tableau « Conditions d'accès aux appareils »
  ([PDF](https://public.tignes.net/TIGNES.NET/RM/ACCES_RM_TIGNES_HIVER.pdf)) ;
- Val d'Isère : page [Balades à pied](https://www.valdisere.com/val-disere-en-hiver/balades-a-pied-balades-en-raquettes/)
  (pas de tableau : les remontées citées pour les piétons ; pour le ski de fond, seulement Solaise).

Une remontée absente de la liste est tenue pour interdite aux piétons et au ski de fond. Le réglage « Mode »
d'« Aller à… » s'en sert : à pied ou en ski de fond, le calcul de trajet laisse de côté toutes les pistes et
n'emprunte que ces remontées, les passages à pied, les navettes et les `SENTIERS_PIETONS` (sentiers d'hiver
entre deux gares, arêtes de type 7, jamais à skis). Les télésièges ouverts aux piétons reçoivent une
redescente (`descP`, ajoutée par `reparerReseau`), sauf ceux « en montée seulement » ; le mode ski ne
l'utilise pas.

À refaire chaque saison, les listes changent.

Itinéraires piétons et pistes de fond dessinés : `js/base/chemins.js`, à part des pistes de ski et sans effet sur le
calcul de trajet. Tracés OpenStreetMap (licence ODbL), lus dans la copie qu'en publie Overture Maps (version
2026-12-16, thème « transportation »), sauf le lac de Tignes et le fond du Manchet (Overpass : ways 1502560842,
1502560843, 1503410003 en `piste:type=hike` ; 209584250, 209584247, 185278356, 185278352, 209584248 en
`piste:type=nordic`). Les plans de secteur de Val d'Isère ont servi à choisir les bons chemins (S1, S4, S5, S6, S8,
petite boucle de l'Ouillette), pas à les dessiner. Au Manchet, OSM marque aussi la route au sud du pont en ski de
fond (way 209584245) : le plan officiel la donne aux piétons, elle n'est donc que dans S4.

Restent sans tracé fiable : boucle de La Daille (S2), Laisinant et Fornet (S7), col de l'Iseran, Joseray, La Ferme,
Les Branges, Les Marmottes, du Manchet à Solaise ; en fond, boucles du Manchet, grande boucle de l'Ouillette ; à
Tignes, Les Brévières, Chartreux, le Marais et la piste de fond du lac. Ne pas recopier le dessin des plans.

Au-delà de la rouge, trois niveaux (`SECURITE`, `js/base/constantes.js`) : **noire** (`n`, balisée, sécurisée,
surveillée), **naturide** (`f`, itinéraire du plan officiel listé dans `PLAN_NATURIDE`, balisé et en partie
sécurisé, jamais damé) et **hors-piste** (`h`, tracé OSM « freeride » seulement, rien de sécurisé). Dans
`data.json`, les tracés freeride d'OSM sont notés `h` ; ils deviennent `f` au démarrage s'ils sont dans
`PLAN_NATURIDE`. Le calcul de trajet ne passe jamais par le hors-piste.

## Horaires des navettes

`js/base/horaires-navettes.js` (écrit par `tools/navettes.py`) : départs du matin à la nuit, d'après les horaires GTFS
publiés par les stations sur [transport.data.gouv.fr](https://transport.data.gouv.fr/) (« Navettes saisonnières Tignes » et
« Navettes saisonnières Val d'Isère »), sous **Licence Ouverte 2.0** : réutilisation permise en citant la source (Séjour ›
À propos). Fichiers lus le 29 décembre 2026. Pendant un service continu, une liaison sans horaire ou hors des dates du
fichier, l'appli garde une durée moyenne avec 5 min d'attente, jusqu'à 19 h.

Contrôle avec les affiches de Tignes (hiver 2026-2027), sans les recopier :

- sept départs du fichier absents des affiches ne sont pas annoncés (`ECARTES`) ;
- services continus (`CONTINU`), où le fichier ne donne aucun horaire : ligne Tignes 2100 de 8 h 30 à 20 h 30, ligne
  Tignes 1800 de 15 h à 18 h (14 h 45 à 17 h 45 dans l'autre sens) ;
- de Tignes 1800 vers Le Lac, l'affiche montre des départs après 21 h, absents du fichier (`INCOMPLETES`) : l'appli
  n'appelle donc jamais « dernier » celui de 21 h, et renvoie aux horaires des stations ;
- Tignes 1800 → Les Brévières : pas de navette de 8 h 45 à 16 h 30, la télécabine est gratuite pour les piétons.

À refaire chaque saison : télécharger les deux fichiers, puis `python3 -I tools/navettes.py tignes.zip valdisere.zip`.

## Santé, commerces, location de skis et snowparks

Points de `data.json` de type `sante`, `com`, `dab`, `dae`, `stat`, `util`, `loc` et `park` (`sb` = genre affiché), relevés dans OpenStreetMap le
28 décembre 2026 et choisis un par un :

- **santé** : les six lieux et leur position sont confirmés par les sites des offices de tourisme. L'horaire OSM de la
  Pharmacie du Lac, différent de celui de l'office, n'est pas repris ;
- **location** : seulement des magasins nommés, dans les villages (« Precision Ski Palafour », placé en pleine
  montagne dans OSM, est écarté) ;
- **alimentation** (`com`), **distributeurs** (`dab`) : seulement ceux qui ont une enseigne et ont été vérifiés dans OSM
  depuis 2023. Leurs horaires, qui changent avec la saison, ne sont pas repris ;
- **boulangeries** (`com`), **parkings** (`stat`) et **services** (`util` : offices de tourisme, piscines, patinoire, cinémas,
  laveries, gares routières, taxis, postes) : noms et positions seulement, ni tarif ni horaire. Écartés : les parkings
  loin des villages ou fermés l'hiver (Iseran), et ceux qui sont réservés aux cars ;
- **défibrillateurs** (`dae`) : quatre, dont la position correspond au lieu décrit. Écarté : celui du funiculaire de la
  Grande Motte (n13758950065), décrit « gare départ » mais placé à la gare d'arrivée. La liste est incomplète et l'appli
  le dit ; SOS n'en indique un qu'à moins de 500 m ;
- **snowparks** : seulement ceux que les stations annoncent. Sont écartés le half-pipe de Val Claret, les « P'tit
  Cross », et « Pitots » et « Pavot », qui sont des pistes.

Dans les calques, santé, commerces, services, parkings et location vont ensemble (`vil`) et n'apparaissent qu'en zoomant ; les snowparks ont le leur
(`park`).

## Prix des restaurants d'altitude

Niveaux de `PRIX_RESTOS`, d'après les plats des cartes publiées par les restaurants, lues le 28 décembre 2026. Ni Google, ni
TripAdvisor : leurs conditions limitent la réutilisation.

| Restaurant           | Plats       | Carte                                                                    |
| -------------------- | ----------- | ------------------------------------------------------------------------ |
| Le Signal            | 24 à 32 €   | brasserie, fichier de janvier 2025 (étage : 36 à 48 €)                    |
| Edelweiss            | 28 à 46 €   | edelweissgroupvaldisere.com, sans date                                   |
| La Fruitière         | 35 à 48 €   | lafoliedouce.com, novembre 2026 (La Petite Cuisine, self : 27 à 29 €)     |
| Le Refuge de Solaise | 29 à 53 €   | lerefuge-valdisere.com, novembre 2026                                    |
| Le Panoramic         | 48 à 88 €   | maison-bouvier.com, hiver 2026-27                                        |

Sans carte publiée : L'Alpage, Les Marmottes, Le Palet. « Gigi » (OSM, à 40 m du Refuge de Solaise) est
retiré : le Refuge ne le cite plus et tient ses restaurants à cet endroit. `old` renvoie ses favoris et ses notes vers le Refuge.

Le bouton « Menu et prix » (`CARTES_RESTOS`) ouvre la carte publiée par le restaurant. Pas de photo ni de copie des menus :
ce sont des documents protégés, et le dépôt est public.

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

Calcul pour le jour `calquesSoleil` de `js/base/saison.js` (fin mars) : voir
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
