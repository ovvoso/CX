# 02 — Stack technique

Seules les technologies ci-dessous sont autorisées. Les **versions exactes** sont figées dans `package.json`, `pnpm-lock.yaml`, `Cargo.lock` et `.nvmrc` au premier commit de code, en prenant la dernière version stable de chacune. On ne monte de version majeure que par une PR dédiée.

## Les technologies en un coup d'œil

**Socle**  
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white) ![pnpm](https://img.shields.io/badge/pnpm-F69220?style=for-the-badge&logo=pnpm&logoColor=white) ![Turborepo](https://img.shields.io/badge/Turborepo-EF4444?style=for-the-badge&logo=turborepo&logoColor=white) ![Zod](https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white) ![Biome](https://img.shields.io/badge/Biome-60A5FA?style=for-the-badge&logo=biome&logoColor=white)

**Frontend**  
![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white) ![React](https://img.shields.io/badge/React-149ECA?style=for-the-badge&logo=react&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white) ![Tauri 2](https://img.shields.io/badge/Tauri_2-24C8D8?style=for-the-badge&logo=tauri&logoColor=white) ![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white) ![shadcn/ui](https://img.shields.io/badge/shadcn/ui-000000?style=for-the-badge&logo=shadcnui&logoColor=white) ![Lucide](https://img.shields.io/badge/Lucide-F56565?style=for-the-badge&logo=lucide&logoColor=white) ![Zustand](https://img.shields.io/badge/Zustand-453F39?style=for-the-badge) ![TanStack Query](https://img.shields.io/badge/TanStack_Query-FF4154?style=for-the-badge&logo=reactquery&logoColor=white) ![TanStack Router](https://img.shields.io/badge/TanStack_Router-FF4154?style=for-the-badge&logo=tanstack&logoColor=white) ![React Hook Form](https://img.shields.io/badge/React_Hook_Form-EC5990?style=for-the-badge&logo=reacthookform&logoColor=white)

**Backend**  
![Hono](https://img.shields.io/badge/Hono-E36002?style=for-the-badge&logo=hono&logoColor=white) ![OpenAPI](https://img.shields.io/badge/OpenAPI-6BA539?style=for-the-badge&logo=openapiinitiative&logoColor=white) ![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black) ![Better Auth](https://img.shields.io/badge/Better_Auth-000000?style=for-the-badge) ![pg-boss](https://img.shields.io/badge/pg--boss-336791?style=for-the-badge) ![pino](https://img.shields.io/badge/pino-687634?style=for-the-badge)

**Données**  
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white) ![S3](https://img.shields.io/badge/S3-569A31?style=for-the-badge&logo=amazons3&logoColor=white)

**Qualité et exploitation**  
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white) ![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge) ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white) ![Sentry](https://img.shields.io/badge/Sentry-362D59?style=for-the-badge&logo=sentry&logoColor=white)

**Plateformes caisse**  
![Windows](https://img.shields.io/badge/Windows-0078D4?style=for-the-badge) ![Android](https://img.shields.io/badge/Android-34A853?style=for-the-badge&logo=android&logoColor=white) ![Rust (Tauri)](https://img.shields.io/badge/Rust_(Tauri)-000000?style=for-the-badge&logo=rust&logoColor=white)

```mermaid
flowchart TB
  subgraph Clients
    W["Next.js · React · Tailwind · shadcn/ui"]
    P["React · Vite · Tauri 2 (Rust) · Zustand · TanStack"]
  end
  subgraph Partagé["Paquets partagés (TypeScript)"]
    Z["Zod (contrats)"]
    DM["domain"]
    UI["ui (Tailwind + shadcn/ui)"]
  end
  subgraph Serveur
    H["Hono + OpenAPI · Better Auth · pg-boss · pino"]
  end
  subgraph Données
    PG[("PostgreSQL + RLS")]
    SL[("SQLite")]
    S3[("Stockage S3")]
  end
  W --> H
  P --> H
  P --> SL
  W & P --> UI
  W & P & H --> Z
  P & H --> DM
  H -- Drizzle --> PG
  P -- Drizzle --> SL
  H --> S3
```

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
| Base locale caisse | SQLite (via le plugin SQL de Tauri ; en mode navigateur — PWA de secours, mode démo, développement — le même SQLite compilé en WebAssembly par sql.js, gardé dans IndexedDB) |
| Fichiers (photos produits) | Stockage objet compatible S3, fournisseur choisi au déploiement ([ADR 0009](adr/0009-photos-stockage-compatible-s3.md)) |
| Cache | **Aucun au MVP.** Redis seulement si un besoin est mesuré (ADR requis) |
| Recherche | **Aucune au MVP.** PostgreSQL suffit |

## Tests

Vitest (unitaires et intégration), Playwright (parcours web et caisse), Testcontainers ou base PostgreSQL éphémère en CI.

## Infrastructure (à confirmer au moment du déploiement)

- Web : hébergeur Next.js managé (ex. Vercel).
- API + PostgreSQL : plateforme managée (ex. Railway, Fly.io, Render) ou VPS, au plus près de l'Afrique de l'Ouest pour la latence.
- CI/CD : GitHub Actions.
- Le choix final fera l'objet d'un ADR.

## Versions figées (étape 0, 19/12/2026)

| Outil | Version |
|---|---|
| Node.js | 26 (LTS), via `.nvmrc` |
| pnpm | 12.30.1 (`packageManager`) |
| TypeScript | 7.1.2 |
| Turborepo | 2.11.17 |
| Biome | 2.6.11 |
| Vitest | 5.1.2 |
| dependency-cruiser | 18.9.1 |
| Zod | 4.6.7 (étape 1) |
| @vitest/coverage-v8 | 5.1.2 (étape 1) |
| Drizzle ORM / drizzle-kit | 0.45.4 / 0.31.11 (étape 2) |
| postgres (pilote) | 4.3.0 (étape 2) |
| Hono / @hono/zod-openapi / @hono/node-server | 5.0.3 / 1.6.4 / 2.1.13 (étape 2) |
| Better Auth | 1.7.31 (étape 2) |
| @node-rs/argon2 | 2.2.2 (étape 2) |
| pino | 10.4.0 (étape 2) |
| uuid (v7) | 14.0.3 (étape 2) |
| Next.js / React | 16.5.3 / 19.3.1 (étape 3) |
| Tailwind CSS (+ @tailwindcss/postcss) | 4.3.5 (étape 3) |
| TanStack Query | 5.108.9 (étape 3) |
| React Hook Form / @hookform/resolvers | 7.93.0 / 7.0.22 (étape 3) |
| Lucide (lucide-react) | 1.94.0 (étape 3) |
| class-variance-authority / clsx / tailwind-merge | 0.7.1 / 2.1.1 / 3.7.3 (étape 3, base des composants shadcn/ui) |
| Fontsource Inter / Space Grotesk | 5.3.2 / 5.3.1 (étape 3, polices embarquées) |
| aws4fetch | 1.0.20 (étape 3, signature des requêtes S3, ADR 0009) |
| Vite / @vitejs/plugin-react / @tailwindcss/vite | 8.4.4 / 6.3.1 / 4.3.5 (étape 4, caisse) |
| TanStack Router | 1.171.0 (étape 4) |
| Zustand | 5.1.0 (étape 4) |
| hash-wasm | 4.13.0 (étape 4, vérification des PIN Argon2id sur la caisse) |
| uuid (v7, caisse) | 14.0.3 (étape 4, identifiants créés par la caisse) |
| Tauri (crate) / @tauri-apps/api / @tauri-apps/cli | 2.13.1 / 2.13.0 / 2.13.1 (étape 4, application installée) |
| keyring (crate Rust) | 3.6 (étape 4, jeton d'appareil dans le coffre de Windows) |
| tauri-plugin-sql (crate, fonction `sqlite`) / @tauri-apps/plugin-sql | 2.7.0 / 2.7.0 (étape 5, base locale de l'application installée) |
| tauri-plugin-updater / @tauri-apps/plugin-updater, tauri-plugin-process / @tauri-apps/plugin-process | 2.14.1 / 2.14.1, 2.4.0 / 2.4.0 (étape 8, mise à jour automatique signée de la caisse Windows, puis redémarrage) |
| sql.js | 1.17.0 (étape 5, base locale en mode navigateur ; @types/sql.js 1.16.1) |
| windows (crate Rust, Windows seulement) | 0.62.2 (étape 6, envoi des tickets bruts au spouleur d'impression) |
| Rust | stable (édition 2024) |
| Android (build de la caisse) | SDK et NDK Android, Java 17, cibles Rust `aarch64-linux-android` et `armv7-linux-androideabi` (étape 4) |
| PostgreSQL (CI) | 18 |

Les bibliothèques des applications (Next.js, Hono, Drizzle, Tauri…) sont figées à l'étape où elles sont ajoutées, et ce tableau est complété dans la même PR.

## Commandes

| Commande | Rôle |
|---|---|
| `pnpm install` | Installe tout et active le hook de commit |
| `pnpm lint` | Lint + formatage (Biome) |
| `pnpm format` | Corrige le formatage |
| `pnpm typecheck` | Vérifie les types de tous les paquets |
| `pnpm arch` | Vérifie les règles de dépendance entre paquets |
| `pnpm test` | Lance les tests |
| `pnpm check` | Tout ce qui précède, comme la CI |
| `pnpm --filter @cx/db db:migrate` | Applique les migrations sur `DATABASE_URL` (lit `apps/api/.env`) |
| `pnpm --filter @cx/api dev` | Lance l'API en local (lit `apps/api/.env`) |
| `pnpm --filter @cx/web dev` | Lance le back-office sur http://localhost:3001 (`API_URL` vers l'API) |
| `pnpm --filter @cx/api restaurant:create "<nom>" <e-mail>` | Crée un restaurant pour un compte déjà inscrit |

## Interdits sans ADR

ORM ou framework HTTP supplémentaire, autre bibliothèque d'état, CSS-in-JS, GraphQL, microservices, Redis, file de messages externe, base NoSQL.

---
_Dernière révision : 20/12/2026 (étape 6 : impression)_
