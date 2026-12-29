// @ts-check
/*
 * Navettes gratuites le soir et la nuit (après 19 h), fichier écrit par tools/navettes.py : ne pas modifier à la main.
 * Source : horaires GTFS des stations (transport.data.gouv.fr, Licence Ouverte 2.0), voir docs/donnees.md.
 * Départs en minutes depuis minuit du jour de service : 1470 = 0 h 30 dans la nuit qui suit.
 */
/** continu : service sans horaire jusqu'à cette heure ; incomplet : l'affiche montre des départs plus tardifs.
 * @typedef {{ de: string, a: string, ligne: string, duree: number, semaine: number[], weekend?: number[], continu?: number, incomplet?: boolean }} LiaisonNuit */
/** jours où ces horaires valent */
export const NUIT_VALABLE = { du: '2026-12-29', au: '2027-04-09' };
/** @type {LiaisonNuit[]} */
export const NAVETTES_NUIT = [
  {
    de: 'Tufs',
    a: 'Tovière',
    ligne: '2100',
    duree: 10,
    semaine: [
      1230, 1245, 1275, 1290, 1305, 1335, 1350, 1365, 1380, 1395, 1410, 1425, 1440, 1470, 1485, 1500, 1530, 1545, 1560,
      1605, 1635, 1665, 1695, 1755, 1785
    ],
    weekend: [1230, 1245, 1275, 1290, 1305, 1335, 1365, 1395, 1425, 1485, 1545, 1605, 1635, 1665, 1695, 1755, 1785],
    continu: 1230
  },
  {
    de: 'Tovière',
    a: 'Tufs',
    ligne: '2100',
    duree: 10,
    semaine: [
      1265, 1280, 1295, 1325, 1340, 1355, 1370, 1385, 1400, 1415, 1430, 1445, 1460, 1480, 1490, 1520, 1535, 1550, 1600,
      1625, 1655, 1685, 1750, 1775
    ],
    weekend: [1265, 1280, 1295, 1325, 1355, 1385, 1415, 1445, 1480, 1535, 1600, 1625, 1655, 1685, 1750, 1775],
    continu: 1230
  },
  {
    de: 'Tovière',
    a: 'TSD6 Chaudannes',
    ligne: '2100',
    duree: 5,
    semaine: [
      1240, 1255, 1285, 1300, 1315, 1345, 1360, 1375, 1390, 1405, 1420, 1435, 1450, 1480, 1495, 1510, 1540, 1555, 1570,
      1615, 1645, 1675, 1705, 1765, 1795
    ],
    weekend: [1240, 1255, 1285, 1300, 1315, 1345, 1375, 1405, 1435, 1495, 1555, 1615, 1645, 1675, 1705, 1765, 1795],
    continu: 1230
  },
  {
    de: 'TSD6 Chaudannes',
    a: 'Tovière',
    ligne: '2100',
    duree: 5,
    semaine: [
      1260, 1275, 1290, 1320, 1335, 1350, 1365, 1380, 1395, 1410, 1425, 1440, 1455, 1475, 1485, 1515, 1530, 1545, 1595,
      1620, 1650, 1680, 1745, 1770
    ],
    weekend: [1260, 1275, 1290, 1320, 1350, 1380, 1410, 1440, 1475, 1530, 1595, 1620, 1650, 1680, 1745, 1770],
    continu: 1230
  },
  {
    de: 'Tovière',
    a: 'TCD10 des Boisses',
    ligne: '1800',
    duree: 15,
    semaine: [1140, 1155, 1170, 1185, 1230, 1275, 1320, 1395, 1440, 1560],
    weekend: [1140, 1170, 1230, 1275, 1320, 1395, 1440, 1560]
  },
  {
    de: 'TCD10 des Boisses',
    a: 'Tovière',
    ligne: '1800',
    duree: 15,
    semaine: [1140, 1155, 1170, 1185, 1245, 1260],
    weekend: [1155, 1185, 1245, 1260],
    incomplet: true
  },
  {
    de: 'TCD10 des Boisses',
    a: 'TCD8 des Brévières',
    ligne: '1550',
    duree: 15,
    semaine: [1155, 1230, 1290, 1320, 1350, 1410, 1440]
  },
  {
    de: 'TCD8 des Brévières',
    a: 'TCD10 des Boisses',
    ligne: '1550',
    duree: 15,
    semaine: [1140, 1215, 1245, 1305, 1335, 1365, 1425]
  },
  {
    de: 'Daille',
    a: 'Olympique',
    ligne: 'RT',
    duree: 10,
    semaine: [
      1150, 1170, 1190, 1210, 1230, 1250, 1270, 1290, 1310, 1330, 1350, 1370, 1390, 1410, 1430, 1450, 1470, 1490, 1510,
      1530, 1550, 1570, 1590
    ]
  },
  {
    de: 'Olympique',
    a: 'Fornet',
    ligne: 'RT',
    duree: 10,
    semaine: [
      1140, 1160, 1180, 1200, 1220, 1240, 1260, 1280, 1300, 1320, 1340, 1360, 1380, 1400, 1420, 1440, 1460, 1480, 1500,
      1520, 1540, 1560, 1580, 1600
    ]
  },
  {
    de: 'Daille',
    a: 'Fornet',
    ligne: 'RT',
    duree: 20,
    semaine: [
      1150, 1170, 1190, 1210, 1230, 1250, 1270, 1290, 1310, 1330, 1350, 1370, 1390, 1410, 1430, 1450, 1470, 1490, 1510,
      1530, 1550, 1570, 1590
    ]
  },
  {
    de: 'Fornet',
    a: 'Olympique',
    ligne: 'RD',
    duree: 12,
    semaine: [
      1145, 1155, 1165, 1190, 1210, 1230, 1250, 1270, 1290, 1310, 1330, 1350, 1370, 1390, 1410, 1430, 1450, 1470, 1490,
      1510, 1530, 1550, 1570, 1590
    ]
  },
  {
    de: 'Olympique',
    a: 'Daille',
    ligne: 'RD',
    duree: 8,
    semaine: [
      1147, 1157, 1167, 1177, 1202, 1222, 1242, 1262, 1282, 1302, 1322, 1342, 1362, 1382, 1402, 1422, 1442, 1462, 1482,
      1502, 1522, 1542, 1562, 1582, 1602
    ]
  },
  {
    de: 'Fornet',
    a: 'Daille',
    ligne: 'RD',
    duree: 20,
    semaine: [
      1145, 1155, 1165, 1190, 1210, 1230, 1250, 1270, 1290, 1310, 1330, 1350, 1370, 1390, 1410, 1430, 1450, 1470, 1490,
      1510, 1530, 1550, 1570, 1590
    ]
  }
];
