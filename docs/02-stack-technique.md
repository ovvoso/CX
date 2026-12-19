# 02 — Stack technique

Seules les technologies ci-dessous sont autorisées. Les **versions exactes** sont figées dans `package.json`, `pnpm-lock.yaml`, `Cargo.lock` et `.nvmrc` au premier commit de code, en prenant la dernière version stable de chacune. On ne monte de version majeure que par une PR dédiée.

## Socle

| Rôle | Choix | Pourquoi |
|---|---|---|
| Langage | TypeScript (mode `strict`) | Un seul langage partout, erreurs détectées avant l'exécution |
| Runtime serveur | Node.js LTS active | Stable, supporté longtemps |
| Gestionnaire de paquets | pnpm (workspaces) | Rapide, strict sur les dépendances fantômes |
| Orchestration du monorepo | Turborepo | Builds et tests en cache, par paquet |
| Validation | Zod | Un schéma = validation + type + documentation OpenAPI |
| Lint + formatage | Biome | Un seul outil, rapide, config unique |
| Règles d'import entre paquets | dependency-cruiser | Fait respecter le tableau de dépendances de l'architecture |

## Frontend

| Rôle | Choix |
|---|---|
| Web (site, back-office, super-admin) | Next.js (App Router) |
| Caisse | React + Vite |
| Application caisse native | Tauri 2 (Windows et Android) |
| Styles | Tailwind CSS v4 |
| Composants | shadcn/ui (Radix), copiés dans `packages/ui` |
| Icônes | Lucide |
| État local | Zustand |
| Données serveur | TanStack Query |
| Formulaires | React Hook Form + Zod |
| Routage caisse | TanStack Router |

## Backend

| Rôle | Choix | Pourquoi |
|---|---|---|
| Framework HTTP | Hono + `@hono/zod-openapi` | Léger, rapide, contrat OpenAPI généré automatiquement (audit, clients tiers) |
| ORM | Drizzle ORM + drizzle-kit | Même outil pour PostgreSQL et SQLite, proche du SQL, migrations versionnées |
| Authentification | Better Auth (auto-hébergé) | Données d'identité chez nous, sessions, rôles, extensible |
| Tâches de fond | pg-boss (file dans PostgreSQL) | Pas de Redis à opérer au MVP |
| Journalisation | pino (JSON structuré) | Logs lisibles par machine |
| Suivi d'erreurs | Sentry (ou équivalent compatible) | Erreurs serveur, web et caisse au même endroit |

## Données

| Rôle | Choix |
|---|---|
| Base principale | PostgreSQL (version stable courante), avec Row-Level Security |
| Base locale caisse | SQLite (via le plugin SQL de Tauri ; stockage navigateur en mode PWA) |
| Fichiers (photos produits) | Stockage objet compatible S3 |
| Cache | **Aucun au MVP.** Redis seulement si un besoin est mesuré (ADR requis) |
| Recherche | **Aucune au MVP.** PostgreSQL suffit |

## Tests

Vitest (unitaires et intégration), Playwright (parcours web et caisse), Testcontainers ou base PostgreSQL éphémère en CI.

## Infrastructure (à confirmer au moment du déploiement)

- Web : hébergeur Next.js managé (ex. Vercel).
- API + PostgreSQL : plateforme managée (ex. Railway, Fly.io, Render) ou VPS, au plus près de l'Afrique de l'Ouest pour la latence.
- CI/CD : GitHub Actions.
- Le choix final fera l'objet d'un ADR.

## Interdits sans ADR

ORM ou framework HTTP supplémentaire, autre bibliothèque d'état, CSS-in-JS, GraphQL, microservices, Redis, file de messages externe, base NoSQL.

---
_Dernière révision : 19/12/2026_
