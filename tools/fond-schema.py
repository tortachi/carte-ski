#!/usr/bin/env python3
"""
Fond du plan schématique, en vue plate façon plan officiel : un seul fichier image, schema-fond.webp.

Il est fait de trois sources, toutes déjà dans le dépôt :
- relief.png : altitudes (ombrage des versants, lumière du nord-ouest) ;
- fond/plan_lo.webp (fond IGN) : eau, routes, forêts, neige et glacier, repérés par leurs couleurs ;
- l'emprise est CADRE_GEO (js/base/constantes.js) : l'image couvre exactement le cadre.

  python3 tools/fond-schema.py            écrit schema-fond.webp à la racine du dépôt

Seuls des calculs sur des couleurs et des altitudes sont gardés, pas de données de station. Le fond IGN
est réutilisable sous licence ouverte (« Fond © IGN » est affiché dans l'appli). Les réglages sont ci-dessous.
"""
import os

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
LARGEUR, HAUTEUR = 1600, 1265  # taille de sortie, celle du fond IGN
PAS_RELIEF_M = 41.2, 40.9  # taille d'une case du relief, en mètres (est-ouest, nord-sud)

# couleurs du fond (du plan officiel : neige claire, forêts vertes, eau bleue, routes orange)
NEIGE = (246, 249, 251)
OMBRE_NEIGE = (150, 172, 188)
GLACIER = (226, 241, 248)
FORET = (84, 140, 80)
EAU = (78, 147, 209)
ROUTE = (232, 150, 42)


def ombrage():
    """Ombrage des versants (0 = à l'ombre, 1 = au soleil), à la taille de sortie."""
    rel = np.array(Image.open(os.path.join(ROOT, "relief.png")).convert("RGB")).astype(np.float64)
    alt = (rel[..., 0] * 256 + rel[..., 1]) / 10.0  # mètres
    # lissage léger : sans lui, les pas de l'altitude font des stries horizontales dans l'ombre
    for _ in range(2):  # moyenne 3 × 3, deux fois
        p = np.pad(alt, 1, mode="edge")
        alt = sum(p[i : i + alt.shape[0], j : j + alt.shape[1]] for i in range(3) for j in range(3)) / 9.0
    dx, dy = PAS_RELIEF_M
    d_est = np.gradient(alt, dx, axis=1)
    d_nord = -np.gradient(alt, dy, axis=0)  # les lignes montent vers le nord
    normale = np.stack([-d_est, -d_nord, np.ones_like(alt)], axis=-1)
    normale /= np.linalg.norm(normale, axis=-1, keepdims=True)
    # lumière venant du nord-ouest : c'est l'éclairage qui donne le relief le plus lisible
    az, alt_soleil = np.radians(315), np.radians(45)
    lum = np.array([np.sin(az) * np.cos(alt_soleil), np.cos(az) * np.cos(alt_soleil), np.sin(alt_soleil)])
    s = np.clip(normale @ lum, 0, 1)
    img = Image.fromarray((s * 255).astype(np.uint8)).resize((LARGEUR, HAUTEUR), Image.BICUBIC)
    return np.array(img).astype(np.float64) / 255.0


def masques():
    """Eau, route, forêt, glacier : masques nets à la taille de sortie (les traits fins sont retirés)."""
    im = Image.open(os.path.join(ROOT, "fond", "plan_lo.webp")).convert("RGB")
    a = np.array(im).astype(np.float32) / 255.0
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(2), a.min(2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    eau = (B - R > 0.12) & (sat > 0.25) & (mx < 0.92)
    route = (R - B > 0.2) & (sat > 0.3) & (R > 0.75) & ~eau
    foret = (R - B > 0.04) & (R - B < 0.2) & (G >= B) & (sat > 0.07) & (mx < 0.92) & (mx > 0.55) & ~route
    glace = (B - R > 0.04) & (B - R < 0.12) & (mx > 0.8) & ~eau

    def net(m, ouvrir, epaissir=0):
        img = Image.fromarray((m * 255).astype(np.uint8))
        img = img.filter(ImageFilter.MinFilter(ouvrir)).filter(ImageFilter.MaxFilter(ouvrir))
        if epaissir:
            img = img.filter(ImageFilter.MaxFilter(epaissir))
        return np.array(img) > 127

    return {
        "eau": net(eau, 3),
        "route": net(route, 3, 3),
        "foret": net(foret, 5),
        "glace": net(glace, 5),
    }


def composer(ombre, m):
    """Mélange les couches : neige ombrée, puis glacier, forêt, eau et routes par-dessus."""
    h, w = ombre.shape
    img = np.zeros((h, w, 3))
    # neige : clair au soleil, bleuté à l'ombre
    t = (1 - ombre)[..., None]
    img[:] = np.array(NEIGE) * (1 - t) + np.array(OMBRE_NEIGE) * t
    couches = [("glace", GLACIER, 0.5), ("foret", FORET, 0.9), ("eau", EAU, 1.0), ("route", ROUTE, 1.0)]
    for nom, couleur, force in couches:
        ok = m[nom]
        cou = np.array(couleur) * (0.6 + 0.4 * ombre[..., None])
        img[ok] = (img[ok] * (1 - force) + cou[ok] * force)
    return np.clip(img, 0, 255).astype(np.uint8)


def main():
    ombre = ombrage()
    m = masques()
    img = Image.fromarray(composer(ombre, m))
    sortie = os.path.join(ROOT, "schema-fond.webp")
    img.save(sortie, "WEBP", quality=82, method=6)
    print("taille :", os.path.getsize(sortie), "octets ;", {k: round(float(v.mean()), 3) for k, v in m.items()})


if __name__ == "__main__":
    main()
