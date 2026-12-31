// @ts-check
/*
 * Nouveautés de l'appli, la plus récente en premier : affichées dans Séjour › Nouveautés, et annoncées une fois
 * sur chaque téléphone après une mise à jour (js/appli/nouveautes.js).
 *
 * À compléter à chaque changement visible pour les utilisateurs, avant de l'envoyer sur main (voir
 * docs/developpement.md) : écrire pour le groupe, pas pour un développeur (« la météo se charge plus vite »,
 * pas « une seule requête »). Plusieurs changements du même jour vont dans la même entrée.
 * Le test « nouveautes » (tests/donnees.test.mjs) vérifie les dates et l'ordre.
 */

/**
 * @typedef {object} Nouveaute
 * @property {string} jour date de publication, AAAA-MM-JJ
 * @property {string[]} points ce qui change, une phrase courte chacun
 */

/** @type {Nouveaute[]} */
export const NOUVEAUTES = [
  {
    jour: '2026-12-31',
    points: [
      'Bouton SOS sur tous les écrans, plus seulement sur la carte.',
      'Carte : V, B, R ou N après le nom des pistes, pour lire leur difficulté sans voir les couleurs.',
      'Étapes d’un trajet : toucher n’importe où sur la ligne ouvre la fiche. Les messages ne cachent plus les calques.',
      'Première ouverture : les trajets sont prêts bien plus tôt, et zoomer à deux doigts est plus fluide.',
      'Trajet : plan B pour chaque remontée qui fermerait, et minutes de marge avant la fermeture des liaisons.',
      'Trajet : choix « Sans longs plats » et « Le moins de ski possible » (redescendre en télécabine).',
      'Le plus proche › Manger : ouvert à votre arrivée ou non, retour à votre niveau, et heures calmes.',
      'Vos traces donnent l’attente relevée à chaque remontée, heure par heure.',
      'Planning : combien de jours l’autre station sert, pour choisir le forfait.',
      'Android : à 20 % de batterie, économie proposée ; à 10 %, rappel de l’heure de retour.',
      'SOS : signal lumineux et sonore pour se faire repérer, numéro de balise dans le SMS, fiche médicale.',
      'Itinéraire : « Proposer une boucle » d’une ou deux heures par une piste pas encore faite, et trajets gardés.',
      'Itinéraire : deux préférences de plus, les pistes noires ou les pistes faciles.',
      'Météo : froid ressenti, direction du vent, versants abrités et neige des sept derniers jours.',
      'Chercher : pistes pas encore faites ou favorites, et tri par distance.',
      'Fiche d’une piste : durée à votre rythme et longs plats. Restaurant d’altitude : heures de soleil estimées.',
      'Rendez-vous : message « Je suis en retard » avec l’heure d’arrivée prévue.',
      'Sur Android, appui long sur l’icône pour ouvrir SOS.'
    ]
  },
  {
    jour: '2026-12-30',
    points: [
      'Aujourd’hui et SOS : le risque d’avalanche de Haute-Tarentaise, d’après Météo-France. Il concerne le hors-piste.',
      'Carnet : le détail de chaque journée enregistrée. Descentes, remontées prises, temps à skis, assis et à l’arrêt.',
      'Guidage à la voix : bouton « Voix » pendant le guidage. L’appli dit chaque étape, et prévient si vous sortez du trajet.',
      'Carnet : « Revoir la journée » rejoue votre trace sur la carte en une minute, avec l’heure, la vitesse et les pistes.',
      'Séjour › Infos pratiques : les webcams de Val d’Isère et de Tignes, pour voir le ciel et la neige avant de partir.',
      '« Prêt à partir ? » plus clair : l’avancement d’un coup d’œil, et chaque bouton à côté de ce qu’il règle.',
      'Nouveau, « Construire ma journée » : vos étapes, le déjeuner à l’heure voulue, le retour. L’appli calcule les heures et prévient si c’est juste.',
      'Votre prochaine étape s’affiche en haut d’Aujourd’hui, avec l’heure de départ et « Guider ». À l’arrivée, l’appli propose la suivante.',
      'Ma journée : « Meilleur ordre » range les étapes, « Repartir d’ici » la recale si vous êtes en retard, et un lien l’envoie à l’autre.',
      'L’iPhone a fermé l’appli en plein guidage ? Rouvrez-la : le guidage reprend où il en était (30 min au plus).',
      'Un lien reçu s’ouvre dans Safari ? Copiez le message, puis dans l’appli : Aujourd’hui › « Coller un lien reçu ».',
      'Aller à…, dans les options : plus de descente, moins de remontées ou pistes au soleil, au lieu du plus rapide.',
      '« Pas celle-ci » : évitez une piste ou une remontée depuis sa fiche ou depuis le trajet. Elle ne sert plus, jusqu’à ce que vous la remettiez.',
      'Guidage : après une coupure du GPS, l’arrivée est mieux reconnue ; hors du trajet, le nouveau garde votre préférence.',
      'Séjour › Réglages, « Mesurer mon rythme » : les durées suivent votre vitesse réelle, d’après vos traces. Rien ne quitte le téléphone.',
      'Remontées fermées : au pied des Merles, l’appli trouve la descente vers le Lac ; au Manchet, elle indique le chemin à pied.',
      'Carte, calque « Navettes et train violet » : touchez un arrêt pour voir les prochains départs et le dernier de la nuit.',
      'Le soir, « Créer le trajet retour » et l’itinéraire d’un rendez-vous partent tout de suite, en navette, au lieu du lendemain matin.',
      'Rendez-vous après 19 h : l’heure à laquelle partir tient compte des navettes du soir.',
      'En journée aussi, les navettes suivent les horaires des stations.',
      'À pied de Tignes 1800 aux Brévières : l’appli propose la télécabine, gratuite pour les piétons en journée.',
      'Avant 9 h, l’itinéraire propose de partir maintenant en navette, sans attendre l’ouverture des remontées.',
      'Aller à… compte la marche : pharmacie ou restaurant du village à pied, trajet jusqu’à l’arrêt de navette, derniers mètres après la piste.',
      'Remontées fermées et vous êtes encore en haut ? L’appli dit dans quel village descendre, ou d’ouvrir SOS si aucune piste n’y mène.',
      'Retour à skis plus juste : l’appli sait finir à pied depuis le bas d’une piste, par exemple des Lanches à Val Claret.',
      '« Dernière descente » ne propose plus de prendre une remontée fermée : elle dit si vous pouvez rentrer à skis directement.',
      'Guidage : « Vous êtes arrivé » s’affiche aussi quand le trajet finit par une remontée, et la distance restante y est juste.',
      'Un sommet ou un lieu loin des pistes n’est plus annoncé comme atteint : l’appli dit qu’elle ne connaît pas de chemin.',
      'Au village, plus d’alerte de retour inutile quand des navettes ramènent encore à la maison le soir.',
      'Plus fiable : une mise à jour mal reçue ne bloque plus l’appli, et une panne au démarrage s’affiche avec « Réessayer ».',
      'Batterie : l’écran se remet bien en veille après une trace et un guidage repris ensemble.',
      'Aller à… : la dernière arrivée proposée reste la bonne, même quand la liste des remontées change.',
      'Mémoire pleine ou réseau faible : l’appli dit ce qui manque, au lieu de rester bloquée ou d’annoncer que tout va bien.'
    ]
  },
  {
    jour: '2026-12-29',
    points: [
      'Trace GPS : en mode économie de batterie, les pistes descendues sont maintenant cochées à la fin, comme en mode normal.',
      'Guidage : près de l’arrivée, sortir du trajet n’affiche plus une distance absurde.',
      'Boussole : elle est juste aussi quand le téléphone est couché, et marche dans la vue 3D sur Android.',
      'Carte : les arrêts de navette portent le nom du village, et le train violet affiche ses horaires.',
      'Conseils du jour : plus justes par grand froid et par vent fort.',
      'Carte hors ligne : l’écran reste allumé pendant le téléchargement, qui affiche son avancée et s’arrête si le réseau est perdu.',
      'Rendez-vous : un lien déjà passé ne remplace plus celui qui est prévu.',
      'Pistes faites et favoris : si le téléphone refuse de les enregistrer, l’appli vous prévient au lieu de les perdre sans rien dire.',
      'Itinéraire après la fermeture des remontées : « Partir ce soir » propose d’abord les navettes et le train violet, avant le trajet du lendemain.',
      'Navettes du soir et de la nuit : l’itinéraire donne l’heure du prochain départ, et signale le dernier de la nuit. À vérifier à l’arrêt par temps de neige.'
    ]
  },
  {
    jour: '2026-12-28',
    points: [
      'Aujourd’hui : « Prêt à partir ? » s’affiche dès maintenant, pour installer l’appli, télécharger la carte et tester le GPS avant le départ.',
      'Carte : pharmacies, médecins, locations de skis et snowparks, avec leurs calques.',
      '« Le plus proche » et SOS indiquent aussi la pharmacie ou le médecin le plus proche.',
      'Séjour : chacun choisit ses dates, gardées seulement sur son téléphone. Si l’appli vous les demande, saisissez-les une fois.',
      'Chercher : « médecin », « resto », « toilettes », « télésiège » ou « piste noire » donnent maintenant un résultat, même avec une faute de frappe.',
      'Carte et recherche : magasins, boulangeries, distributeurs de billets, parkings, piscines, laveries et quelques défibrillateurs des villages.',
      'Chercher : « navette », « urgence », « météo » ou « sauvegarde » mènent à la bonne page de l’appli.',
      'Restaurants d’altitude : prix indicatif et bouton « Menu et prix » pour cinq d’entre eux ; Gigi laisse la place au Refuge de Solaise.',
      'Carte : le lieu choisi est entouré en orange.',
      'Trace GPS : « Écran noir » économise la batterie et ignore les appuis dans la poche. Maintenez le bouton pour rallumer, ou SOS.',
      'Écran noir : si le téléphone recharge l’appli dans la poche, la trace reprend et l’écran reste noir.',
      'Batterie : le suivi GPS, la trace, le guidage et l’alerte de retour demandent moins de travail au téléphone.',
      '3D : la piste touchée est de nouveau surlignée en orange sur le relief.'
    ]
  },
  {
    jour: '2026-12-24',
    points: [
      'SOS : le numéro des secours des pistes de Val d’Isère est ajouté, à côté de celui de Tignes.',
      'SOS : la position est demandée avec la meilleure précision, même après un arrêt prolongé.',
      'Carte : les messages ne recouvrent plus le bouton SOS.',
      'Séjour : au printemps, les heures de fermeture de chaque remontée peuvent être décalées (jusqu’à 1 h).'
    ]
  },
  {
    jour: '2026-12-23',
    points: [
      'Nouvelle présentation : barre de recherche sur la carte, gros bouton Itinéraire, SOS en bas à gauche.',
      'Le schéma, l’état des pistes et l’ajout d’un point sont maintenant dans « Calques ».',
      'Chercher : pastilles de couleur ; l’écran s’ouvre par la barre de recherche de la carte.',
      'Nouveaux calques « Itinéraires piétons » et « Ski de fond » : lac de Tignes, La Daille, Manchet, lac de l’Ouillette, pont Saint-Charles.',
      'Sauvegarde : si un import échoue, les traces GPS ne risquent plus d’être perdues en fermant l’appli.',
      'Quatre pistes du plan officiel de plus : Myrtilles, Buis, Bergerie, Stade Olympique ; Myrtilles passe de bleue à verte.',
      'Naturides : le même gris pointillé sur la carte, le plan schématique et la vue 3D.',
      'Vue 3D : « Grande Motte » n’est plus écrite deux fois.',
      'Piste Signal, au Fornet : c’est une noire, elle n’est plus affichée en bleu ni proposée dans un trajet facile.',
      'À pied : la télécabine de Tovière n’est plus proposée après 15 h 30, dernier accès des piétons.',
      'Téléskis du Signal : fermeture à 16 h 15 ; télésiège Bellevarde : 16 h 30.',
      'Couleurs corrigées : Pitots est verte, la Traversée du Rogoney est bleue.',
      '« État des pistes » : les pistes de la Grande Motte ne restent plus affichées ouvertes après la fermeture.'
    ]
  },
  {
    jour: '2026-12-22',
    points: [
      'Horaires de fermeture à Val d’Isère : remontée par remontée, d’après la page officielle du 23 décembre.',
      'Horaires de fermeture : Tovière à 16 h 30, Marais à 16 h 15, Col des Vés à 15 h 45, liaisons Tignes ↔ Val d’Isère à 16 h 30.',
      'Plan schématique : les boutons + et − ne font plus d’erreur pendant le premier chargement du plan.',
      'Pied de page : le lien vers les tickets GitHub est retiré ; le texte de contact est supprimé avec lui.',
      'Séjour et fiches : les boutons « Préparer cette journée » et « + Ma journée », devenus sans effet, sont retirés.',
      'Itinéraire depuis « Ma position » : il marche maintenant partout dans Val Claret.',
      'Téléphone couché : SOS et les boutons de la carte ne passent plus sous l’encoche.',
      'Vue 3D : les noms des sommets ne s’affichent plus en double.',
      'Sauvegarde : les derniers points GPS d’une journée interrompue ne sont plus oubliés.',
      'Carte : elle suit mieux les doigts, pour glisser comme pour zoomer.',
      'Mises à jour plus légères : seuls les fichiers qui ont changé sont téléchargés.',
      'iPhone : l’en-tête n’est plus flou et le vide sous les onglets disparaît.',
      'Carte vue de loin : noms des villages toujours lisibles, le fond se prolonge sans bande vide.',
      'Carte et vue 3D : un bouton « État des pistes » grise les pistes sans remontée ouverte, à l’heure de votre choix.',
      'Itinéraire : « Maintenant » met l’heure actuelle, même le soir, et ne chevauche plus l’heure de départ.',
      'Plan schématique : « État des pistes » ne grise plus tout le domaine en pleine journée.',
      'Aujourd’hui : la partie « Où skier » est retirée ; le soleil et les ombres s’ouvrent depuis « Calques », sur la carte.'
    ]
  },
  {
    jour: '2026-12-21',
    points: [
      'Trajet sur la carte : le bandeau orange prend beaucoup moins de place.',
      'Restaurants : un bouton pour appeler, un pour le site et un pour les avis ; le type de cuisine est en français.',
      'Plan schématique : les boutons se lisent aussi en mode sombre.',
      'SOS : l’âge de la dernière position avance tout seul, à l’écran et dans le SMS.',
      'Rentrer à la maison : l’âge de la position est affiché, et une position trop ancienne n’est plus utilisée.',
      'Itinéraire : le trajet à skis choisi reste affiché quand les remontées ou les options changent.',
      'Messages : la croix pour fermer est plus grande et bien visible.',
      'SOS : la position et le SMS se mettent à jour tout seuls dès que le GPS devient plus précis.',
      'Rentrer à la maison : « Créer le trajet retour » marche aussi quand le GPS est perdu, depuis la dernière position connue.',
      'Traces GPS : une journée supprimée par erreur se récupère avec « Annuler », et la fin d’une trace ne se perd plus si la mémoire est pleine.',
      'iPhone : le message « Un problème est survenu » n’apparaît plus sans raison.',
      'Restaurants : « ouvert » ou « fermé » suit l’heure de la station, même si le téléphone est réglé sur un autre fuseau.',
      'Barre du bas : un onglet « Chercher » (loupe) s’ajoute à Carte, Aujourd’hui et Séjour ; chaque onglet a son icône.',
      'Restaurants : les horaires s’affichent en français (« lun.–ven. 12:00-13:30 ») avec « ouvert jusqu’à… » ou « fermé en ce moment ».',
      'Séjour, Mes données : « Partager ma sauvegarde » ouvre la feuille de partage (messagerie, e-mail, Fichiers) sans télécharger de fichier.',
      'Restaurants : une zone « Mes notes » dans la fiche garde votre avis sur ce téléphone ; elle part dans la sauvegarde.',
      'En-tête : sur téléphone, le titre des stations a toute la largeur (le sous-titre des altitudes reste sur grand écran).',
      'Titres : les cartes d’Aujourd’hui et de Séjour ont la même taille de titre ; la fiche d’une piste a le sien.'
    ]
  },
  {
    jour: '2026-12-20',
    points: [
      'Séjour : le planning se replie en tapant sur son titre.',
      'Séjour : carnet, mes lieux, infos pratiques, réglages et données se replient comme le planning ; les boutons du haut ouvrent la section choisie.',
      'Séjour : tous les menus sont fermés à l’ouverture, avec des titres et une flèche plus lisibles.',
      'Carte : boutons « Itinéraire » (ouvre le calcul d’un trajet) et « Trace » (enregistre la trace GPS), en bas à gauche.',
      'Carte : calque « Navettes et train violet » (décoché par défaut) : les liaisons tracées le long des routes.',
      'Plan schématique : bouton « État des pistes » : à l’heure choisie, les pistes sans remontée ouverte sont grisées (estimation).',
      'Plan schématique : le déplacement et le pincement pour zoomer répondent mieux au doigt.',
      'Séjour : la liste d’affaires est retirée, et la mise en page est plus serrée (les cases ne débordent plus).',
      'Aujourd’hui : « Où skier » ne montre plus la liste des meilleures pistes, seulement l’heure et la carte.',
      'Aujourd’hui : le matin, « Rentrer à la maison » est une carte à part, entre « Itinéraire » et la météo.',
      'Aujourd’hui : la carte « Sauvegarder ma journée » ne s’affiche plus ; l’export reste dans Séjour, Sauvegarde.',
      'Séjour : les réglages de rythme, remontées et alertes se replient ; la maison et les dates restent visibles.',
      'Séjour : la carte « Enregistrer ma journée au GPS » est retirée ; l’enregistrement se lance avec le bouton « Trace » de la carte.',
      'Séjour : le carnet montre les deux derniers jours, les autres se déplient en « Jours précédents ».'
    ]
  },
  {
    jour: '2026-12-19',
    points: [
      'Carte : le menu « Affichage » disparaît ; Schéma et 3D sont des boutons à côté du GPS.',
      'Carte : la carte peut tourner avec deux doigts, ou suivre la boussole du téléphone (bouton « Boussole »).',
      'Calques : textes plus petits, la liste tient sur un écran d’iPhone sans défiler.',
      'Schéma : le fond n’est plus blanc, les pistes ont un contour et le relief se lit d’un coup d’œil.',
      'Schéma : vue en relief peinte, comme le plan des pistes, avec forêts, eau, routes, neige, sommets et légende.',
      'Messages : un seul à la fois, en haut ; l’état de la carte hors ligne s’affiche dans l’en-tête, sans couvrir l’écran.',
      'SOS : les consignes « Que faire en cas d’accident » passent avant la position à donner.',
      'Fiche de piste : « Y aller » est le bouton principal, pleine largeur ; les autres actions sont en dessous.',
      'Aujourd’hui : l’installation de la carte se trouve dans Séjour, « Réglages ».',
      'Où skier : les 5 meilleures pistes se déplient sur demande, rien n’est ouvert par défaut.',
      'Séjour : les barres de progression n’apparaissent qu’à partir de la première piste faite.',
      'Aujourd’hui : la dernière carte ne reste plus cachée sous la barre du bas ni sous les messages.',
      'Aujourd’hui : « Aller à… », « Où skier » et « Rentrer à la maison » ne forment plus qu’une carte, « Itinéraire ».',
      '« Ma journée » se trouve maintenant dans Séjour, après le planning.',
      'Carte : le schéma, la 3D et le zoom sont dans le bouton « Vue ».',
      'Séjour : sans encore de journée de ski, une phrase explique où apparaîtront vos chiffres.',
      'Séjour : les rubriques portent le même nom que leur titre (« Mes lieux », « Infos pratiques »).',
      'Chercher : les filtres « Toilettes », « Manger »… ont la couleur et la lettre de leur point sur la carte.',
      'Séjour : trois parties claires, « Maintenant », « Souvenirs », « Lieux et réglages ».',
      'Sur la carte, le message du bas ne couvre plus les commandes de droite.',
      'Aujourd’hui : un seul bouton plein par carte ; les autres sont en contour.',
      'Rentrer à la maison : un seul bouton, « Créer le trajet retour », part de votre dernière position connue.',
      'Aujourd’hui : le plan soleil de la journée est retiré, « Maintenant » ne se chevauche plus avec l’heure.',
      'Carte : le menu « Vue » ne garde que Schéma et 3D.',
      'Heure de retour plus sûre : côté Tignes, chaque remontée a sa propre heure de fermeture (Tovière 15:30), même sans réseau.',
      'Retour en navette : il n’est plus annoncé comme un retour à skis sans heure limite quand la fermeture est réglée à 16:30 ou plus tôt.',
      'SOS : si le GPS ne capte plus, votre dernière position connue reste affichée, avec son âge, et part dans le SMS.',
      'Suivi GPS : la carte ne se redessine plus à chaque position reçue, et la trace s’écrit moins souvent : moins de batterie.',
      'Carte hors ligne : un fond ou une tuile qui ne répond pas ne bloque plus la mise à jour de l’appli.',
      'Heure de retour : elle continue à être calculée et à alerter quand le GPS ne capte plus, depuis la dernière position connue.',
      'Vent fort : l’alerte de retour reste rouge une fois passée l’heure prudente.',
      'Sans réseau, la prévision de vent du matin compte encore l’après-midi ; son âge est affiché.',
      'GPS trop imprécis ou perdu : le guidage et l’heure de retour le disent, au lieu de calculer depuis un mauvais endroit.',
      'Guidage : l’écran reste allumé.',
      'SOS loin du domaine : le message ne cite plus de piste ni de remontée, seulement votre position.',
      'Aucun retour possible à votre niveau : la carte vous prévient.',
      'Le soir, un trajet pour demain matin ne tient plus compte des remontées fermées pour la nuit.',
      'Mises à jour plus légères, sans perdre la carte hors ligne sur un réseau faible, et jamais pendant un SOS.'
    ]
  },
  {
    jour: '2026-12-18',
    points: [
      'Grand Huit, Grand Pré, Datcha et Aiguille Percée sont des télésièges lents : leur montée compte 3 à 4 min de plus, dans les trajets et l’heure limite de retour.',
      'Piste Rosset : bleue, et non verte.',
      'Aller à… : départ, arrivée, calculer ; mode, niveau et heure sont rangés dans « Options ». La loupe trouve un lieu par son nom.',
      'Changer l’arrivée, l’heure ou le niveau met à jour le trajet affiché.',
      'Chercher : groupes repliés, restaurants et vos points dans la liste, et une issue quand rien n’est trouvé.',
      'Les messages restent le temps d’être lus et se ferment avec ✕ ; un chargement raté se relance avec « Réessayer ».',
      'Boutons plus grands, textes mieux contrastés (surtout sur l’écran SOS), carte utilisable au clavier.',
      'Côté Tignes, les trajets et l’heure limite de retour évitent les remontées fermées (état relevé toutes les 20 min).',
      'Val d’Isère : pas encore d’état en direct, les heures habituelles restent utilisées.',
      'Fiche d’une remontée : « Je la vois fermée » pour la signaler vous-même (gardé sur ce téléphone jusqu’au soir), avec Annuler.',
      'Sur la carte et le plan, une remontée fermée est en pointillés gris avec ⛔ ; la pastille « Remontées » de l’en-tête dit de quand date l’état.',
      'Vent fort prévu : 💨 sur les liaisons, carte « Liaisons et vent » et deuxième heure limite « si les liaisons ferment ».',
      'Guidage : si une remontée du trajet ferme, bande rouge avec « Nouveau trajet ».',
      'Réglages : « État des remontées en direct » et « Alerte vent » (activés par défaut).'
    ]
  },
  {
    jour: '2026-12-17',
    points: [
      'Aller à… : mode Ski, Ski de fond ou À pied. Sans skis, le trajet évite les pistes et ne prend que les remontées ouvertes aux piétons ou au fond.',
      'Fiche d’une remontée : accès piétons et ski de fond, « accès libre » ou « forfait piéton ».',
      'À pied : le sentier du haut du Vallon au pied du glacier du Pisaillas, retour par le télésiège Céma.',
      'Séjour › Nouveautés : la liste des changements de l’appli, annoncée après chaque mise à jour.',
      'Premier lancement : la progression du téléchargement de la carte hors ligne s’affiche.',
      'Traces GPS et météo rangées à part : plus de place pour vos pistes faites et vos points.',
      'Météo chargée en une seule fois, plus rapide avec un réseau faible.',
      'Mise à jour de l’appli plus fiable quand le réseau de montagne est lent.',
      'Vue 3D mise à jour (version récente de three.js).',
      'L’appli est testée automatiquement avec le moteur de Safari, celui des iPhone.',
      'Carte des pistes nettoyée : bouts de piste isolés et doublons retirés, morceaux sans nom rattachés à leur piste.',
      'Noires, naturides et hors-piste séparés : un calque, une couleur et une consigne de sécurité chacun.',
      'Chercher : un menu pour ne voir qu’une couleur de piste ou un type de remontée.',
      'Météo de demain : la date de la prévision et le bouton Actualiser s’affichent correctement.',
      'Haut du Fornet et du Manchet Express : petits bouts de piste rattachés à Pyramides, Arcelle et Madeleine.',
      'Nouveau bouton « Plan » sur la carte : un plan des pistes dessiné façon plan de la station, villages en bas et glaciers en haut.'
    ]
  },
  {
    jour: '2026-12-16',
    points: [
      'Survol 3D de l’itinéraire de la journée, en vitesse ×1, ×2 ou ×4.',
      'Navettes tracées le long des routes, et option « sans navette ».',
      'Mode essai : l’appli se croit pendant le séjour, pour la découvrir avant de partir.',
      '« Prêt à partir ? » la semaine avant le séjour ; rappel de sauvegarde.',
      'L’alerte de retour reste affichée jusqu’à « J’ai vu ».',
      'Écrans Carte, Aujourd’hui et Séjour simplifiés, sans doublons.',
      'L’heure de départ d’un trajet suit l’heure quand l’appli reste ouverte.',
      'Restaurants : lien vers les avis.',
      'Mise à jour de l’appli plus sûre : jamais au milieu d’un guidage GPS.'
    ]
  },
  {
    jour: '2026-12-15',
    points: [
      'Écran Aujourd’hui, et mise en page pour iPad et ordinateur.',
      'Rendez-vous à deux par lien, et météo de demain.',
      'Résumé du séjour en image à partager.',
      'Sauvegarde : exporter et importer ses données.',
      '« Le plus proche », dernière descente idéale, mode gants, planning de la semaine.',
      'Bouton « Version » en bas de Séjour pour chercher une mise à jour.'
    ]
  }
];
