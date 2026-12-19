# @cx/pos

Caisse (React + Vite, emballée par Tauri 2 pour Windows et Android, ADR 0002).

- **Dépend de** : `@cx/contracts`, `@cx/domain`, `@cx/db-local`, `@cx/sync`, `@cx/ui`, `@cx/printing`. Parle à l'API avec son jeton d'appareil, jamais avec une session web.
- **Écrans** : `#/activation` (code d'activation du back-office), `#/` (choix de l'employé puis PIN), `#/vente`.
- **Pièces** : `lib/session.ts` (état Zustand), `lib/vault.ts` (coffre du jeton), `lib/pin.ts` (vérification Argon2id locale), `lib/lockout.ts` (blocage après 5 PIN ratés), `router.tsx` (TanStack Router, adresses en `#/…`).

## Lancer en local

1. API et back-office lancés (voir `apps/web/README.md`), avec `http://localhost:5173` dans `CORS_ORIGINS` de l'API.
2. Dans le back-office : ajouter des employés (Personnel), puis une caisse (Caisses) et copier son code d'activation.
3. `pnpm --filter @cx/pos dev`, ouvrir http://localhost:5173 et coller le code. L'adresse de l'API se change avec `VITE_API_URL` (par défaut `http://localhost:3000`).

## Commandes

- `pnpm --filter @cx/pos dev` / `build` / `preview`.
- `pnpm typecheck`, `pnpm test` (depuis la racine).
