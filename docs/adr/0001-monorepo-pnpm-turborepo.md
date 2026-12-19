# 0001 — Monorepo pnpm + Turborepo

- **Statut** : accepté
- **Date** : 19/12/2026

## Contexte
Le web, la caisse et l'API partagent des règles métier, des schémas et un design system.

## Décision
Un seul dépôt géré avec pnpm workspaces et Turborepo, organisé en `apps/` et `packages/`.

## Alternatives écartées
- Plusieurs dépôts : duplication du code partagé, versions désynchronisées.
- Nx : plus puissant mais plus lourd que nécessaire.

## Conséquences
Une seule PR peut modifier un contrat et ses deux clients. Les règles de dépendance doivent être vérifiées par l'outillage (dependency-cruiser).
