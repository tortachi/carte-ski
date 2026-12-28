// @ts-check
/*
 * Itinéraires piétons et pistes de ski de fond, dessinés sur la carte, le plan schématique et la vue 3D. À part des
 * pistes de ski (data.json) : ni carnet, ni calcul de trajet, ni état des pistes. Seulement des tracés
 * d'OpenStreetMap, choisis d'après les plans des stations, jamais un dessin au jugé ; ce qui manque est listé dans docs/donnees.md.
 */

/**
 * @typedef {object} Chemin
 * @property {string} id commence par « c: »
 * @property {string} n nom
 * @property {'pied' | 'fond'} t sorte : piétons ou ski de fond (même mot que le calque)
 * @property {string} nt ce qu'il faut savoir avant d'y aller
 * @property {number[][]} s tronçons [x, y, x, y…], en unités de carte (10 m)
 */

/** @type {Record<string, string>} */
export const NOM_CHEMIN = { pied: 'Itinéraire piéton', fond: 'Ski de fond' };

/** @type {Chemin[]} */
export const CHEMINS = [
  {
    id: 'c:lac-tignes',
    n: 'Lac de Tignes',
    t: 'pied',
    nt: 'Pistes damées sur le lac gelé et autour. À suivre seulement si elles sont balisées et ouvertes : jamais sur la glace en dehors.',
    // prettier-ignore
    s: [
      [425.2, 696.1, 431.3, 700.7, 432.7, 703.9, 432, 729.4],
      [407.5, 740.5, 438.6, 695.3],
      [408.3, 739.3, 403.7, 736.5, 391.9, 732, 389.2, 729.7, 387.4, 727.6, 386.6, 724.9, 386.4, 722.9, 387.5,
       719.3, 388.7, 717.8, 390.5, 716.9, 397.7, 715.2, 399.5, 714.1, 400.8, 712.8, 402.8, 709, 404.9, 706.2,
       406.9, 704.4, 409.9, 702.5, 416, 700.4, 437.5, 697]
    ]
  },
  {
    id: 'c:sources',
    n: 'Chemin des Sources (S1)',
    t: 'pied',
    nt: 'De La Daille au bas du village, le long du torrent. Départ à la gare routière de La Daille (Funival), navette rouge.',
    // prettier-ignore
    s: [
      [891.6, 770.7, 891.5, 773.3, 893.9, 780.9, 894.9, 782.6, 897.5, 785.5, 905.3, 803, 905.6, 808.6, 909.7,
       813.7, 913.9, 816.2, 914.5, 818.1, 915.1, 823.7, 915.9, 826.2, 917.2, 827.9, 917.6, 830.4, 916.5,
       833.2, 916.7, 834.7, 917.5, 836.9, 920.5, 839.8, 922.4, 844.4, 923.8, 844.9, 924.7, 845.7, 925.9,
       847.6, 926.5, 849.8, 929.7, 852.9, 930.3, 853, 931.7, 852.2, 936.3, 851.1, 936.9, 849.6, 937.6, 849,
       946, 851.5]
    ]
  },
  {
    id: 'c:manchet',
    n: 'Le Manchet (S4)',
    t: 'pied',
    nt: 'Toute la vallée du Manchet, jusqu’aux dernières maisons. Départ à l’arrêt Le Manchet, navette jaune.',
    // prettier-ignore
    s: [
      [973.9, 1022.5, 974.1, 1028.5, 973.5, 1030.7, 968.2, 1035.7, 967.5, 1037.4, 966.3, 1050.5, 965.2,
       1056.8, 961.8, 1071.7, 959.6, 1078.5, 958.2, 1079.9, 958.3, 1086.2, 958.7, 1088.9, 959.6, 1091.3,
       959.6, 1093.7, 960.4, 1096.3, 960.3, 1097.5, 961.4, 1101.2, 963.2, 1103.2, 963.4, 1104.4, 962, 1114.9,
       961.8, 1122.9, 963.1, 1127.1, 964.1, 1127.6, 964.2, 1130.8, 965.8, 1131.9, 966.9, 1134.4, 964.4,
       1145.6, 961.5, 1153.8, 959.4, 1162.8, 958, 1167, 957.7, 1173.9, 956.6, 1182.9, 956.8, 1196.2, 956,
       1203.6, 957.5, 1209.4, 957.6, 1212, 958.9, 1215.8, 958.4, 1217.5, 956.7, 1220, 957, 1224.4, 956.5,
       1226.8, 957.2, 1227.6, 956.4, 1230.2]
    ]
  },
  {
    id: 'c:tour-manchet',
    n: 'Tour du Manchet (S5)',
    t: 'pied',
    nt: 'Rive est du torrent, à l’écart des skieurs. Pour faire la boucle, revenir par le sentier S4.',
    // prettier-ignore
    s: [
      [982.7, 1011.8, 983.9, 1011.4, 984.9, 1011.6, 987.2, 1013.5, 988.8, 1015.6, 988.3, 1017.5, 988.2,
       1020.4, 987.1, 1022.9, 985.6, 1028.4, 985.2, 1034.1, 984.4, 1038.4, 984.3, 1043.4, 985.8, 1049.1,
       985.5, 1050.5, 985.7, 1052.9, 983.7, 1056.3, 982.1, 1063.6, 981.7, 1068.7, 982.1, 1078.6, 981.8,
       1083.5, 979.9, 1093, 972.7, 1107.1, 970.5, 1115.6, 969.8, 1120.4, 969.1, 1121.3, 969.5, 1122, 967,
       1131.2, 965.8, 1131.9]
    ]
  },
  {
    id: 'c:lac-ouillette',
    n: 'Lac de l’Ouillette (S6)',
    t: 'pied',
    nt: 'Descente depuis la télécabine de Solaise, puis tour du lac au plus près de la rive. Forfait piéton nécessaire.',
    // prettier-ignore
    s: [
      [1133.4, 1113.1, 1131.5, 1120.4, 1130, 1124.2, 1128.9, 1126.2, 1126.3, 1128.9, 1120, 1127, 1118, 1127.1,
       1113.7, 1130, 1110.7, 1130.6, 1108.5, 1134.7, 1106.4, 1135.7, 1103.9, 1135.7, 1100.6, 1134, 1089.7,
       1125.1, 1088.8, 1123.1, 1088.5, 1119.5, 1090.3, 1116, 1095.2, 1115.4, 1106.6, 1117, 1109.9, 1115.4,
       1116.6, 1114.9, 1125.3, 1112.6, 1128.7, 1113.2, 1133.4, 1113.1],
      [1122.2, 1089.6, 1122.2, 1095.9, 1122.7, 1097.7, 1124.6, 1101.3, 1122.4, 1107, 1129.5, 1110, 1134,
       1110.5, 1134.7, 1112.1]
    ]
  },
  {
    id: 'c:pont-st-charles',
    n: 'Pont Saint-Charles (S8)',
    t: 'pied',
    nt: 'Du Fornet au pont par la route du col de l’Iseran, enneigée. Fin du chemin au pont : la suite est interdite aux piétons.',
    // prettier-ignore
    s: [
      [1259.4, 883.9, 1260.8, 883.6, 1263.6, 881.6, 1271.6, 878.9, 1306.2, 860.2, 1323.6, 855.8, 1326.1,
       855.6, 1327.2, 855.9, 1337, 860.1, 1343.2, 859.6, 1347.5, 861.9, 1348.5, 862.8, 1349.3, 864, 1350.7,
       869.3, 1352.3, 870.7, 1355.2, 872.9, 1359.5, 873.2, 1361.6, 872.6, 1381.9, 862, 1384.3, 861.3, 1392.5,
       860.4, 1395, 859.7, 1419.3, 846.2, 1431.7, 837.8, 1434.1, 836.6, 1443.8, 833.8, 1455, 834.5, 1456, 835,
       1457.4, 836.6, 1457.6, 839.8]
    ]
  },
  {
    id: 'c:fond-manchet',
    n: 'Vallée du Manchet',
    t: 'fond',
    nt: 'Une partie du parcours seulement : les boucles exactes de la station ne sont pas dans OpenStreetMap. Suivez le balisage sur place.',
    // prettier-ignore
    s: [
      [969.7, 1117, 968.2, 1113.8, 967.9, 1112.1, 971.9, 1103.1, 972.7, 1096.7, 972.1, 1094, 971, 1091.8,
       970.2, 1088.1, 970.9, 1086.6, 972.3, 1086.8, 973.2, 1089, 973.4, 1092.1, 973.9, 1093.6, 974.6, 1093.3,
       975.3, 1091, 974.4, 1087.1, 977.1, 1075.5, 977.4, 1070, 976.6, 1067.6, 973.4, 1066.1, 970.4, 1063.9,
       968.5, 1059.3, 967.4, 1054.8, 968.9, 1046, 968.6, 1038.3, 969, 1036, 972.2, 1032.3, 972.9, 1029.4,
       973.6, 1022.3]
    ]
  },
  {
    id: 'c:fond-ouillette',
    n: 'Petite boucle de l’Ouillette',
    t: 'fond',
    nt: 'Autour du lac, un peu plus au large que le sentier piéton. Accès par la télécabine de Solaise.',
    // prettier-ignore
    s: [
      [1134.9, 1112.8, 1134, 1110.5, 1129.5, 1110, 1126.1, 1108.6, 1124, 1108.2, 1121.1, 1109.2, 1119.5,
       1108.6, 1115.5, 1108.8, 1111.7, 1110.7, 1108.9, 1111.5, 1103.8, 1111.5, 1101.6, 1111.1, 1090.5, 1112.3,
       1088.7, 1114.2, 1086.8, 1118.8, 1087.1, 1123.8, 1088.6, 1125.7, 1091.6, 1131.3, 1093.9, 1133.9, 1098.9,
       1136.8, 1100.7, 1138.8, 1103.3, 1140.4, 1105.9, 1141.7, 1106.6, 1141.6, 1113.3, 1140.1, 1115.2, 1137.5,
       1116.2, 1135, 1118.8, 1135.4, 1122, 1131.1, 1124, 1129.3, 1126.3, 1128.9, 1128.9, 1126.2, 1131.5,
       1120.4, 1133.4, 1113.1]
    ]
  }
];

/**
 * Longueur d'un itinéraire, en mètres (tous ses tronçons).
 * @param {Chemin} c
 */
export const longueurChemin = c =>
  Math.round(
    c.s.reduce((total, s) => {
      for (let i = 2; i < s.length; i += 2) total += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
      return total;
    }, 0) * 10
  );
