# @cx/pos

Caisse (React + Vite, emballée par Tauri 2 pour Windows et Android, ADR 0002).

- **Dépend de** : `@cx/contracts`, `@cx/domain`, `@cx/db-local`, `@cx/sync`, `@cx/ui`, `@cx/printing`. Parle à l'API avec son jeton d'appareil, jamais avec une session web.
- **Écrans** : `#/activation` (code d'activation du back-office), `#/` (choix de l'employé puis PIN), `#/vente` (ouverture de caisse si besoin, puis vente et encaissement).
- **Pièces** : `lib/session.ts` (état Zustand), `lib/vault.ts` (coffre du jeton), `lib/pin.ts` (vérification Argon2id locale), `lib/lockout.ts` (blocage après 5 PIN ratés), `router.tsx` (TanStack Router, adresses en `#/…`), `lib/cart.ts` et `lib/cart-store.ts` (panier, lignes calculées par `@cx/domain`), `lib/cash.ts` (montants proposés en un appui), `components/checkout-dialog.tsx` (encaissement).
- **Vente** : la commande est créée sur le serveur au premier paiement, avec un identifiant fixé dès le début de la vente : un envoi refait ne crée pas de doublon. Paiement mixte possible (ex. Orange Money puis espèces). L'API recalcule le total et refuse un écart.

## Mode démo

« Essayer en démo » sur l'écran d'activation ouvre la caisse sans code ni serveur : `lib/demo/demo-data.ts` (caisse, deux employés, menu fictifs) et `lib/demo/demo-api.ts` (répond aux mêmes adresses que l'API, avec les règles de `@cx/domain`, ventes gardées dans le stockage local). `posRequest` y bascule quand le jeton est `demo`. PIN : Mamadou Bah 2580, Kadiatou Sylla 1379. « Quitter la démo » efface tout et revient à l'activation.

## Lancer en local

1. API et back-office lancés (voir `apps/web/README.md`), avec `http://localhost:5173` (et pour l'application native `tauri://localhost,http://tauri.localhost`) dans `CORS_ORIGINS` de l'API.
2. Dans le back-office : ajouter des employés (Personnel), puis une caisse (Caisses) et copier son code d'activation.
3. `pnpm --filter @cx/pos dev`, ouvrir http://localhost:5173 et coller le code. L'adresse de l'API se change avec `VITE_API_URL` (par défaut `http://localhost:3000`).

## Application installée (Tauri 2)

Le même code est emballé dans une application native (`src-tauri/`). Le jeton d'appareil y est rangé dans le coffre du système (`src-tauri/src/vault.rs` : Gestionnaire d'identification sous Windows, dossier privé de l'application sous Android) ; `lib/vault.ts` choisit le coffre selon l'environnement.

- Prérequis : Rust stable (`rustup`), et sous Windows les outils de build C++ de Visual Studio et WebView2 (déjà présent sur Windows 10/11).
- `pnpm --filter @cx/pos tauri dev` : fenêtre native branchée sur le serveur Vite.
- `pnpm --filter @cx/pos tauri build` : installateurs `.msi` et `.exe` dans `src-tauri/target/release/bundle/`. Pour viser l'API de production : `VITE_API_URL=https://… pnpm --filter @cx/pos tauri build`.
- La CI (« Caisse Windows ») construit les installateurs sur Windows et les joint au run pendant 14 jours. Ils ne sont pas encore signés (étape 8) : Windows affiche un avertissement SmartScreen.
- L'identifiant `com.cxcaisse.app` est provisoire, lié au choix du nom de domaine.
- Android : `pnpm --filter @cx/pos tauri android init` puis `tauri android build --apk --target aarch64 armv7` (prérequis : SDK et NDK Android, `ANDROID_HOME` et `NDK_HOME`, Java 17). Le projet Android (`src-tauri/gen/android`) est généré, pas versionné.
- La CI (« Caisse Android ») construit un APK universel (tablettes ARM 64 et 32 bits) et le signe avec une clé de test jetable : il s'installe pour essayer (autoriser les sources inconnues), mais chaque nouvelle version demande de désinstaller la précédente. La vraie signature arrive à l'étape 8.

## Commandes

- `pnpm --filter @cx/pos dev` / `build` / `preview`.
- `pnpm typecheck`, `pnpm test` (depuis la racine).
