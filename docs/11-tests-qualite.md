# 11 — Tests et qualité

## Ce qui doit être testé

| Zone | Niveau exigé |
|---|---|
| `packages/domain` (totaux, options, remises, rendu, clôture) | Unitaires, couverture ≥ 95 % |
| `packages/sync` et `/sync/*` | Intégration : coupures, doublons, reprises, lots refusés |
| Isolation entre restaurants (RLS) | Intégration sur vraie base PostgreSQL |
| Autorisations par rôle | Intégration : chaque route, chaque rôle |
| `packages/printing` | Instantanés des tickets |
| Parcours critiques | Bout en bout (Playwright) : vendre et encaisser, clôturer la caisse, modifier un prix |

Ailleurs : tester ce qui a de la logique, pas les composants purement visuels.

## Règles

- Un bug corrigé = un test qui l'aurait détecté.
- Tests déterministes : heure et identifiants injectés, pas de dépendance au réseau.
- Jeux de données générés par des fabriques (`factories`), jamais copiés de la production.

## Contrôles automatiques à chaque PR (CI)

1. Installation avec le fichier de verrouillage.
2. Biome (lint + format).
3. Vérification des types (`tsc --noEmit`).
4. dependency-cruiser (règles d'architecture).
5. Tests unitaires et d'intégration.
6. Build de toutes les apps.
7. Audit des dépendances et recherche de secrets.
8. Vérification des messages de commit (format, aucune attribution d'outil).
9. Documentation à jour pour les zones modifiées (`scripts/check-docs-impact.ts`).

Une PR ne se fusionne que si tout est vert.

## Performance

- Caisse : ajout d'un produit au panier en moins de 100 ms ; démarrage en moins de 3 s sur le matériel minimal.
- Back-office : pages principales chargées en moins de 2 s en 3G.

## Définition de « terminé »

Code conforme aux docs, tests écrits et verts, documentation mise à jour dans la même PR, PR relue et fusionnée.

---
_Dernière révision : 19/12/2026_
