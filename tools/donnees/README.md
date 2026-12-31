# Fabrication des données

Programmes qui savent refaire `data.json`, `graph.json` et `relief.png`. **L'appli n'en a pas besoin** : ils servent si
OpenStreetMap change beaucoup, ou si un de ces fichiers est perdu. Tout s'écrit dans `tools/donnees/sortie/` (hors de
Git) ; aucun ne remplace un fichier de l'appli.

Les programmes d'origine n'avaient pas été gardés. Ceux-ci ont été réécrits en décembre 2026 : leurs règles ont été
retrouvées en comparant avec les fichiers de l'appli (voir le début de chaque fichier).

| Programme    | Produit      | Résultat, vérifié le 31 décembre 2026                                                                   |
| ------------ | ------------ | ------------------------------------------------------------------------------------------------------- |
| `reseau.mjs` | `graph.json` | mêmes temps entre toutes les gares que l'appli ; identique au fichier d'origine, à une altitude près     |
| `relief.mjs` | `relief.png` | mêmes altitudes, point par point ; ses calques d'ombre sont un essai, ceux de l'appli : `npm run soleil` |
| `data.mjs`   | `data.json`  | **base de départ seulement** : 273 pistes reprises sur 297, 82 remontées sur 84, 265 points sur 353     |
| `osm.mjs`    | `osm.json`   | nouvel extrait OpenStreetMap ; pas relancé depuis                                                       |

`data.json` a été corrigé et complété à la main (santé, locations de skis, commerces, noms du plan officiel…) :
`data.mjs` ne sait pas refaire cette partie. Ne pas copier sa sortie telle quelle dans l'appli.

## Fichiers lus

- `osm.json` : extrait OpenStreetMap du 16 décembre 2026, © contributeurs OpenStreetMap (ODbL).
- `mnt.bin.gz` : relief IGN, 1024 × 816 points, environ 20 m par point (Licence Ouverte).
- `corrections.json` : vitesse des remontées, navettes, train violet.
- `reparations.json` : liaisons à pied des culs-de-sac du réseau d'origine, dont la règle n'a pas été retrouvée. Sur une
  piste modifiée depuis, une règle approchée prend le relais.

## Utilisation

```sh
node tools/donnees/reseau.mjs      # réseau, d'après le data.json de l'appli
node tools/donnees/relief.mjs      # relief
node tools/donnees/comparer.mjs    # écarts avec les fichiers de l'appli, temps de trajet compris
```

Pour repartir d'OpenStreetMap :

```sh
node tools/donnees/osm.mjs         # serveurs souvent saturés : patience
node tools/donnees/data.mjs
node tools/donnees/reseau.mjs --data tools/donnees/sortie/data.json
node tools/donnees/comparer.mjs
```

`comparer.mjs` lit ensemble les deux fichiers de `sortie/` : ils doivent venir l'un de l'autre. Pour ne comparer que le
réseau, supprimer d'abord `sortie/data.json`.
