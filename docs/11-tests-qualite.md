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

## Tests d'intégration de la base

- `packages/db` se teste sur un **vrai PostgreSQL** : la variable `DATABASE_URL` doit pointer vers une base **jetable** (elle est vidée à chaque lancement).
- Le rôle utilisé ne doit **pas** être superutilisateur ni `BYPASSRLS`, sinon la RLS ne s'applique pas et les tests d'isolation n'ont pas de sens. La CI crée ce rôle (`cx_owner`) dans un service PostgreSQL 18.
- En local : `DATABASE_URL=postgres://cx_owner:cx@localhost:5432/cx_test pnpm test`.
- `apps/api` se teste de bout en bout (requêtes HTTP sur l'application assemblée, vraie base) dans une base **à part**, `<nom>_api` (ex. `cx_test_api`), pour ne pas se mêler aux tests de `packages/db` que Turborepo lance en parallèle. Créez-la une fois : `create database cx_test_api owner cx_owner` (la CI le fait).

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
6. Build de toutes les apps (back-office `next build`, caisse `vite build`), et de l'image Docker de l'API, vérifiée en la chargeant (ADR 0011).
7. Audit des dépendances et recherche de secrets.
8. Vérification des messages de commit (format, aucune attribution d'outil). Les commits de fusion créés par GitHub (« Merge pull request #… ») sont dispensés du format, pas de l'interdiction d'attribution.
9. Documentation à jour pour les zones modifiées (`scripts/check-docs-impact.ts`).

Une PR ne se fusionne que si tout est vert.

## Performance

- Caisse : ajout d'un produit au panier en moins de 100 ms ; démarrage en moins de 3 s sur le matériel minimal.
- Back-office : pages principales chargées en moins de 2 s en 3G.

## Définition de « terminé »

Code conforme aux docs, tests écrits et verts, documentation mise à jour dans la même PR, PR relue et fusionnée.

---
_Dernière révision : 20/12/2026_
