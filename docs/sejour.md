# Saison et séjour

## Chaque nouvelle saison

1. Revoir `js/base/saison.js` : dates du séjour, ouverture, fermetures, navettes, horaires du train violet,
   remontées ouvertes aux piétons et leurs heures (pages « forfait piéton » de tignes.net et valdisere.com).
   Les heures d'ouverture et de fermeture de chaque remontée se refont avec `npm run horaires` (voir
   [donnees.md](donnees.md#horaires-des-remontées)) : à relancer aussi peu avant le séjour, les horaires de mars
   étant plus tardifs que ceux de décembre.
   Vérifier aussi, dans l'onglet Actions du dépôt, que la tâche « État en direct » est active (GitHub la met
   en pause après 60 jours sans activité) : voir [donnees.md](donnees.md#état-en-direct).
   Le dépôt est public : n'y mettez pas votre logement (`maison: null`), réglez-le dans l'appli sur votre
   téléphone.
2. Si le séjour change de période, changer `calquesSoleil` (milieu du séjour) dans le même fichier, puis
   refaire les calques d'ombre (voir [donnees.md](donnees.md#calques-de-soleil)).
3. Revoir les textes d'horaires de l'onglet Séjour (« Infos pratiques ») dans `index.html`.
4. Vérifier les corrections du plan officiel dans `js/base/plan-officiel.js` avec le nouveau plan des pistes.
   Le test `donnees` signale tout nom de piste ou de remontée qui n'existe pas dans `data.json`.
5. `npm run sw` puis `npm test`.

Les dates du séjour et les heures de fermeture ne sont que des valeurs par défaut : chacun peut les
changer sur son téléphone dans Séjour › Réglages.

## Version du séjour (gel avant le départ)

- **Gel le 13 mars 2027** : après cette date, plus de nouveauté sur `main`, seulement des corrections de bugs.
- **Le jour du gel, couper Dependabot** (le robot qui propose chaque mois de nouvelles versions des outils) : dans
  `.github/dependabot.yml`, retirer le `#` devant les deux lignes `open-pull-requests-limit: 0`, et fermer ses
  propositions encore ouvertes. Sinon, une mise à jour de three.js fusionnée par habitude pourrait casser la 3D
  sur une version que personne n'a testée sur iPhone. **Au retour**, remettre les `#` : les propositions
  reprennent le mois suivant.
- Une fois le test complet fait sur les deux iPhone (mode avion compris), la version testée reçoit l'étiquette
  Git **`version-sejour`**. C'est l'automatisation `.github/workflows/version-sejour.yml` qui la pose : il suffit
  d'écrire le numéro de commit dans `.github/version-sejour.txt` et de fusionner sur `main` (ou, dans l'onglet
  **Actions**, « Étiquette version-sejour » › **Run workflow** pour étiqueter la dernière version de `main`).
- Pendant le séjour, une correction passe par une branche, `npm test`, puis `main`.
- **Retour arrière** si une correction casse quelque chose : on republie exactement la version étiquetée
  (nouveau commit sur `main`, rien n'est effacé de l'historique) :

  ```sh
  git checkout main && git pull
  git checkout version-sejour -- . && git commit -m "Retour à la version du séjour" && git push
  ```

  `tools/fonds.json` revient lui aussi à sa version d'alors : les fonds de carte publiés sont ceux de la
  version étiquetée. L'automatisation publie le site en quelques minutes (tests compris) ; chaque téléphone la
  reprend à sa prochaine ouverture avec du réseau (ou tout de suite avec le bouton « Version … » de l'onglet
  Séjour).

## Installer sur un iPhone

1. Ouvrez l'adresse du site (`https://VOTRE-NOM.github.io/carte-ski/`) dans **Safari**, en wifi.
   Patientez une minute : la carte se met en mémoire pour le hors-ligne (environ 14 Mo, progression affichée).
2. Touchez **Partager** › **Sur l'écran d'accueil**.
3. Ouvrez la carte depuis l'icône, touchez le bouton de localisation et **autorisez la position**.
4. La veille du départ, ouvrez-la une fois avec du réseau pour récupérer la dernière version.

Envoyez la même adresse au groupe : chacun a sa propre copie, ses pistes faites et ses points.
Les données restent sur le téléphone : pensez à l'export (Séjour › Sauvegarde).

## Bon à savoir

- Suivi GPS : l'écran doit rester allumé (limite de Safari sur iPhone). Prévoir une batterie externe.
- Météo : Open-Meteo, actualisée quand vous avez du réseau ; sinon la dernière prévision reste affichée.
- Pistes et remontées fermées aujourd'hui : d'après le bulletin officiel, quand le téléphone a du réseau ;
  grisées sur la carte et évitées par les trajets. Sans réseau, la carte montre tout ouvert.
- Appli personnelle et non officielle. Mentions (sécurité, confidentialité, hébergeur) : Séjour › À propos.
- Aperçu des liens partagés : `icons/og.jpg` (1200×630) et balises `og:` de `index.html`.

## À faire

- Prix des restaurants d'altitude : remplir `PRIX_RESTOS` dans `js/base/constantes.js` (1 à 4, d'après la
  carte du restaurant ou un ticket) pour Edelweiss, Le Signal, L'Alpage, Gigi, Le Panoramic, Folie Douce / La
  Fruitière, Le Refuge de Solaise, Les Marmottes et Le Palet. Tant qu'un prix vaut `null`, rien n'est affiché ;
  le lien « Voir les avis » marche déjà.
