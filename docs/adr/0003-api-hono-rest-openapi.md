# 0003 — API REST avec Hono et OpenAPI

- **Statut** : accepté
- **Date** : 19/12/2026

## Contexte
L'API sert le web, la caisse, plus tard des intégrations (paiements, partenaires). Elle doit être auditable et documentée.

## Décision
API REST avec Hono et `@hono/zod-openapi` : les schémas Zod de `packages/contracts` produisent la validation, les types et le contrat OpenAPI.

## Alternatives écartées
- tRPC : excellent entre clients TypeScript, mais pas de contrat standard pour des tiers.
- GraphQL : complexité inutile pour ce besoin.
- NestJS : structurant mais lourd ; la structure est imposée ici par les docs et l'outillage.

## Conséquences
Contrat OpenAPI publié et versionné. La structure des modules (routes / service / repository) doit être respectée par discipline et revue.
