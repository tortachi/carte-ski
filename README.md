# Carte Tignes – Val d'Isère

[![Tests et publication](https://github.com/tortachi/carte-ski/actions/workflows/tests.yml/badge.svg)](https://github.com/tortachi/carte-ski/actions/workflows/tests.yml)

Carte des pistes pour le téléphone, utilisable sans réseau : fonds IGN et vue 3D, calcul de trajet avec
heure d'arrivée, journée construite étape par étape, guidage à la voix, heure limite pour rentrer,
remontées fermées, pistes au soleil, météo par altitude, risque d'avalanche du jour, suivi GPS et carnet des
journées, rendez-vous à deux, résumé du séjour. C'est un site statique (HTML, CSS et JavaScript, sans compilation) publié avec
GitHub Pages.

Le risque d'avalanche vient du fichier `bulletins.json` que le dépôt
[carte-rando](https://github.com/tortachi/carte-rando) publie d'après Météo-France : si ce dépôt s'arrête,
il n'est plus mis à jour ici.

## Démarrer

```sh
npm install          # outils de test et de mise en forme (Node.js 22 ou plus)
npm run fonds        # fonds de carte, calques de soleil et relief (ils ne sont pas dans Git)
npx serve .          # puis ouvrir l'adresse affichée
npm test             # avant chaque envoi
```

## Documentation

| Document                                                 | Pour…                                                                      |
| -------------------------------------------------------- | -------------------------------------------------------------------------- |
| [docs/developpement.md](docs/developpement.md)           | modifier l'appli, la publier, les tests, les règles du code                |
| [docs/comprendre-le-code.md](docs/comprendre-le-code.md) | les idées du code : couches, événements, calcul de trajet, hors ligne, 3D  |
| [docs/donnees.md](docs/donnees.md)                       | d'où viennent les données, comment les refaire, publier de nouveaux fonds  |
| [docs/sejour.md](docs/sejour.md)                         | nouvelle saison, gel avant le séjour, retour arrière, installer sur iPhone |

## Contenu du dépôt

| Chemin                        | Rôle                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `index.html`                  | Interface (structure des écrans)                                                                           |
| `css/`                        | Styles, un fichier par partie, chargés dans l'ordre de `index.html`. Pas de `style="…"` (CSP)              |
| `js/base/saison.js`           | **Réglages de la saison** : dates du séjour, ouverture, fermetures, navettes, train violet                 |
| `js/…/`                       | Le code de l'appli, un dossier par thème (voir [comprendre-le-code.md](docs/comprendre-le-code.md))        |
| `js/main.js`                  | Point d'entrée : importe les modules dans l'ordre                                                          |
| `data.json`                   | Pistes, remontées et points d'intérêt (OpenStreetMap, corrigés d'après le plan officiel)                   |
| `graph.json`                  | Réseau utilisé pour le calcul de trajet                                                                    |
| `fond/`, `sun/`, `relief.png` | Fonds IGN, calques de soleil, relief : **hors de Git**, installés par `npm run fonds` (`tools/fonds.json`) |
| `sw.js`                       | Service worker (hors ligne). **Généré** par `npm run sw`, ne pas modifier à la main                        |
| `vendor/three.js`             | three.js (vue 3D), fabriqué par `npm run vendor` à partir du paquet npm figé dans `package.json`           |
| `tools/`                      | Outils : `sw.js`, fonds, calques de soleil, three.js, veille OSM, contrôle du site                         |
| `tests/`                      | Tests automatiques (`npm test`)                                                                            |
| `docs/`                       | Documentation                                                                                              |

## Licences

Détail dans `LICENSE` : code de l'appli MIT ; pistes © contributeurs OpenStreetMap (ODbL) ; fonds et relief ©
IGN (Licence Ouverte) ; météo Open-Meteo (CC BY 4.0, gratuit en usage non commercial) ; risque d'avalanche
Météo-France (Licence Ouverte 2.0) ; horaires des navettes de Tignes et de Val d'Isère, transport.data.gouv.fr
(Licence Ouverte 2.0) ; polices Barlow (OFL,
texte dans `css/fonts/OFL.txt`) ; three.js (MIT). Appli personnelle et non officielle.
