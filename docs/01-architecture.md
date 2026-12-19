# 01 — Architecture

## Style d'architecture retenu

CX suit **trois idées complémentaires** :

| Idée | Ce que ça veut dire | Pourquoi pour CX |
|---|---|---|
| **Monolithe modulaire** | Une seule API, découpée en modules métier indépendants (commandes, menu, paiements…) | Une petite équipe, un seul déploiement, simple à auditer. Un module pourra devenir un service séparé plus tard si un vrai besoin apparaît. |
| **Architecture en couches (inspirée hexagonale)** | Le cœur métier (`packages/domain`) ne connaît ni la base, ni HTTP, ni l'interface | Les règles d'argent sont testables seules et réutilisées telles quelles par l'API et la caisse. |
| **Offline-first côté caisse** | La caisse lit et écrit d'abord en local, puis synchronise | Internet et électricité instables : la vente ne doit jamais s'arrêter. |

### Alternatives écartées

| Option | Raison du rejet |
|---|---|
| Microservices | Trop d'infrastructure, de déploiements et de pannes possibles pour une petite équipe et un MVP. |
| Tout serverless (fonctions) | Démarrages à froid, synchro et transactions plus difficiles, coût imprévisible. |
| Caisse 100 % en ligne (navigateur) | Inutilisable pendant une coupure réseau. |
| Base partagée accédée directement par les clients | Pas de contrôle central des règles ni de la sécurité. |

## Architecture fonctionnelle

Qui fait quoi, indépendamment de la technique.

```mermaid
flowchart LR
  subgraph Acteurs
    CA["👤 Caissier / Serveur"]
    CU["👨‍🍳 Cuisine"]
    MA["👤 Manager / Propriétaire"]
    SA["🛡️ Super-admin CX"]
    CL["🧑 Client du restaurant"]
  end

  subgraph CX["CX"]
    direction TB
    F1["Prise de commande<br/>sur place · à emporter · comptoir"]
    F2["Encaissement<br/>espèces · Orange Money · MTN MoMo"]
    F3["Tickets<br/>client et cuisine 80 mm"]
    F4["Sessions de caisse<br/>ouverture · clôture · écarts"]
    F5["Menu<br/>catégories · produits · options · prix"]
    F6["Personnel et rôles<br/>PIN · droits"]
    F7["Rapports<br/>ventes · produits · moyens de paiement"]
    F8["Restaurants et abonnements"]
    F9["Synchronisation<br/>hors ligne ↔ serveur"]
  end

  CL -- commande et paie --> CA
  CA --> F1 --> F2 --> F3
  CA --> F4
  F3 -- ticket cuisine --> CU
  MA --> F5
  MA --> F6
  MA --> F7
  SA --> F8
  F1 & F2 & F4 -.-> F9
  F5 & F6 -.-> F9
```

### Domaines fonctionnels et modules

| Domaine | Module API | Écrans |
|---|---|---|
| Commandes | `orders` | Caisse |
| Paiements | `payments` | Caisse |
| Sessions de caisse | `cash-sessions` | Caisse, back-office |
| Menu | `menu` | Back-office (édition), caisse (lecture) |
| Personnel | `staff` | Back-office |
| Appareils | `devices` | Back-office |
| Rapports | `reports` | Back-office |
| Restaurants, abonnements | `tenants` | Super-admin |
| Synchronisation | `sync` | Caisse (invisible) |
| Audit | `audit` | Back-office, super-admin |

## Architecture technique

Les briques logicielles et la façon dont elles communiquent.

```mermaid
flowchart TB
  subgraph Restaurant["🏪 Dans le restaurant"]
    direction TB
    POS["apps/pos — Caisse<br/>React + Vite + Tauri 2<br/>Windows · Android"]
    SQLITE[("SQLite local<br/>données + outbox")]
    PRN["🖨️ Imprimante ESC/POS 80 mm"]
    DRAWER["Tiroir-caisse"]
    POS <--> SQLITE
    POS -- USB · réseau · Bluetooth --> PRN
    PRN --> DRAWER
  end

  subgraph Navigateur["💻 Navigateur"]
    WEBUI["Back-office · Super-admin · Site"]
  end

  subgraph Cloud["☁️ Hébergement"]
    direction TB
    WEB["apps/web — Next.js<br/>site · back-office · super-admin"]
    API["apps/api — Hono<br/>REST + OpenAPI · Better Auth"]
    JOBS["Tâches de fond<br/>pg-boss"]
    PG[("PostgreSQL<br/>RLS par restaurant")]
    S3[("Stockage objet S3<br/>photos produits")]
    WEB -- HTTPS JSON --> API
    API --> PG
    JOBS --> PG
    API --> S3
  end

  WEBUI -- HTTPS --> WEB
  POS -- "HTTPS : /sync/push · /sync/pull" --> API
  API -. erreurs .-> SENTRY["Sentry"]
  POS -. erreurs .-> SENTRY
```

### Protocoles et formats

| Échange | Protocole | Format | Authentification |
|---|---|---|---|
| Navigateur → web | HTTPS | HTML / RSC | Cookie de session |
| Web → API | HTTPS | JSON (contrat OpenAPI) | Cookie de session transmis |
| Caisse → API | HTTPS | JSON (lots de mutations) | Jeton d'appareil + employé (PIN) |
| Caisse → imprimante | USB, TCP 9100, Bluetooth | ESC/POS | — |
| API → PostgreSQL | TCP/TLS | SQL (Drizzle) | Rôle applicatif sans contournement RLS |

## Architecture de déploiement

```mermaid
flowchart LR
  DEV["👩‍💻 Développeur"] -- push / PR --> GH["GitHub<br/>dépôt CX"]
  GH --> CI["GitHub Actions<br/>lint · types · tests · build"]
  CI -- main --> WEBH["Hébergeur web<br/>apps/web"]
  CI -- main --> APIH["Hébergeur API<br/>apps/api"]
  APIH --> DB[("PostgreSQL managé<br/>+ sauvegardes chiffrées")]
  CI -- étiquette pos-vX.Y.Z --> REL["Builds signés<br/>.msi Windows · .apk Android"]
  REL -- mise à jour automatique signée --> POSD["Caisses installées"]
```

Trois environnements séparés : `development`, `staging`, `production`.

## Principes

1. **API-first** : toute la logique métier passe par `apps/api`. Le web et la caisse sont des clients. Aucun client n'accède directement à PostgreSQL.
2. **Le serveur fait foi** ; la caisse a une copie locale pour travailler hors ligne.
3. **Logique métier partagée** : les règles (calcul d'un total, d'une remise, du rendu monnaie) sont écrites **une seule fois** dans `packages/domain`, en TypeScript pur, testées, et utilisées par l'API et la caisse.
4. **Séparation stricte des couches** (voir plus bas).
5. **Monolithe modulaire** : une seule API découpée en modules métier, pas de microservices.

## Organisation du monorepo

```
CX/
├── apps/
│   ├── web/          # Next.js : site marketing, back-office, super-admin
│   ├── pos/          # Caisse : React + Vite, emballée par Tauri 2 (Windows, Android) et servie en PWA
│   └── api/          # Hono : API REST + OpenAPI
├── packages/
│   ├── domain/       # Règles métier pures (aucune dépendance à un framework ni à la base)
│   ├── contracts/    # Schémas Zod partagés (entrées/sorties de l'API, événements de synchro)
│   ├── db/           # Schéma Drizzle PostgreSQL, migrations, politiques RLS
│   ├── db-local/     # Schéma Drizzle SQLite de la caisse
│   ├── sync/         # Client de synchronisation (file de mutations, reprise)
│   ├── ui/           # Design system : jetons, composants React (shadcn/ui), icônes
│   ├── printing/     # Mise en page des tickets 80 mm (indépendante du matériel)
│   └── config/       # Configs partagées : tsconfig, lint, formatage
├── docs/             # Documentation de référence (ce dossier)
└── AGENTS.md
```

### Règles de dépendance (vérifiées par l'outillage)

| Paquet | Peut dépendre de |
|---|---|
| `domain` | rien (sauf `contracts` pour les types) |
| `contracts` | `zod` uniquement |
| `db`, `db-local` | `contracts`, `domain` |
| `sync` | `contracts`, `db-local` |
| `ui` | rien de métier |
| `printing` | `contracts`, `domain` |
| `apps/api` | `domain`, `contracts`, `db` |
| `apps/pos` | `domain`, `contracts`, `db-local`, `sync`, `ui`, `printing` |
| `apps/web` | `contracts`, `ui` (jamais `db`) |


```mermaid
flowchart BT
  contracts["packages/contracts<br/>schémas Zod"]
  domain["packages/domain<br/>règles métier pures"]
  db["packages/db<br/>PostgreSQL"]
  dblocal["packages/db-local<br/>SQLite"]
  sync["packages/sync"]
  ui["packages/ui<br/>design system"]
  printing["packages/printing"]
  api["apps/api"]
  pos["apps/pos"]
  web["apps/web"]
  domain --> contracts
  db --> domain
  dblocal --> domain
  sync --> dblocal
  sync --> contracts
  printing --> domain
  api --> db
  api --> domain
  pos --> sync
  pos --> printing
  pos --> ui
  pos --> domain
  web --> ui
  web --> contracts
```

Un `apps/*` ne dépend jamais d'un autre `apps/*`.

Les fichiers de test (`*.test.ts`, `*.test-utils.ts`) et de configuration d'outils (`vitest.config.ts`) peuvent en plus importer les outils de test (Vitest) ; ils ne sont jamais embarqués dans les applications.

## Couches dans l'API

Chaque module métier (`orders`, `menu`, `payments`, `staff`, `cash-sessions`, `reports`, `sync`…) suit la même structure :

```
modules/orders/
├── orders.routes.ts      # HTTP : routes, validation Zod, codes de réponse. Aucune règle métier.
├── orders.service.ts     # Cas d'usage : orchestre domaine + dépôt, gère les transactions.
├── orders.repository.ts  # Accès aux données (Drizzle). Aucune règle métier.
└── orders.test.ts
```


```mermaid
flowchart LR
  REQ["Requête HTTP"] --> R["routes<br/>validation Zod · codes HTTP"]
  R --> S["service<br/>cas d'usage · transaction"]
  S --> D["domain<br/>règles métier pures"]
  S --> RP["repository<br/>Drizzle"]
  RP --> PG[("PostgreSQL")]
```

Flux : `routes → service → (domain + repository)`. Une route n'appelle jamais un repository directement.

## Les trois applications

- **apps/web** : rendu serveur pour le site public (référencement) ; back-office et super-admin en pages authentifiées. Il appelle l'API ; il n'a pas d'accès direct à la base.
  - Le navigateur ne parle qu'au site : Next.js relaie `/api/auth/*` et `/v1/*` vers l'API (`rewrites`, variable `API_URL`). Le cookie de session est ainsi posé sur le domaine du site, sans CORS côté navigateur ; `PUBLIC_URL` de l'API vaut donc l'adresse du **site**.
  - Back-office : pages client (React Query pour les données, React Hook Form + schémas de `@cx/contracts` pour les formulaires). Chaque réponse de l'API est validée par le schéma du contrat.
  - `src/proxy.ts` renvoie vers `/connexion` sans cookie de session ; la vraie vérification reste dans l'API.
- **apps/pos** : application monopage, pensée tactile, qui lit et écrit d'abord dans SQLite local. Le même code tourne dans Tauri (Windows, Android) et, en secours, dans un navigateur (PWA, stockage navigateur, impression limitée).
- **apps/api** : seule porte d'entrée vers PostgreSQL. Expose un contrat OpenAPI généré à partir des schémas Zod.

## Multi-restaurant

Le MVP n'a qu'un restaurant, mais **toutes les données portent un `restaurant_id` dès le premier jour**. Ajouter un deuxième restaurant ne doit demander aucune migration de structure. Les chaînes multi-sites sont hors périmètre.

---
_Dernière révision : 19/12/2026_
