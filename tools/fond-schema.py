#!/usr/bin/env python3
"""
Fond du plan schématique : eau, route, forêt et neige/glacier, lus sur le fond IGN (fond/plan_lo.webp).

Le fond IGN couvre tout le cadre CADRE_GEO (js/base/constantes.js). On le découpe en cases de la même grille
que le relief du schéma (400 × 180 cases, x de X_OUEST à X_EST, y de Z_NORD à Z_SUD) ; chaque case reçoit une
couleur si assez de ses pixels ont la couleur du plan (les traits fins des courbes de niveau ne comptent pas).

  python3 tools/fond-schema.py            écrit schema-fond.json à la racine du dépôt

Le fichier est lu par js/schema/fond-schema.js. Il n'y a pas de données de station ici : seulement des couleurs
du fond IGN, réutilisables sous licence ouverte (mention « Fond © IGN » déjà affichée dans l'appli).
Les seuils sont dans les constantes ci-dessous ; à régler en regardant le résultat sur le schéma.
"""
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
# emprise (même valeur que CADRE_GEO dans js/base/constantes.js) et projection (METRES_PAR_LON/LAT)
LON_O, LON_E, LAT_S, LAT_N = 6.84, 7.11, 45.385, 45.535
METRES_PAR_LON, METRES_PAR_LAT = 7808.063, 11114
NX, NY = 400, 180

# seuils : part des pixels de la case qui doivent avoir la couleur
SEUIL = {"e": 0.35, "r": 0.15, "f": 0.45, "g": 0.5}  # eau, route, forêt, neige et glacier
ORDRE = ["e", "r", "f", "g"]  # en cas de conflit : eau, puis route, forêt, glacier


def masques(rgb):
    a = rgb.astype(np.float32) / 255.0
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(2), a.min(2)
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    eau = (B - R > 0.12) & (s > 0.25) & (mx < 0.92)
    route = (R - B > 0.2) & (s > 0.3) & (R > 0.75) & ~eau
    foret = (R - B > 0.04) & (R - B < 0.2) & (G >= B) & (s > 0.07) & (mx < 0.92) & (mx > 0.55) & ~route
    glace = (B - R > 0.04) & (B - R < 0.12) & (mx > 0.8) & ~eau
    return {"e": eau, "r": route, "f": foret, "g": glace}


def main():
    im = Image.open(os.path.join(ROOT, "fond", "plan_lo.webp")).convert("RGB")
    fracs = {}
    for k, m in masques(np.array(im)).items():
        fracs[k] = np.array(Image.fromarray((m * 255).astype(np.uint8)).resize((NX, NY), Image.BOX)) / 255.0
    # classe de chaque case
    classe = np.full((NY, NX), "", dtype=object)
    for k in reversed(ORDRE):
        classe[fracs[k] >= SEUIL[k]] = k
    # rangées de cases consécutives de même classe : [classe, départ, longueur]
    rangees = []
    for r in range(NY):
        runs, i = [], 0
        while i < NX:
            c = classe[r, i]
            j = i
            while j < NX and classe[r, j] == c:
                j += 1
            if c:
                runs += [c, i, j - i]
            i = j
        rangees.append(runs)
    sortie = {
        "nx": NX,
        "ny": NY,
        "classes": {"e": "eau", "r": "route", "f": "forêt", "g": "neige et glacier"},
        "rangees": rangees,
    }
    with open(os.path.join(ROOT, "schema-fond.json"), "w", encoding="utf-8") as f:
        json.dump(sortie, f, ensure_ascii=False, separators=(",", ":"))
    compte = {k: int(sum(1 for r in rangees for t in range(0, len(r), 3) if r[t] == k)) for k in ORDRE}
    print("rangées par classe :", compte, "| taille :", os.path.getsize(os.path.join(ROOT, "schema-fond.json")), "octets")


if __name__ == "__main__":
    main()
