# 01 — Architecture

## Vue d'ensemble

```
                 ┌──────────────────────────── Internet ────────────────────────────┐
                 │                                                                   │
┌──────────────┐ │  ┌───────────────────────┐        ┌───────────────────────────┐  │
│ Caisse       │ │  │ apps/web (Next.js)    │        │ apps/api (Hono, REST)     │  │
│ apps/pos     │◄┼─►│ site, back-office,     │◄──────►│ OpenAPI, auth, synchro,   │  │
│ Tauri 2      │ │  │ super-admin           │        │ logique métier            │  │
│ Windows /    │ │  └───────────────────────┘        └─────────────┬─────────────┘  │
│ Android      │ │                                                  │                │
│ SQLite local │◄┼──────────── synchro (HTTPS) ─────────────────────┤                │
└──────────────┘ │                                    ┌─────────────▼─────────────┐  │
       │         │                                    │ PostgreSQL (RLS)          │  │
  Imprimante     │                                    └───────────────────────────┘  │
  ESC/POS 80 mm  └───────────────────────────────────────────────────────────────────┘
```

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

Un `apps/*` ne dépend jamais d'un autre `apps/*`.

## Couches dans l'API

Chaque module métier (`orders`, `menu`, `payments`, `staff`, `cash-sessions`, `reports`, `sync`…) suit la même structure :

```
modules/orders/
├── orders.routes.ts      # HTTP : routes, validation Zod, codes de réponse. Aucune règle métier.
├── orders.service.ts     # Cas d'usage : orchestre domaine + dépôt, gère les transactions.
├── orders.repository.ts  # Accès aux données (Drizzle). Aucune règle métier.
└── orders.test.ts
```

Flux : `routes → service → (domain + repository)`. Une route n'appelle jamais un repository directement.

## Les trois applications

- **apps/web** : rendu serveur pour le site public (référencement) ; back-office et super-admin en pages authentifiées. Il appelle l'API ; il n'a pas d'accès direct à la base.
- **apps/pos** : application monopage, pensée tactile, qui lit et écrit d'abord dans SQLite local. Le même code tourne dans Tauri (Windows, Android) et, en secours, dans un navigateur (PWA, stockage navigateur, impression limitée).
- **apps/api** : seule porte d'entrée vers PostgreSQL. Expose un contrat OpenAPI généré à partir des schémas Zod.

## Multi-restaurant

Le MVP n'a qu'un restaurant, mais **toutes les données portent un `restaurant_id` dès le premier jour**. Ajouter un deuxième restaurant ne doit demander aucune migration de structure. Les chaînes multi-sites sont hors périmètre.

---
_Dernière révision : 19/12/2026_
