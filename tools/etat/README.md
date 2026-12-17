# État du domaine (Lumiplan)

Les bulletins Lumiplan de [Val d'Isère](https://bulletinv3.lumiplan.pro/bulletin.php?station=val-d-isere&lang=fr&isSoir=false)
et de [Tignes](https://bulletinv3.lumiplan.pro/bulletin.php?station=tignes&lang=fr&isSoir=false) donnent, pour
chaque remontée et piste, son état d'ouverture, ses horaires et son damage, et l'enneigement. `lumiplan.mjs` les lit
et les rapproche des remontées et pistes de la carte (identifiants de `data.json`).

La tâche GitHub `.github/workflows/etat-pistes.yml` le lance toutes les 20 minutes pendant la journée en saison et
publie le résultat sur la branche `etat` :
`https://raw.githubusercontent.com/tortachi/carte-ski/etat/etat.json`. Le téléphone ne peut pas lire Lumiplan
lui-même : le site n'autorise pas les autres sites à lire ses pages.

L'appli le télécharge (`js/16-etat-pistes.js`) pour le calcul de trajet et les fiches : voir le README principal.

## Utilisation

```sh
npm run etat                       # télécharge les deux bulletins → tools/etat/sortie/etat.json
npm run etat -- --verifier         # échoue si une remontée ou une piste n'est pas rapprochée
```

## Format de `etat.json`

```js
{
  t: "2026-12-17T06:40:12.345Z",           // moment de la lecture
  src: "Lumiplan",
  st: { vdi: { maj: "2026-12-17T07:20",    // mise à jour du bulletin (heure de Paris)
               neige: [{ n: "Altitude", alt: 3000, cm: 111, q: "Neige damée", av: 2 }] }, tig: { … } },
  el: [ { s: "vdi", n: "FUNIVAL", k: "l", sect: "BELLEVARDE", st: "o", h: ["08:50", "16:30"], ids: ["l:funival"] },
        { s: "vdi", n: "OK bas", k: "p", c: "r", sect: "BELLEVARDE", st: "f", dam: 1, ids: ["p:ok"] }, … ],
  manque: []                               // éléments non rapprochés (normalement vide)
}
```

- `k` : `l` remontée, `p` piste de ski alpin (`c` couleur : v, b, r, n), `x` autre (fond, piétons, luge…).
- `st` : `o` ouverte, `f` fermée, `p` prévue (ouvrira dans la journée), `r` retardée, `a` en attente,
  `h` hors période.
- `dam` : 1 damée, 0 non damée (absent si le bulletin ne dit rien). `av` : risque d'avalanche sur 5.
- `ids` : remontées ou pistes de la carte concernées ; vide si elles n'y sont pas. Une piste découpée en « bas »
  et « haut » dans le bulletin peut correspondre à une seule piste de la carte : ses deux états sont alors donnés.

## Rapprochement des noms

Règle automatique : même nom une fois ôtés les préfixes (TSD, TS, TC, TK, TKD1…), les articles, les accents,
« Express », « bas / haut » et un « s » final ; pour une piste, même couleur (une noire du bulletin peut être une
naturide sur la carte). Un nom vide ne correspond jamais à rien.

Le reste est dans `correspondance.json` (nom du bulletin → identifiants). Une liste vide veut dire « sans
équivalent sur la carte » ou « trop incertain pour l'utiliser ». À vérifier sur place :

- Val d'Isère : TK Montets (la carte a un télésiège « Montet » au même endroit), pistes Stade Olympique, Lac
  Ouillette, Zone tranquille de Madeleine ;
- Tignes : tapis Balme 1 & 2, pistes Dépôt, Chartreux, Balmes, Buis, Myrtilles, Bergerie.

Quand Lumiplan ajoute ou renomme un élément, la tâche continue de publier, et l'élément apparaît dans `manque`.
Le test `tests/etat.test.mjs` vérifie le rapprochement sur les noms relevés le 17 décembre 2026
(`tests/donnees-test/lumiplan-noms.json`).

Données © Lumiplan et les stations, lues pour un usage personnel. La page peut changer de format sans prévenir :
le script échoue alors (aucune remontée lue) et la branche `etat` garde le dernier état, avec son heure.
