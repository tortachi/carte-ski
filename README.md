# Carte Tignes – Val d'Isère : installation sur GitHub Pages

Durée : environ 15 minutes, une seule fois, depuis un ordinateur.

## 1. Créer le dépôt
1. Connectez-vous sur github.com (créez un compte gratuit si besoin).
2. En haut à droite : **+** › **New repository**.
3. Nom : `carte-ski` · visibilité **Public** (obligatoire pour GitHub Pages gratuit) · cliquez **Create repository**.

## 2. Déposer les fichiers (3 envois, GitHub limite à 100 fichiers par envoi)
1. Sur la page du dépôt vide, cliquez **uploading an existing file**.
2. Ouvrez le dossier `1-application`, sélectionnez **tout son contenu** (fichiers et dossiers) et glissez-le dans la page. Attendez la fin, puis **Commit changes**.
3. **Add file** › **Upload files** : glissez le dossier `fond` qui se trouve dans `2-fond-photo`. **Commit changes**.
4. Recommencez avec le dossier `fond` de `3-fond-plan`. **Commit changes**.

À la fin, la racine du dépôt doit contenir `index.html`, `app.js`, `sw.js` et les dossiers `fond`, `sun`, `vendor`, `css`, `icons`.

## 3. Activer le site
1. **Settings** › **Pages**.
2. Source : **Deploy from a branch** · Branch : **main** · dossier **/ (root)** › **Save**.
3. Après 1 à 2 minutes, l'adresse apparaît : `https://VOTRE-NOM.github.io/carte-ski/`

## 4. Sur l'iPhone
1. Ouvrez l'adresse dans **Safari**, en wifi. Patientez une minute : la carte se met en mémoire pour le hors-ligne (environ 14 Mo).
2. Touchez **Partager** › **Sur l'écran d'accueil**.
3. Ouvrez la carte depuis l'icône, touchez le bouton de localisation et **autorisez la position**.
4. La veille du départ, ouvrez-la une fois avec du réseau pour récupérer la dernière version.

Envoyez la même adresse au groupe : chacun a sa propre copie, ses pistes faites et ses points.

## Bon à savoir
- Suivi GPS : l'écran doit rester allumé (limite de Safari sur iPhone). Prévoir une batterie externe.
- Météo : Open-Meteo, actualisée quand vous avez du réseau ; sinon la dernière prévision reste affichée.
- Données : pistes © contributeurs OpenStreetMap (ODbL), fonds et relief © IGN (Licence Ouverte), polices Barlow (OFL), three.js (MIT).
