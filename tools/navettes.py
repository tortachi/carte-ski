"""Horaires des navettes gratuites : écrit js/base/horaires-navettes.js à partir des fichiers GTFS des stations.

Usage : python3 -I tools/navettes.py tignes.zip valdisere.zip > js/base/horaires-navettes.js && npm run format
Source, licence et règles : docs/donnees.md, « Horaires des navettes ». À refaire chaque saison.
"""

import collections
import csv
import io
import json
import sys
import zipfile

SEMAINE, WEEKEND = ("20270316", "tuesday"), ("20270320", "saturday")
# (arrêts de l'appli) -> fichier, ligne, arrêt de départ, arrêt d'arrivée dans le GTFS
LIAISONS = [
    ("Tufs", "Tovière", 0, "2100", "Grande Motte (12)", "Tovière (1)"),
    ("Tovière", "Tufs", 0, "2100", "Gare Routière", "Grande Motte (12)"),
    ("Tovière", "TSD6 Chaudannes", 0, "2100", "Tovière (1)", "Le Lavachet (4)"),
    ("TSD6 Chaudannes", "Tovière", 0, "2100", "Le Lavachet (4)", "Gare Routière"),
    ("Tovière", "TCD10 des Boisses", 0, "1800", "Gare Routière", "Tignes 1800 (B2)"),
    ("TCD10 des Boisses", "Tovière", 0, "1800", "Tignes 1800 (B2)", "Gare Routière"),
    ("TCD10 des Boisses", "TCD8 des Brévières", 0, "1550", "Tignes 1800 (B2)", "Ascenseur des Brévières"),
    ("TCD8 des Brévières", "TCD10 des Boisses", 0, "1550", "Ascenseur des Brévières", "Tignes 1800 (B2)"),
    ("Daille", "Olympique", 1, "RT", "Daille n°1", "Rond-Point des Pistes n°8"),
    ("Olympique", "Fornet", 1, "RT", "Rond-Point des Pistes n°8", "Téléphérique du Fornet n°14"),
    ("Daille", "Fornet", 1, "RT", "Daille n°1", "Téléphérique du Fornet n°14"),
    ("Fornet", "Olympique", 1, "RD", "Téléphérique du Fornet n°14", "Rond-Point des Pistes n°19"),
    ("Olympique", "Daille", 1, "RD", "Rond-Point des Pistes n°19", "Daille n°1"),
    ("Fornet", "Daille", 1, "RD", "Téléphérique du Fornet n°14", "Daille n°1"),
]
# Départs du fichier absents des affiches de Tignes (hiver 2026-2027) : pas annoncés, dans le doute
ECARTES = {
    ("Tovière", "TCD10 des Boisses"): ["20:00", "20:15", "20:45"],
    ("TCD10 des Boisses", "Tovière"): ["12:00", "20:15", "20:30"],
    ("TCD10 des Boisses", "TCD8 des Brévières"): ["23:00"],
}
# Service continu (affiches des lignes 2100 et 1800), de telle à telle heure : le fichier ne donne alors aucun départ
CONTINU = {
    "2100": ("8:30", "20:30"),
    ("Tovière", "TCD10 des Boisses"): ("15:00", "18:00"),
    ("TCD10 des Boisses", "Tovière"): ("14:45", "17:45"),
}
# Affiche avec des départs plus tardifs que le fichier : ne pas dire « la dernière »
INCOMPLETES = {("TCD10 des Boisses", "Tovière")}


def minutes(h):
    a, b = h.split(":")[:2]
    return int(a) * 60 + int(b)


def lire(chemin):
    z = zipfile.ZipFile(chemin)
    table = lambda n: list(csv.DictReader(io.TextIOWrapper(z.open(n), "utf-8-sig")))
    arrets = {s["stop_id"]: s["stop_name"] for s in table("stops.txt")}
    lignes = {r["route_id"]: r["route_short_name"] for r in table("routes.txt")}
    passages = collections.defaultdict(list)
    for s in table("stop_times.txt"):
        passages[s["trip_id"]].append(s)
    courses = []
    for t in table("trips.txt"):
        p = sorted(passages[t["trip_id"]], key=lambda s: int(s["stop_sequence"]))
        courses.append((lignes[t["route_id"]], t["service_id"], [(arrets[s["stop_id"]], s["departure_time"] or s["arrival_time"]) for s in p]))
    fin = min(c["end_date"] for c in table("calendar.txt") if c["start_date"] <= SEMAINE[0] <= c["end_date"])
    return table("calendar.txt"), courses, fin


def departs(reseau, ligne, de, a, jour, ecartes):
    calendrier, courses, _ = reseau
    actifs = {c["service_id"] for c in calendrier if c["start_date"] <= jour[0] <= c["end_date"] and c[jour[1]] == "1"}
    trouves, durees = set(), collections.Counter()
    for l, service, arrets in courses:
        h = dict(arrets)
        if l != ligne or service not in actifs or not h.get(de) or not h.get(a):
            continue
        d, f = minutes(h[de]), minutes(h[a])
        if f > d and h[de][:5] not in ecartes:
            trouves.add(d)
            durees[f - d] += 1
    return sorted(trouves), durees


reseaux = [lire(p) for p in sys.argv[1:3]]
sortie = []
for u, v, r, ligne, de, a in LIAISONS:
    ecartes = ECARTES.get((u, v), [])
    semaine, d1 = departs(reseaux[r], ligne, de, a, SEMAINE, ecartes)
    weekend, d2 = departs(reseaux[r], ligne, de, a, WEEKEND, ecartes)
    assert semaine and weekend, (u, v)
    o = {"de": u, "a": v, "ligne": ligne, "duree": max((d1 + d2).items(), key=lambda x: (x[1], x[0]))[0], "semaine": semaine}
    if weekend != semaine:
        o["weekend"] = weekend
    continu = CONTINU.get((u, v)) or CONTINU.get(ligne)
    if continu:
        o["continu"] = [minutes(h) for h in continu]
    if (u, v) in INCOMPLETES:
        o["incomplet"] = True
    sortie.append(o)
fin = min(r[2] for r in reseaux)
print(f"""// @ts-check
/*
 * Horaires des navettes gratuites, fichier écrit par tools/navettes.py : ne pas modifier à la main.
 * Source : horaires GTFS des stations (transport.data.gouv.fr, Licence Ouverte 2.0), voir docs/donnees.md.
 * Départs en minutes depuis minuit du jour de service : 1470 = 0 h 30 dans la nuit qui suit.
 */
/** continu : service sans horaire, de telle à telle heure ; incomplet : l'affiche montre des départs plus tardifs.
 * @typedef {{{{ de: string, a: string, ligne: string, duree: number, semaine: number[], weekend?: number[], continu?: number[], incomplet?: boolean }}}} LiaisonNavette */
/** jours où ces horaires valent */
export const NAVETTES_VALABLES = {{ du: '2026-12-29', au: '{fin[:4]}-{fin[4:6]}-{fin[6:]}' }};
/** @type {{LiaisonNavette[]}} */
export const NAVETTES = {json.dumps(sortie, ensure_ascii=False)};""")
