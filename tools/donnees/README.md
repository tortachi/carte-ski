# Génération des données

Scripts qui produisent les données servies par l'appli. Ils n'ont pas besoin d'être relancés pour
utiliser ou modifier l'appli : `data.json`, `graph.json`, `relief.png` et `sun/` sont versionnés tels quels.

Ces scripts ont été réécrits en décembre 2026 : ceux d'origine n'avaient jamais été versionnés. Leurs
règles ont été retrouvées en comparant avec les fichiers servis (voir l'en-tête de chaque script) :

| Script       | Produit                       | Fidélité aux fichiers servis                                                                                                                                             |
| ------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `reseau.mjs` | `graph.json`                  | identique (6 131 nœuds, 15 542 arêtes ; une altitude diffère d'1 m)                                                                                                      |
| `relief.mjs` | `relief.png`, `sun/oHHMM.png` | `relief.png` identique ; calques d'ombre identiques à 99 % des pixels                                                                                                    |
| `data.mjs`   | `data.json`                   | points d'intérêt identiques ; remontées et pistes proches (profils à 1 m près en moyenne), mais OpenStreetMap a changé depuis : quelques pistes renommées ou redécoupées |
| `osm.mjs`    | `osm.json`                    | télécharge un nouvel extrait OpenStreetMap (Overpass)                                                                                                                    |

Les fonds IGN (`fond/`) n'ont pas de script : ce sont des tuiles des services IGN (Plan IGN, photographies
aériennes) assemblées une fois pour toutes.

## Entrées

- `osm.json` : extrait OpenStreetMap figé (16 décembre 2026), un élément par ligne. © contributeurs
  OpenStreetMap, licence ODbL. À renouveler avec `npm run donnees:osm`.
- `mnt.bin.gz` : relief IGN (1024 × 816 points sur l'emprise de la carte, environ 20 m par point),
  flottants 32 bits. Repris de l'historique du dépôt (`dem.npy`, retiré au commit 9e95b26).
- `corrections.json` : réglages et corrections à la main : vitesse des remontées (télésièges à pince fixe),
  remontées où l'on peut redescendre en cabine, navettes (minutes) et train violet.
- `reparations.json` : les ~320 liaisons à pied qui raccordent les culs-de-sac dans le réseau d'origine
  (leur règle n'a pas été retrouvée), avec l'empreinte des pistes déjà vérifiées. Sur une piste nouvelle
  ou modifiée, une règle approchée prend le relais (relier au plus proche point d'où l'on peut repartir).
- l'ancien `data.json` (racine) : `data.mjs` en reprend les identifiants (favoris, journées et rendez-vous
  enregistrés sur les téléphones les utilisent) et la table `old`.

Les corrections du plan officiel (`js/03-plan-officiel.js`) et les restaurants ajoutés à la main (`EXTRA`
dans `js/02-constantes.js`) restent appliqués par l'appli au chargement : les scripts n'y touchent pas.

## Utilisation

Par défaut, tout s'écrit dans `tools/donnees/sortie/` (non versionné) ; rien n'est remplacé sans `--ecrire`.

```sh
npm run donnees:osm                                    # nouvel extrait OSM (serveurs souvent saturés : patience)
npm run donnees:data                                   # → sortie/data.json
npm run donnees:reseau -- --data tools/donnees/sortie/data.json   # → sortie/graph.json
npm run donnees:relief                                 # → sortie/relief.png et sortie/sun/
npm run donnees:comparer                               # écarts avec les fichiers servis, temps de trajet compris
```

Si la comparaison convient : relancer avec `--ecrire` (data, puis reseau sans `--data`, puis relief),
`npm run sw`, `npm test`, et vérifier l'appli (fiches, trajets, journée type) avant de publier.

Après une modification à la main de `data.json`, seul le réseau est à refaire :
`npm run donnees:reseau -- --ecrire`.

Le test `tests/generateurs.test.mjs` vérifie que `reseau.mjs` et `relief.mjs` reproduisent les fichiers
servis et que `data.mjs` garde les identifiants.
