# DESIGN.md : Carte Tignes – Val d'Isère

Système de design relevé dans `css/`. Les règles du projet (`CLAUDE.md`) priment sur ce fichier.

## Ambiance
Outil de terrain : téléphone, plein soleil, gants, réseau faible. Gros, contrasté, direct. La carte reste dégagée.

## Couleurs
Source : `css/base.css`. Thèmes clair et sombre via `light-dark()`. Utiliser les variables, pas les valeurs.

| Variable | Clair / sombre | Rôle |
|---|---|---|
| `--bg` | `#ffffff` / `#0c171f` | Fond |
| `--snow` | `#f3f6f8` / `#111f28` | Fond secondaire |
| `--ink` | `#10212c` / `#e8eef2` | Texte |
| `--mute` | `#5b6b76` / `#9fb0bb` | Texte secondaire |
| `--line` | `#dde4e9` / `#24363f` | Traits |
| `--head` | `#0e4a5c` | En-tête |
| `--action` | `#0e4a5c` / `#2d7f95` | Action principale |
| `--acc` | `#ff8a00` | Sélection, itinéraire |
| `--acc-clair` | `#ffb347` | Alertes, focus sur fond foncé |
| `--danger` | `#c0392b` | Urgence, suppression |
| `--succes` | `#0d7a3a` / `#6ee39a` | État positif |

`--v`, `--b`, `--r`, `--n` sont les couleurs des pistes : légende et carte seulement, jamais pour un message.
Jamais la couleur seule : sur la carte, le nom d'une piste finit par sa lettre (V, B, R, N).

## Typographie
Barlow 16px / 1.5 pour le texte, Barlow Condensed pour les titres. Tailles courantes : 12, 14, 16, 20, 24px. Polices locales (`css/fonts.css`).

## Composants
- `.btn` / `.btn.acc` : principal, fond `--action`, texte blanc, 44px minimum.
- `.btn.ghost` : secondaire, contour.
- `.pill` : 44px, rayon 12px ; active = fond `--acc`, texte sombre.
- `.btn.danger`, `.pill.sos` : urgence ou destructif.
- `.card` : bordure `--line`, rayon 14px, marge intérieure 14px.
- `.sheet` : panneau qui monte du bas.

## Jetons
Espacements `--space-1` à `--space-8` (4 à 32px). Rayons : contrôle 10, carte 14, panneau 16, capsule 999px. Ombres `--shadow-control`, `--shadow-panel`, `--shadow-overlay`.

## Mode gants
`body.gloves` agrandit boutons (56px), onglets (70px) et textes, et renforce contrastes et bordures. Toute nouvelle commande doit y être vérifiée.

## Règles
- Zones tactiles de 44px, contraste AA en clair et en sombre.
- Hors ligne : aucune ressource externe ni nouvelle dépendance.
- Pas de `style="…"` (CSP).
- Ne pas publier sur `main` sans accord.
