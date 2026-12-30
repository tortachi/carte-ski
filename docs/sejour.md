# Saison et séjour

## Chaque nouvelle saison

1. Revoir `js/base/saison.js` : ouverture, fermetures, navettes, horaires du train violet.
   Le dépôt est public : n'y mettez ni votre logement (`maison: null`) ni vos dates (`sejour: null`), réglez-les dans l'appli sur votre
   téléphone. `fermetures` donne l'heure de chaque remontée (et `fermeturesPietons` le dernier accès à pied),
   relevée sur la page officielle des ouvertures du 23 décembre 2026 et inchangée au 28 décembre. Avant le séjour, la comparer au bulletin du moment : au printemps, les remontées peuvent fermer plus tard : chacun peut alors les décaler dans Séjour › Réglages (« Fermetures plus tardives »), sans toucher au code.
2. Pour des séjours à une autre période que mars, changer `calquesSoleil` dans le même fichier, puis
   refaire les calques d'ombre (voir [donnees.md](donnees.md#calques-de-soleil)).
3. Revoir les textes d'horaires de l'onglet Séjour (« Infos pratiques ») dans `index.html`.
4. Vérifier les corrections du plan officiel dans `js/base/plan-officiel.js` avec le nouveau plan des pistes.
   Le test `donnees` signale tout nom de piste ou de remontée qui n'existe pas dans `data.json`.
5. Revoir `tools/etat/correspondance.json` (noms du bulletin Lumiplan → remontées de `data.json`) : le résumé de
   l'automatisation « État des remontées » liste les noms inconnus (nouvelle remontée, nom changé).
6. `npm run sw` puis `npm test`.

Chacun saisit ses dates sur son téléphone (Séjour › Réglages, ou le bouton de l'écran Aujourd'hui tant qu'elles
manquent). Les heures de fermeture ne sont que des valeurs par défaut, modifiables au même endroit.

## Version du séjour (gel avant le départ)

- **Gel une semaine avant le départ** : après ce jour, plus de nouveauté sur `main`, seulement des corrections de bugs.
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
  git restore --source=version-sejour --staged --worktree :/   # retire aussi les fichiers ajoutés depuis
  git commit -m "Retour à la version du séjour" && git push
  ```

  `tools/fonds.json` revient lui aussi à sa version d'alors : les fonds de carte publiés sont ceux de la
  version étiquetée. L'automatisation publie le site en quelques minutes (tests compris) ; chaque téléphone la
  reprend à sa prochaine ouverture avec du réseau (ou tout de suite avec le bouton « Version … » de l'onglet
  Séjour).

## État des remontées en direct

**Suspendue** : le déclenchement automatique de `.github/workflows/etat-remontees.yml` est désactivé (le workflow est
à l'arrêt, relance manuelle seulement). Le bulletin de Tignes (Lumiplan) n'est plus relu ni republié tant que les
droits de réutilisation ne sont pas établis (ticket #76). Quand il tournait, il publiait `remontees.json` sur la
branche **`etat`** (un seul commit, remplacé à chaque fois, jamais fusionné),
à supprimer tant que l'accord n'est pas obtenu. Les téléphones le lisent à l'adresse `URL_ETAT_REMONTEES` (`js/base/constantes.js`). Val d'Isère n'a pas de source
lisible : ses remontées gardent les heures habituelles.

Ce qui suit ne sert qu'une fois l'accord obtenu et le bloc `schedule` remis dans le workflow :

- **Mise en service** : onglet **Actions** › « État des remontées » ›
  **Run workflow**. Vérifier que la branche `etat` existe et que le résumé dit « N remontées lues ». Les tâches
  planifiées ne tournent que depuis `main`.
- **Surveillance** : GitHub envoie un courriel au propriétaire du dépôt quand une exécution échoue. Un bulletin
  illisible ou tronqué (moins de la moitié des remontées lues) n'est pas une erreur : rien n'est publié, l'ancien
  fichier vieillit et les téléphones reviennent d'eux-mêmes aux heures habituelles (après 45 min en ligne,
  3 h hors ligne). **GitHub suspend les tâches planifiées après 60 jours sans commit** : avant le séjour, vérifier
  dans **Actions** qu'elle tourne (sinon **Enable workflow**).
- **Coupure d'urgence** (données fausses publiées) : **Actions** › « État des remontées » › **Disable workflow**,
  puis supprimer la branche `etat` (**Branches** › `etat` › corbeille). Les téléphones n'ont plus rien à lire et
  reviennent aux heures habituelles au plus tard 3 h après le dernier fichier reçu. Chacun peut aussi décocher
  tout de suite Séjour › Réglages › « État des remontées en direct ». Pour reprendre : **Enable workflow** puis
  **Run workflow**.
- **Essai sans publier** : `node tools/etat/assembler.mjs --sortie /tmp/remontees.json` (ou `--exemple` pour
  le bulletin inventé de `tools/etat/exemples/`, sans réseau).

## Installer sur un iPhone

1. Ouvrez l'adresse du site (`https://VOTRE-NOM.github.io/carte-ski/`) dans **Safari**, en wifi.
   Patientez une minute : la carte se met en mémoire pour le hors-ligne (environ 14 Mo, progression affichée).
2. Touchez **Partager** › **Sur l'écran d'accueil**.
3. Ouvrez la carte depuis l'icône, touchez le bouton de localisation et **autorisez la position**.
4. La veille du départ, ouvrez-la une fois avec du réseau pour récupérer la dernière version.

Envoyez la même adresse au groupe : chacun a sa propre copie, ses pistes faites et ses points.
Les données restent sur le téléphone : pensez à l'export (Séjour › Sauvegarde).

## Bon à savoir

- Suivi GPS : l'écran doit rester allumé (limite de Safari sur iPhone). Le bouton **Écran noir**, affiché
  pendant la trace, économise la batterie (surtout sur un écran OLED) et ignore les appuis dans la poche. Prévoir
  quand même une batterie externe.
- Météo : Open-Meteo, actualisée quand vous avez du réseau ; sinon la dernière prévision reste affichée.
- Appli personnelle et non officielle. Mentions (sécurité, confidentialité, hébergeur) : Séjour › À propos.
- Aperçu des liens partagés : `icons/og.jpg` (1200×630) et balises `og:` de `index.html`.

## À faire

- Prix des restaurants d'altitude : il manque L'Alpage, Les Marmottes et Le Palet dans `PRIX_RESTOS`
  (`js/base/constantes.js`, 1 à 4, d'après la carte du restaurant ou un ticket). Tant qu'un prix vaut `null`, rien n'est
  affiché ; le lien « Voir les avis » marche déjà.
