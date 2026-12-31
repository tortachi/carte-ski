// Service worker : carte utilisable hors-ligne. Version 073efe3248
// Fichier généré par tools/build-sw.mjs : ne pas modifier à la main.
const V='ski-073efe3248';
const CORE=["./","css/base.css","css/carte.css","css/ecran-noir.css","css/ecrans.css","css/etats.css","css/fonts.css","css/fonts/OFL.txt","css/fonts/barlow-condensed-latin-600-normal.woff2","css/fonts/barlow-condensed-latin-700-normal.woff2","css/fonts/barlow-latin-400-normal.woff2","css/fonts/barlow-latin-500-normal.woff2","css/fonts/barlow-latin-600-normal.woff2","css/fonts/barlow-latin-700-normal.woff2","css/ouvertures.css","css/panneaux.css","css/schema.css","css/utilitaires.css","css/vue3d.css","data.json","graph.json","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","js/appli/mise-a-jour.js","js/appli/nouveautes.js","js/aujourdhui/cartes.js","js/aujourdhui/demain.js","js/aujourdhui/ecran.js","js/aujourdhui/heure-limite.js","js/aujourdhui/installation.js","js/aujourdhui/pret.js","js/aujourdhui/rendez-vous.js","js/base/chemins.js","js/base/constantes.js","js/base/erreurs.js","js/base/evenements.js","js/base/horaires-navettes.js","js/base/nouveautes.js","js/base/outils.js","js/base/plan-officiel.js","js/base/saison.js","js/base/stockage.js","js/base/temps.js","js/carte/a-la-demande.js","js/carte/boussole.js","js/carte/calques.js","js/carte/deplacement.js","js/carte/dessin.js","js/carte/etat-pistes.js","js/carte/fiche-plus.js","js/carte/fiche.js","js/carte/fonds.js","js/carte/geometrie.js","js/carte/hors-ligne.js","js/carte/panneau.js","js/carte/relief.js","js/carte/toucher-carte.js","js/carte/tuiles.js","js/demarrage.js","js/donnees/coller-lien.js","js/donnees/essai.js","js/donnees/fenetres.js","js/donnees/journal.js","js/donnees/lire-donnees.js","js/donnees/notes-restos.js","js/donnees/onglets.js","js/donnees/place.js","js/donnees/raccourcis.js","js/donnees/retour.js","js/donnees/sauvegarde.js","js/ecrans/affaires.js","js/ecrans/carnet.js","js/ecrans/chercher.js","js/ecrans/itineraire.js","js/ecrans/mots-cles.js","js/ecrans/navigation.js","js/ecrans/pense-bete.js","js/ecrans/reglages.js","js/ecrans/signal.js","js/ecrans/sos.js","js/ecrans/tri-pistes.js","js/etat.js","js/gps/alerte-retour.js","js/gps/attentes.js","js/gps/batterie.js","js/gps/bilan-journee.js","js/gps/ecran-noir.js","js/gps/guidage.js","js/gps/partage.js","js/gps/reprise-guidage.js","js/gps/revoir.js","js/gps/rythme.js","js/gps/suivi.js","js/gps/trace-stockage.js","js/gps/traces.js","js/gps/voix.js","js/logique/affluence.js","js/logique/avalanche.js","js/logique/bilan-journee.js","js/logique/boussole.js","js/logique/confort.js","js/logique/detail-piste.js","js/logique/detour.js","js/logique/etat-pistes.js","js/logique/gouts.js","js/logique/gps.js","js/logique/horaires.js","js/logique/itineraire.js","js/logique/journee.js","js/logique/lien.js","js/logique/marche.js","js/logique/marges.js","js/logique/ouvertures.js","js/logique/recherche.js","js/logique/reseau.js","js/logique/retour.js","js/logique/revoir.js","js/logique/rythme.js","js/logique/schema.js","js/logique/soleil.js","js/logique/vent.js","js/main.js","js/meteo/avalanche.js","js/meteo/confort.js","js/meteo/meteo.js","js/meteo/soleil-neige.js","js/ouvertures/carte-ouvertures.js","js/ouvertures/etat-ouvertures.js","js/ouvertures/interface.js","js/ouvertures/recuperation.js","js/ouvertures/trajet-ouvertures.js","js/resume/fraicheur.js","js/resume/image.js","js/schema/dessin-schema.js","js/schema/fond-schema.js","js/schema/vue-schema.js","js/secours.js","js/ski/derniere-descente.js","js/ski/forfait.js","js/ski/planning.js","js/ski/plus-proche.js","js/trajet/boucle.js","js/trajet/calcul.js","js/trajet/encore-en-haut.js","js/trajet/etapes.js","js/trajet/horaires.js","js/trajet/journee-calcul.js","js/trajet/journee-carte.js","js/trajet/journee-donnees.js","js/trajet/journee.js","js/trajet/lieux.js","js/trajet/lignes-carte.js","js/trajet/navettes.js","js/trajet/plan-b.js","js/trajet/preferences.js","js/trajet/prochaine-etape.js","js/trajet/resultat.js","js/trajet/trace.js","js/trajet/trajets-gardes.js","js/vue3d/calques.js","js/vue3d/commun.js","js/vue3d/details.js","js/vue3d/panorama.js","js/vue3d/rendu.js","js/vue3d/scene.js","js/vue3d/survol.js","js/vue3d/toucher.js","js/vue3d/vue-3d.js","manifest.webmanifest","relief.png","vendor/three.js"];
const REST=["fond/ortho_0_0.webp","fond/ortho_0_1.webp","fond/ortho_0_2.webp","fond/ortho_0_3.webp","fond/ortho_1_0.webp","fond/ortho_1_1.webp","fond/ortho_1_2.webp","fond/ortho_1_3.webp","fond/ortho_2_0.webp","fond/ortho_2_1.webp","fond/ortho_2_2.webp","fond/ortho_2_3.webp","fond/ortho_3_0.webp","fond/ortho_3_1.webp","fond/ortho_3_2.webp","fond/ortho_3_3.webp","fond/ortho_3d.webp","fond/ortho_h0_0.webp","fond/ortho_h0_1.webp","fond/ortho_h0_2.webp","fond/ortho_h0_3.webp","fond/ortho_h0_4.webp","fond/ortho_h0_5.webp","fond/ortho_h1_0.webp","fond/ortho_h1_1.webp","fond/ortho_h1_2.webp","fond/ortho_h1_3.webp","fond/ortho_h1_4.webp","fond/ortho_h1_5.webp","fond/ortho_h2_0.webp","fond/ortho_h2_1.webp","fond/ortho_h2_2.webp","fond/ortho_h2_3.webp","fond/ortho_h2_4.webp","fond/ortho_h2_5.webp","fond/ortho_h3_0.webp","fond/ortho_h3_1.webp","fond/ortho_h3_2.webp","fond/ortho_h3_3.webp","fond/ortho_h3_4.webp","fond/ortho_h3_5.webp","fond/ortho_h4_0.webp","fond/ortho_h4_1.webp","fond/ortho_h4_2.webp","fond/ortho_h4_3.webp","fond/ortho_h4_4.webp","fond/ortho_h4_5.webp","fond/ortho_h5_0.webp","fond/ortho_h5_1.webp","fond/ortho_h5_2.webp","fond/ortho_h5_3.webp","fond/ortho_h5_4.webp","fond/ortho_h5_5.webp","fond/ortho_h6_0.webp","fond/ortho_h6_1.webp","fond/ortho_h6_2.webp","fond/ortho_h6_3.webp","fond/ortho_h6_4.webp","fond/ortho_h6_5.webp","fond/ortho_lo.webp","fond/plan_0_0.webp","fond/plan_0_1.webp","fond/plan_0_2.webp","fond/plan_0_3.webp","fond/plan_1_0.webp","fond/plan_1_1.webp","fond/plan_1_2.webp","fond/plan_1_3.webp","fond/plan_2_0.webp","fond/plan_2_1.webp","fond/plan_2_2.webp","fond/plan_2_3.webp","fond/plan_3_0.webp","fond/plan_3_1.webp","fond/plan_3_2.webp","fond/plan_3_3.webp","fond/plan_3d.webp","fond/plan_h0_0.webp","fond/plan_h0_1.webp","fond/plan_h0_2.webp","fond/plan_h0_3.webp","fond/plan_h0_4.webp","fond/plan_h0_5.webp","fond/plan_h1_0.webp","fond/plan_h1_1.webp","fond/plan_h1_2.webp","fond/plan_h1_3.webp","fond/plan_h1_4.webp","fond/plan_h1_5.webp","fond/plan_h2_0.webp","fond/plan_h2_1.webp","fond/plan_h2_2.webp","fond/plan_h2_3.webp","fond/plan_h2_4.webp","fond/plan_h2_5.webp","fond/plan_h3_0.webp","fond/plan_h3_1.webp","fond/plan_h3_2.webp","fond/plan_h3_3.webp","fond/plan_h3_4.webp","fond/plan_h3_5.webp","fond/plan_h4_0.webp","fond/plan_h4_1.webp","fond/plan_h4_2.webp","fond/plan_h4_3.webp","fond/plan_h4_4.webp","fond/plan_h4_5.webp","fond/plan_h5_0.webp","fond/plan_h5_1.webp","fond/plan_h5_2.webp","fond/plan_h5_3.webp","fond/plan_h5_4.webp","fond/plan_h5_5.webp","fond/plan_h6_0.webp","fond/plan_h6_1.webp","fond/plan_h6_2.webp","fond/plan_h6_3.webp","fond/plan_h6_4.webp","fond/plan_h6_5.webp","fond/plan_lo.webp","schema-fond.json","schema-fond.webp","sun/o0800.png","sun/o0830.png","sun/o0900.png","sun/o0930.png","sun/o1000.png","sun/o1030.png","sun/o1100.png","sun/o1130.png","sun/o1200.png","sun/o1230.png","sun/o1300.png","sun/o1330.png","sun/o1400.png","sun/o1430.png","sun/o1500.png","sun/o1530.png","sun/o1600.png","sun/o1630.png","sun/o1700.png","sun/o1730.png","sun/o1800.png"];
const EMPREINTES={"./":"c8ffb95f78","css/base.css":"7bf1598c7d","css/carte.css":"f415e10a67","css/ecran-noir.css":"e15b2c2037","css/ecrans.css":"186d0c3630","css/etats.css":"ce05c75c6e","css/fonts.css":"a6e4b55279","css/fonts/OFL.txt":"fb5ebaa0b5","css/fonts/barlow-condensed-latin-600-normal.woff2":"215a93c696","css/fonts/barlow-condensed-latin-700-normal.woff2":"3787a5a419","css/fonts/barlow-latin-400-normal.woff2":"b0a8ad37ac","css/fonts/barlow-latin-500-normal.woff2":"cd759df8ef","css/fonts/barlow-latin-600-normal.woff2":"4b52ddd483","css/fonts/barlow-latin-700-normal.woff2":"2d797dd8b3","css/ouvertures.css":"e9687caa96","css/panneaux.css":"88b98e7108","css/schema.css":"f9ee1fe487","css/utilitaires.css":"b1827f6ef7","css/vue3d.css":"d0694c04cc","data.json":"7e86dd1d25","graph.json":"104c203fdf","icons/apple-touch-icon.png":"a8011bba5c","icons/icon-192.png":"8bf721557a","icons/icon-512.png":"6e5fd3d17b","icons/icon-maskable-512.png":"eb2ba41d93","index.html":"c8ffb95f78","js/appli/mise-a-jour.js":"10ee3a4145","js/appli/nouveautes.js":"ef8d86a61c","js/aujourdhui/cartes.js":"6e61607306","js/aujourdhui/demain.js":"9e37ba6129","js/aujourdhui/ecran.js":"d5c98633ba","js/aujourdhui/heure-limite.js":"0cd53ef27a","js/aujourdhui/installation.js":"4d2c76e158","js/aujourdhui/pret.js":"dd5a91ec0c","js/aujourdhui/rendez-vous.js":"21c299f7c6","js/base/chemins.js":"1992a3c51b","js/base/constantes.js":"2d8fe52c87","js/base/erreurs.js":"464211b17b","js/base/evenements.js":"16651faf3c","js/base/horaires-navettes.js":"b707a03479","js/base/nouveautes.js":"162e3d8a82","js/base/outils.js":"ccfc37db54","js/base/plan-officiel.js":"d7b33a605a","js/base/saison.js":"ab3371e64d","js/base/stockage.js":"3b9388fc16","js/base/temps.js":"b788bc0d28","js/carte/a-la-demande.js":"25619d2739","js/carte/boussole.js":"0bc9c42810","js/carte/calques.js":"e73d99e3ff","js/carte/deplacement.js":"1949e05c7b","js/carte/dessin.js":"7b238b1e2e","js/carte/etat-pistes.js":"470bcf6e56","js/carte/fiche-plus.js":"7ed747796c","js/carte/fiche.js":"7069716ab6","js/carte/fonds.js":"1e3c96e53a","js/carte/geometrie.js":"de6390d5a2","js/carte/hors-ligne.js":"39c96a8ded","js/carte/panneau.js":"f082077f8e","js/carte/relief.js":"a782b19861","js/carte/toucher-carte.js":"8432145b02","js/carte/tuiles.js":"738bcd142e","js/demarrage.js":"4cdb570c39","js/donnees/coller-lien.js":"b4592ed749","js/donnees/essai.js":"d3da8f87df","js/donnees/fenetres.js":"980798d8ad","js/donnees/journal.js":"797bf1f142","js/donnees/lire-donnees.js":"02bf0a159f","js/donnees/notes-restos.js":"155a9ce4b9","js/donnees/onglets.js":"c7db82c88e","js/donnees/place.js":"fbc0f165a0","js/donnees/raccourcis.js":"ee72351b5b","js/donnees/retour.js":"ab0c6cf010","js/donnees/sauvegarde.js":"a2fb74ff8e","js/ecrans/affaires.js":"0aeb007bd6","js/ecrans/carnet.js":"33c8bdd353","js/ecrans/chercher.js":"2078af4c1e","js/ecrans/itineraire.js":"fffec832c2","js/ecrans/mots-cles.js":"2836851819","js/ecrans/navigation.js":"a6171e73f7","js/ecrans/pense-bete.js":"9431fa9239","js/ecrans/reglages.js":"0bf6b600cf","js/ecrans/signal.js":"f0d4e76d13","js/ecrans/sos.js":"b6b9aa7e35","js/ecrans/tri-pistes.js":"66ed91de35","js/etat.js":"7c7c4e982a","js/gps/alerte-retour.js":"8d25623273","js/gps/attentes.js":"9fbde60ff2","js/gps/batterie.js":"d1abdfa7f7","js/gps/bilan-journee.js":"ec04a6a19c","js/gps/ecran-noir.js":"ac9e97cad6","js/gps/guidage.js":"1fe628fc1c","js/gps/partage.js":"1bef81482c","js/gps/reprise-guidage.js":"f7d9cb0e6e","js/gps/revoir.js":"8390b6771d","js/gps/rythme.js":"007732c4f5","js/gps/suivi.js":"342a366694","js/gps/trace-stockage.js":"424fa8f751","js/gps/traces.js":"76c90b002c","js/gps/voix.js":"51848ce39a","js/logique/affluence.js":"1a68471ab1","js/logique/avalanche.js":"d1def8ba03","js/logique/bilan-journee.js":"25fdfd4a95","js/logique/boussole.js":"022b4aa1c3","js/logique/confort.js":"1ee66aff88","js/logique/detail-piste.js":"8e9150890d","js/logique/detour.js":"f1bb7c60d2","js/logique/etat-pistes.js":"9b1e92613c","js/logique/gouts.js":"9b1e1e6e57","js/logique/gps.js":"7e37c87d9f","js/logique/horaires.js":"a46d895090","js/logique/itineraire.js":"6ede1ac947","js/logique/journee.js":"f379725cdd","js/logique/lien.js":"7413f737a2","js/logique/marche.js":"2f6705719c","js/logique/marges.js":"479d093094","js/logique/ouvertures.js":"57e39f71a1","js/logique/recherche.js":"b9550b5587","js/logique/reseau.js":"eb41193341","js/logique/retour.js":"4548fa0b00","js/logique/revoir.js":"0f94e5f3b2","js/logique/rythme.js":"c7696efafe","js/logique/schema.js":"67a0eac865","js/logique/soleil.js":"a266800098","js/logique/vent.js":"f814ba4f7a","js/main.js":"52da6b9f1b","js/meteo/avalanche.js":"f0dcf94fe0","js/meteo/confort.js":"510d6caf75","js/meteo/meteo.js":"ba737e0765","js/meteo/soleil-neige.js":"386572d948","js/ouvertures/carte-ouvertures.js":"56917f6c47","js/ouvertures/etat-ouvertures.js":"fbb320c346","js/ouvertures/interface.js":"269e146c1a","js/ouvertures/recuperation.js":"dc2f18d969","js/ouvertures/trajet-ouvertures.js":"7607a52c0a","js/resume/fraicheur.js":"96b2609ebd","js/resume/image.js":"13bc24036e","js/schema/dessin-schema.js":"68b281e31f","js/schema/fond-schema.js":"e581f15b2c","js/schema/vue-schema.js":"79b1e7ab53","js/secours.js":"ed91ada28d","js/ski/derniere-descente.js":"7e693052b4","js/ski/forfait.js":"e100cf109c","js/ski/planning.js":"464af6aceb","js/ski/plus-proche.js":"e0bca871ec","js/trajet/boucle.js":"44906f5f48","js/trajet/calcul.js":"9d863e12d5","js/trajet/encore-en-haut.js":"2d2d7f8e49","js/trajet/etapes.js":"ae550483a1","js/trajet/horaires.js":"af7069683e","js/trajet/journee-calcul.js":"a16db5fec4","js/trajet/journee-carte.js":"d88dfd6d0a","js/trajet/journee-donnees.js":"85d489407a","js/trajet/journee.js":"e15f25567c","js/trajet/lieux.js":"4f14d1a5eb","js/trajet/lignes-carte.js":"8079dd8dfc","js/trajet/navettes.js":"4e2bef1606","js/trajet/plan-b.js":"fca1fc5c39","js/trajet/preferences.js":"b77fb6a6a1","js/trajet/prochaine-etape.js":"6a9a2c783f","js/trajet/resultat.js":"36899a5dea","js/trajet/trace.js":"f418db0481","js/trajet/trajets-gardes.js":"2fa5c7ec8c","js/vue3d/calques.js":"16e6f99bc1","js/vue3d/commun.js":"33bd44f288","js/vue3d/details.js":"c0544017b5","js/vue3d/panorama.js":"2c63bf080e","js/vue3d/rendu.js":"a36c854c20","js/vue3d/scene.js":"24aee13df1","js/vue3d/survol.js":"d88cda2999","js/vue3d/toucher.js":"22e4949ec8","js/vue3d/vue-3d.js":"329ec99316","manifest.webmanifest":"7631acac64","relief.png":"d013d36363","vendor/three.js":"7f30dd6d1e","fond/ortho_0_0.webp":"46d749076f","fond/ortho_0_1.webp":"5b8d4b868a","fond/ortho_0_2.webp":"805c25ab64","fond/ortho_0_3.webp":"d8fb5b9a1d","fond/ortho_1_0.webp":"a5cd37f83b","fond/ortho_1_1.webp":"a91b6db363","fond/ortho_1_2.webp":"6db7d3df23","fond/ortho_1_3.webp":"f6b322261d","fond/ortho_2_0.webp":"ab25f98e4e","fond/ortho_2_1.webp":"900311c52e","fond/ortho_2_2.webp":"6d1315fc4f","fond/ortho_2_3.webp":"80e7fcee3d","fond/ortho_3_0.webp":"8f5bdeed65","fond/ortho_3_1.webp":"6d58f8c872","fond/ortho_3_2.webp":"6694421c7f","fond/ortho_3_3.webp":"3c59cc933a","fond/ortho_3d.webp":"e58d8598b0","fond/ortho_h0_0.webp":"e93496c8a8","fond/ortho_h0_1.webp":"750580eaf0","fond/ortho_h0_2.webp":"1d9abdb13f","fond/ortho_h0_3.webp":"e83114c4a7","fond/ortho_h0_4.webp":"1f5215c3fa","fond/ortho_h0_5.webp":"21ab7814eb","fond/ortho_h1_0.webp":"836cf84c8f","fond/ortho_h1_1.webp":"e82cd8361b","fond/ortho_h1_2.webp":"bbbafd0b80","fond/ortho_h1_3.webp":"64ecc22259","fond/ortho_h1_4.webp":"46453b7aee","fond/ortho_h1_5.webp":"f6be9825c9","fond/ortho_h2_0.webp":"51f81732af","fond/ortho_h2_1.webp":"52a1c0ff16","fond/ortho_h2_2.webp":"33c1f026bf","fond/ortho_h2_3.webp":"f644faa97f","fond/ortho_h2_4.webp":"a47c78605f","fond/ortho_h2_5.webp":"d6741ba29f","fond/ortho_h3_0.webp":"22d010d5a5","fond/ortho_h3_1.webp":"03f4764d5e","fond/ortho_h3_2.webp":"41c1b68322","fond/ortho_h3_3.webp":"25ae277483","fond/ortho_h3_4.webp":"c49e1ae5fb","fond/ortho_h3_5.webp":"4984fc231f","fond/ortho_h4_0.webp":"0b2a93f2c4","fond/ortho_h4_1.webp":"8d22541982","fond/ortho_h4_2.webp":"ccebd70e07","fond/ortho_h4_3.webp":"935b3beeda","fond/ortho_h4_4.webp":"7329e9ebf5","fond/ortho_h4_5.webp":"b8a60b9262","fond/ortho_h5_0.webp":"ce28044273","fond/ortho_h5_1.webp":"b45b4202ff","fond/ortho_h5_2.webp":"f12e879422","fond/ortho_h5_3.webp":"08cbc15c62","fond/ortho_h5_4.webp":"1f6dffbb77","fond/ortho_h5_5.webp":"f4df8835c2","fond/ortho_h6_0.webp":"a4e135d688","fond/ortho_h6_1.webp":"5f3302f353","fond/ortho_h6_2.webp":"9a45a3fa83","fond/ortho_h6_3.webp":"7e619e08e5","fond/ortho_h6_4.webp":"d341d2380f","fond/ortho_h6_5.webp":"37cf41f186","fond/ortho_lo.webp":"041b7ce8bb","fond/plan_0_0.webp":"3b7d4c7b53","fond/plan_0_1.webp":"d524902290","fond/plan_0_2.webp":"3bc5df6d15","fond/plan_0_3.webp":"d2c699b3fb","fond/plan_1_0.webp":"82ef3d642d","fond/plan_1_1.webp":"f3d0941194","fond/plan_1_2.webp":"83cdb52c09","fond/plan_1_3.webp":"a71399e938","fond/plan_2_0.webp":"de00234bdf","fond/plan_2_1.webp":"85a17ebcf4","fond/plan_2_2.webp":"57420109fd","fond/plan_2_3.webp":"8d18c224c6","fond/plan_3_0.webp":"e3ea881884","fond/plan_3_1.webp":"39978c2478","fond/plan_3_2.webp":"877e4359d0","fond/plan_3_3.webp":"4d66e21c68","fond/plan_3d.webp":"956310333a","fond/plan_h0_0.webp":"758faa9f79","fond/plan_h0_1.webp":"3626963f3f","fond/plan_h0_2.webp":"43f87f4c6b","fond/plan_h0_3.webp":"1b6fe9d988","fond/plan_h0_4.webp":"7ce51d2604","fond/plan_h0_5.webp":"06d1e7a9d3","fond/plan_h1_0.webp":"2e2c45093b","fond/plan_h1_1.webp":"49573fd261","fond/plan_h1_2.webp":"83d4d8687d","fond/plan_h1_3.webp":"9174b19afa","fond/plan_h1_4.webp":"fbb7be6c41","fond/plan_h1_5.webp":"e23b329d1f","fond/plan_h2_0.webp":"37eee9a08a","fond/plan_h2_1.webp":"3e9d6f2d69","fond/plan_h2_2.webp":"b6d2f09b44","fond/plan_h2_3.webp":"5ece2e4252","fond/plan_h2_4.webp":"0646ef831c","fond/plan_h2_5.webp":"b0c0c090c0","fond/plan_h3_0.webp":"5400772417","fond/plan_h3_1.webp":"ea27176c20","fond/plan_h3_2.webp":"c68b3b586b","fond/plan_h3_3.webp":"d764d991a4","fond/plan_h3_4.webp":"89035615e8","fond/plan_h3_5.webp":"0b488e771c","fond/plan_h4_0.webp":"de4ee683a0","fond/plan_h4_1.webp":"aa90d21bbe","fond/plan_h4_2.webp":"e3d05de5e7","fond/plan_h4_3.webp":"c90e29d734","fond/plan_h4_4.webp":"7ae7d3abe8","fond/plan_h4_5.webp":"99baabb743","fond/plan_h5_0.webp":"27e59cc8b0","fond/plan_h5_1.webp":"6bd519fae9","fond/plan_h5_2.webp":"28dffadcf2","fond/plan_h5_3.webp":"ad3c1ce2d2","fond/plan_h5_4.webp":"f38765857c","fond/plan_h5_5.webp":"deae91f500","fond/plan_h6_0.webp":"cdfcd71d29","fond/plan_h6_1.webp":"c0eca81ac3","fond/plan_h6_2.webp":"9b3b4bcf8c","fond/plan_h6_3.webp":"2fb7d8db3b","fond/plan_h6_4.webp":"d4fdc9750f","fond/plan_h6_5.webp":"8a8ee1f01d","fond/plan_lo.webp":"181caaa521","schema-fond.json":"97c5690053","schema-fond.webp":"5dda2fe1e8","sun/o0800.png":"708cda621a","sun/o0830.png":"4ecb19d32e","sun/o0900.png":"fc7b1dcd1e","sun/o0930.png":"91eb1cbf9d","sun/o1000.png":"1fa3e6b536","sun/o1030.png":"c3b21feed4","sun/o1100.png":"9e2deec2d7","sun/o1130.png":"b5f383060c","sun/o1200.png":"861926b963","sun/o1230.png":"9c51f02b86","sun/o1300.png":"9dd8cc7716","sun/o1330.png":"be2a3e4716","sun/o1400.png":"af7573ec39","sun/o1430.png":"7dcc351e4f","sun/o1500.png":"11a45aa1e0","sun/o1530.png":"259c39b45c","sun/o1600.png":"d5a7885b3a","sun/o1630.png":"7a2fcf1bf7","sun/o1700.png":"fa042102b3","sun/o1730.png":"2fb7ae80bb","sun/o1800.png":"7281395ea1"};
// constantes V = nom du cache de cette version, CORE = fichiers indispensables, REST = fonds et calques).
//
// Rôle : rendre l'appli utilisable sans réseau. À l'installation, tous les fichiers du site sont rangés dans
// le cache de cette version ; ensuite, chaque fichier demandé par la page est servi depuis ce cache.
//
// Mise à jour : une nouvelle version téléchargée attend (état « waiting ») au lieu de prendre la main tout de
// suite. Sinon la page ouverte, qui tourne avec l'ancien code, recevrait les fichiers de la nouvelle version
// qu'elle charge plus tard (three.js, vue 3D, calques) alors que l'ancien cache serait déjà effacé. C'est la
// page qui envoie 'skip' à un moment sûr (démarrage, passage en arrière-plan, bouton « Version ») puis se
// recharge aussitôt (voir la section « Mise à jour » de js/appli/mise-a-jour.js).
//
// SKIP_MSG marque les caches dont la page sait envoyer 'skip' : face à une version plus ancienne qui ne le
// sait pas, on prend la main tout de suite, comme avant, sinon la nouvelle version n'arriverait jamais.
//
// sw.js lui-même n'est jamais mis en cache ici : le bouton « Version » le télécharge avec ?v=<heure>, ce qui
// ajoutait une copie de plus au cache à chaque vérification.
//
// Les tuiles IGN en direct (data.geopf.fr) vont dans un cache à part (tvi-tiles-rt, 2 500 tuiles au plus).
// Celles demandées avec cache:'no-store' (téléchargement « Carte détaillée hors ligne ») vont directement au
// réseau : l'appli les range elle-même dans tvi-tiles-pack, inutile d'en garder une deuxième copie ici.

// Fichiers indispensables : seuls ceux qui ont changé sont téléchargés, les autres sont recopiés de l'ancien cache.
// Un fichier reçu dont le contenu ne correspond pas à son empreinte (EMPREINTES) fait échouer l'installation : juste après
// une publication, le serveur peut encore donner l'ancien, et une version aux fichiers mélangés ne démarre plus du tout.
// L'ancienne version reste en place et le navigateur réessaie à une ouverture suivante.
//
// Fonds de carte : EMPREINTES donne l'empreinte attendue de chaque fichier ; sous la clé CLE_EMPREINTES, le
// cache garde celle des fichiers qu'il contient vraiment. À la mise à jour, un fond inchangé est recopié de l'ancien
// cache (rien à télécharger), et un fond qui n'arrive pas garde son ancienne image : sur un réseau faible, la carte
// hors ligne ne perd rien. Ce qui manque est repris au lancement suivant (message « completer »).

const CLE_EMPREINTES = 'sw-empreintes';
const SKIP_MSG = 'sw-skip-msg';
const TUILES_IGN = 'https://data.geopf.fr/wmts';
const CACHE_TUILES = 'tvi-tiles-rt';
const MAX_TUILES = 2500;
// Une tuile qui ne répond pas est abandonnée au bout de 10 s (la carte garde le fond hors ligne). Sans cette
// limite, une requête bloquée par un réseau de montagne retenait aussi la mise à jour de l'appli : Chromium
// n'active pas la nouvelle version tant que l'ancienne a une requête en cours.
const DELAI_TUILE = 10000;
// Un fond (fichier entier, plusieurs centaines de Ko) : au-delà, on le laisse et on passe au suivant. Sans cette
// limite, un fond qui pend bloquait toute la mise à jour (et « completer » restait marqué « en cours »).
const DELAI_FOND = 30000;
// Les fichiers indispensables sont demandés tous ensemble : sur un réseau faible, le dernier attend tous les autres.
const DELAI_INDISPENSABLE = 180000;

// Progression du premier téléchargement, envoyée aux pages ouvertes : { type: 'sw-progres', fait, total }.
// L'appli l'affiche (« Carte hors ligne : 40 % ») ; sans page ouverte, le message est simplement perdu.
async function annoncerProgres(fait, total) {
  const pages = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  for (const p of pages) p.postMessage({ type: 'sw-progres', version: V, fait, total });
}

// empreintes des fonds d'un cache ({} pour une version d'avant ce mécanisme)
async function lireEmpreintes(cache) {
  try {
    return await (await cache.match(CLE_EMPREINTES)).json();
  } catch {
    return {};
  }
}

// Début du SHA-256 d'un contenu, écrit comme dans EMPREINTES
async function empreinte(contenu) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', contenu));
  return Array.from(h.slice(0, 5), o => o.toString(16).padStart(2, '0')).join('');
}

// Demande un fichier du site. À la première visite, d'abord ce que le navigateur vient de recevoir pour la page, sans
// réseau : tout était téléchargé deux fois. Ensuite la page est servie par l'ancien cache : le navigateur n'a rien de
// neuf, et WebKit interroge le serveur même avec 'only-if-cached'. À défaut, ou si ce contenu n'est pas celui attendu,
// le fichier est demandé au serveur (cache:'reload'). « conforme » : le contenu rendu a bien l'empreinte attendue.
async function telecharger(u, delai, premiereVisite) {
  const estConforme = async r => (await empreinte(await r.clone().arrayBuffer())) === EMPREINTES[u],
    signal = AbortSignal.timeout(delai);
  if (premiereVisite) {
    const garde = await fetch(u, { cache: 'only-if-cached', mode: 'same-origin', signal }).catch(() => null);
    if (garde?.ok && (await estConforme(garde))) return { res: garde, conforme: true };
  }
  const res = await fetch(u, { cache: 'reload', signal });
  if (!res.ok) throw new Error(u);
  return { res, conforme: await estConforme(res) };
}

// Télécharge un fond entier dans le cache, dans la limite de DELAI_FOND ; une réponse en erreur lève une exception
async function telechargerFond(cache, u, premiereVisite) {
  const { res } = await telecharger(u, DELAI_FOND, premiereVisite);
  await cache.put(u, res);
}

// Télécharge les fonds absents ou restés à l'ancienne image ; s'arrête à la première erreur (réseau encore faible)
let complementEnCours = false;
async function completer() {
  if (complementEnCours) return;
  complementEnCours = true;
  try {
    const cache = await caches.open(V),
      presents = await lireEmpreintes(cache);
    for (const u of REST) {
      if (presents[u] === EMPREINTES[u]) continue;
      await telechargerFond(cache, u, false);
      presents[u] = EMPREINTES[u];
      await cache.put(CLE_EMPREINTES, new Response(JSON.stringify(presents)));
    }
  } catch {
    // nouvel essai au prochain lancement
  } finally {
    complementEnCours = false;
  }
}

// Range un fichier indispensable dans le cache : copie de l'ancien s'il n'a pas changé, sinon téléchargement
async function rangerIndispensable(cache, u, avant, presents) {
  const attendue = EMPREINTES[u];
  for (const a of avant) {
    const r = a.e[u] === attendue && (await a.c.match(u));
    if (!r) continue;
    await cache.put(u, r);
    presents[u] = attendue;
    return;
  }
  const { res, conforme } = await telecharger(u, DELAI_INDISPENSABLE, !avant.length);
  if (!conforme) throw new Error('contenu inattendu : ' + u);
  await cache.put(u, res);
  presents[u] = attendue;
}

async function installer() {
  // Une ancienne version sans la marque SKIP_MSG ne sait pas envoyer 'skip' : on ne l'attendra pas.
  const anciens = (await caches.keys()).filter(k => /^ski-/.test(k) && k !== V);
  let ancienneSansSkip = false;
  for (const k of anciens) if (!(await (await caches.open(k)).match(SKIP_MSG))) ancienneSansSkip = true;

  const cache = await caches.open(V);
  const total = CORE.length + REST.length;

  const avant = [];
  for (const k of anciens) {
    const c = await caches.open(k);
    avant.push({ c, e: await lireEmpreintes(c) });
  }
  const presents = {};

  // Fichiers indispensables : si l'un manque, l'installation échoue (l'ancienne version reste en place).
  const rangements = CORE.map(u => rangerIndispensable(cache, u, avant, presents));
  try {
    await Promise.all(rangements);
  } catch (e) {
    // cache incomplet effacé : la version suivante le prendrait pour une ancienne version sans SKIP_MSG. On attend que tous
    // les fichiers aient fini (sinon l'un d'eux y écrirait encore) ; un cache déjà complet (même version) est gardé.
    await Promise.allSettled(rangements);
    if (!(await cache.match(SKIP_MSG))) await caches.delete(V);
    throw e;
  }
  let fait = CORE.length;
  await annoncerProgres(fait, total);

  // Fonds de carte et calques de soleil : une erreur sur l'un d'eux n'empêche pas l'installation.
  for (const u of REST) {
    const copier = async a => {
      const r = a && (await a.c.match(u));
      if (!r) return false;
      await cache.put(u, r);
      presents[u] = a.e[u] || '';
      return true;
    };
    if (!(await copier(avant.find(a => a.e[u] === EMPREINTES[u]))))
      try {
        await telechargerFond(cache, u, !avant.length);
        presents[u] = EMPREINTES[u];
      } catch {
        // fichier manquant ou réseau coupé : l'ancienne image, s'il y en a une
        for (const a of avant) if (await copier(a)) break;
      }
    fait++;
    if (fait % 10 === 0 || fait === total) await annoncerProgres(fait, total);
  }

  await cache.put(CLE_EMPREINTES, new Response(JSON.stringify(presents)));
  await cache.put(SKIP_MSG, new Response('1'));
  if (ancienneSansSkip) await self.skipWaiting();
}

async function activer() {
  // Efface les caches des versions précédentes (ski-…), et eux seuls : les tuiles IGN (tvi-tiles-…) sont gardées, et
  // un autre site à la même adresse (tortachi.github.io) peut avoir les siens.
  const noms = await caches.keys();
  await Promise.all(noms.filter(k => /^ski-/.test(k) && k !== V).map(k => caches.delete(k)));
  await self.clients.claim();
}

self.addEventListener('install', e => e.waitUntil(installer()));
self.addEventListener('activate', e => e.waitUntil(activer()));

self.addEventListener('message', e => {
  if (e.data === 'skip') self.skipWaiting();
  else if (e.data === 'completer') e.waitUntil(completer());
  else if (e.data === 'ver' && e.ports[0]) e.ports[0].postMessage(V);
});

// Tuile IGN en direct : depuis le cache si on l'a déjà, sinon depuis le réseau (et gardée pour la suite).
let tuilesAjoutees = 0;
async function tuile(url) {
  const enCache = await caches.match(url);
  if (enCache) return enCache;
  const res = await fetch(url, { mode: 'cors', signal: AbortSignal.timeout(DELAI_TUILE) });
  if (res.ok) {
    // rangée en arrière-plan : la page reçoit la tuile dès qu'elle arrive, sans attendre son enregistrement
    const copie = res.clone();
    caches
      .open(CACHE_TUILES)
      .then(async cache => {
        await cache.put(url, copie);
        // toutes les 50 tuiles, on retire les plus anciennes au-delà de MAX_TUILES
        if (++tuilesAjoutees % 50 === 0) {
          const cles = await cache.keys();
          for (let i = 0; i < cles.length - MAX_TUILES; i++) await cache.delete(cles[i]);
        }
      })
      .catch(() => {});
  }
  return res;
}

// Fichier du site : depuis le cache de cette version ; à défaut, depuis le réseau (et gardé).
// Hors réseau, une page demandée (navigation) reçoit l'accueil « ./ ».
async function fichierDuSite(req) {
  const cache = await caches.open(V);
  // sans la partie « ?… » : un lien de partage (?pt=…&n=…) ne laisse pas une copie de plus dans le cache
  const cle = new URL(req.url);
  cle.search = '';
  const enCache = await cache.match(cle.href);
  if (enCache) return enCache;
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(cle.href, res.clone()).catch(() => {}); // place pleine : pas de copie, sans bruit
    return res;
  } catch {
    return req.mode === 'navigate' ? cache.match('./') : Response.error();
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.url.startsWith(TUILES_IGN)) {
    if (req.cache === 'no-store') return; // téléchargement « Carte détaillée hors ligne » : voir plus haut
    e.respondWith(tuile(req.url).catch(() => new Response('', { status: 504 })));
    return;
  }
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.endsWith('/sw.js')) return;
  e.respondWith(fichierDuSite(req));
});
