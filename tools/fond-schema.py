#!/usr/bin/env python3
"""
Fond du plan schématique, en vue penchée peinte, comme le plan officiel des pistes.

Le terrain est dessiné en perspective (la projection de js/logique/schema.js) : chaque case du relief est un
quadrilatère posé à son altitude, peint du fond vers l'avant (les crêtes proches cachent ce qui est derrière).
Couleurs : neige et rochers selon la pente et l'altitude, forêts, eau et routes lus sur le fond IGN.

Sorties, à la racine du dépôt :
- schema-fond.webp : l'image ;
- schema-fond.json : sa place dans le plan, en unités de carte (x, y, l, h), pour l'afficher au bon endroit.

  python3 tools/fond-schema.py

Seuls des calculs sur des altitudes et des couleurs sont gardés, pas de données de station. Le fond IGN est
réutilisable sous licence ouverte (« Fond © IGN » est affiché dans l'appli). Les réglages sont ci-dessous.
"""
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
LARGEUR = 2000  # pixels de l'image finale (assez net à l'agrandissement)
# emprise de la carte (js/base/constantes.js : CADRE_GEO et projeter), en unités de 10 m
X_OUEST, X_EST = -78.1, 2030.1
Z_NORD, Z_SUD = -55.6, 1612.6
# projection penchée : doit rester celle de js/logique/schema.js
INCLINAISON, EXAGERATION, DECALAGE = 40, 1.6, -0.3
Y_CENTRE, Y_NORD = 800, 260
PROF = math.sin(math.radians(INCLINAISON))
HAUT = math.cos(math.radians(INCLINAISON)) * EXAGERATION / 10

# couleurs de la peinture (plan officiel : neige claire et bleutée à l'ombre, forêts vertes, eau bleue)
NEIGE = np.array([244, 248, 251.0])
NEIGE_OMBRE = np.array([112, 140, 164.0])  # ombres plus franches que la neige claire
ROCHE = np.array([150, 150, 146.0])
FORET = np.array([70, 128, 70.0])
EAU = np.array([72, 142, 206.0])
ROUTE = np.array([236, 150, 46.0])
CIEL_HAUT, CIEL_BAS = np.array([120, 178, 224.0]), np.array([236, 244, 250.0])


def projeter(x, y, z):
    """Point de carte (unités de 10 m, altitude en m) → point de l'image, comme js/logique/schema.js."""
    return x + DECALAGE * (y - Y_CENTRE), -((y - Y_NORD) * PROF + z * HAUT)


def relief():
    """Altitudes (m) sur la grille du relief, lissées, et la grille des coordonnées de carte."""
    rel = np.array(Image.open(os.path.join(ROOT, "relief.png")).convert("RGB")).astype(np.float64)
    alt = (rel[..., 0] * 256 + rel[..., 1]) / 10.0
    return alt


def lisser(alt):
    """Moyenne 3 × 3 répétée : retire les pas de l'altitude, sans effacer les crêtes."""
    for _ in range(2):
        p = np.pad(alt, 1, mode="edge")
        alt = sum(p[i : i + alt.shape[0], j : j + alt.shape[1]] for i in range(3) for j in range(3)) / 9.0
    return alt


def masques_plan(nx, ny):
    """Eau, route, forêt, glacier : fraction de chaque case de la grille du relief (0 à 1)."""
    im = Image.open(os.path.join(ROOT, "fond", "plan_lo.webp")).convert("RGB")
    a = np.array(im).astype(np.float32) / 255.0
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(2), a.min(2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    eau = (B - R > 0.12) & (sat > 0.25) & (mx < 0.92)
    route = (R - B > 0.2) & (sat > 0.3) & (R > 0.75) & ~eau
    foret = (R - B > 0.04) & (R - B < 0.2) & (G >= B) & (sat > 0.07) & (mx < 0.92) & (mx > 0.55) & ~route
    glace = (B - R > 0.04) & (B - R < 0.12) & (mx > 0.8) & ~eau

    def fraction(m, ouvrir):
        img = Image.fromarray((m * 255).astype(np.uint8))
        img = img.filter(ImageFilter.MinFilter(ouvrir)).filter(ImageFilter.MaxFilter(ouvrir))
        return np.array(img.resize((nx, ny), Image.BOX)).astype(np.float64) / 255.0

    return {"eau": fraction(eau, 3), "route": fraction(route, 3), "foret": fraction(foret, 5), "glace": fraction(glace, 5)}


def couleurs(alt, m, dx, dy):
    """Couleur de chaque case : neige éclairée selon la pente, roche sur les pentes raides, puis forêt, eau, route."""
    d_est = np.gradient(alt, dx, axis=1)
    d_nord = -np.gradient(alt, dy, axis=0)
    n = np.stack([-d_est, -d_nord, np.ones_like(alt)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    az, al = math.radians(315), math.radians(45)
    lum = np.array([math.sin(az) * math.cos(al), math.cos(az) * math.cos(al), math.sin(al)])
    ombre = np.clip(n @ lum, 0, 1)[..., None]
    pente = np.degrees(np.arccos(np.clip(n[..., 2], 0, 1)))[..., None]
    # neige : claire au soleil, bleutée à l'ombre ; roche sur les pentes raides, au-dessus de 2200 m
    # neige : contraste franc entre le soleil et l'ombre, et grain léger (texture de neige damée)
    t = np.clip(ombre, 0, 1) ** 0.8
    col = NEIGE_OMBRE + (NEIGE - NEIGE_OMBRE) * t
    roche = ((pente > 38) & (alt[..., None] > 2200)).astype(np.float64)
    col = col * (1 - roche) + ROCHE * (0.7 + 0.3 * ombre) * roche
    for nom, couleur, seuil in [("glace", NEIGE, 0.5), ("foret", FORET, 0.45), ("eau", EAU, 0.35), ("route", ROUTE, 0.15)]:
        ok = (m[nom] >= seuil)[..., None]
        cou = couleur * (0.6 + 0.4 * ombre)
        col = np.where(ok, cou, col)
    return np.clip(col, 0, 255)


def bordure_fondue(img, ciel):
    """Les côtés et le bas du relief s'effacent dans le ciel, comme un dessin à la main, au lieu d'une coupe nette."""
    a = np.array(img).astype(np.float64)
    c = np.array(ciel).astype(np.float64)
    h, w = a.shape[:2]
    marge = 0.07 * w
    yy, xx = np.mgrid[0:h, 0:w]
    dist = np.minimum(np.minimum(xx, w - 1 - xx), h - 1 - yy).astype(np.float64)
    t = np.clip(dist / marge, 0, 1)
    t = t * t * (3 - 2 * t)  # fondu doux
    out = a * t[..., None] + c * (1 - t[..., None])
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def grain(img):
    """Grain fin et stable (même bruit à chaque fabrication) : évite les aplats trop lisses."""
    a = np.array(img).astype(np.float64)
    bruit = np.random.default_rng(7).normal(0, 2.2, a.shape[:2])[..., None]
    return Image.fromarray(np.clip(a + bruit, 0, 255).astype(np.uint8))


def main():
    alt_brut = relief()
    alt = lisser(alt_brut)
    ny, nx = alt.shape
    dx = (X_EST - X_OUEST) * 10 / (nx - 1)
    dy = (Z_SUD - Z_NORD) * 10 / (ny - 1)
    m = masques_plan(nx, ny)
    col = couleurs(alt, m, dx, dy)

    xs = np.linspace(X_OUEST, X_EST, nx)
    ys = np.linspace(Z_NORD, Z_SUD, ny)
    # étendue de l'image dans le plan (toutes les cases)
    coins = [projeter(x, y, z) for x in (xs[0], xs[-1]) for y in (ys[0], ys[-1]) for z in (alt.min(), alt.max())]
    sx = [c[0] for c in coins]
    sy = [c[1] for c in coins]
    # le haut de la grille (les sommets les plus hauts et le fond le plus loin) peut dépasser l'étendue des coins
    haut = min(-((ys[-1] - Y_NORD) * PROF + alt.max() * HAUT), min(sy))
    gauche, droite = min(sx), max(sx)
    bas = max(-((ys[0] - Y_NORD) * PROF + alt.min() * HAUT), max(sy))
    echelle = LARGEUR / (droite - gauche)
    largeur, hauteur = LARGEUR, int(round((bas - haut) * echelle))

    def pix(p):
        return ((p[0] - gauche) * echelle, (p[1] - haut) * echelle)

    # ciel : dégradé, puis terrain peint du plus loin (sud, ligne haute de la grille) au plus proche (nord)
    img = Image.new("RGB", (largeur, hauteur))
    d = ImageDraw.Draw(img)
    for yy in range(hauteur):
        t = yy / max(1, hauteur - 1)
        d.line([(0, yy), (largeur, yy)], fill=tuple(int(v) for v in CIEL_HAUT * (1 - t) + CIEL_BAS * t))
    ciel = img.copy()
    P = np.zeros((ny, nx, 2))
    for j in range(ny):
        for i in range(nx):
            P[j, i] = pix(projeter(xs[i], ys[j], alt[j, i]))
    for j in range(ny - 2, -1, -1):  # du sud (grand y, en haut) au nord
        for i in range(nx - 1):
            q = [P[j, i], P[j, i + 1], P[j + 1, i + 1], P[j + 1, i]]
            c = col[j, i]
            d.polygon([tuple(p) for p in q], fill=tuple(int(v) for v in c))
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    img = bordure_fondue(img, ciel)
    img = grain(img)

    sortie = os.path.join(ROOT, "schema-fond.webp")
    img.save(sortie, "WEBP", quality=84, method=6)
    cadre = {"x": round(gauche, 1), "y": round(haut, 1), "l": round(droite - gauche, 1), "h": round(bas - haut, 1)}
    with open(os.path.join(ROOT, "schema-fond.json"), "w", encoding="utf-8") as f:
        json.dump(cadre, f, ensure_ascii=False)
    print("image", largeur, "×", hauteur, "px ;", os.path.getsize(sortie), "octets ; cadre", cadre)


if __name__ == "__main__":
    main()
