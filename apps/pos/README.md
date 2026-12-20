# @cx/pos

Caisse (React + Vite, emballée par Tauri 2 pour Windows et Android, ADR 0002).

- **Dépend de** : `@cx/contracts`, `@cx/domain`, `@cx/db-local`, `@cx/sync`, `@cx/ui`, `@cx/printing`. Parle à l'API avec son jeton d'appareil, jamais avec une session web.
- **Écrans** : `#/activation` (code d'activation du back-office), `#/` (choix de l'employé puis PIN), `#/vente` (ouverture de caisse si besoin, puis vente et encaissement).
- **Pièces** : `lib/session.ts` (état Zustand), `lib/vault.ts` (coffre du jeton), `lib/pin.ts` (vérification Argon2id locale), `lib/lockout.ts` (blocage après 5 PIN ratés), `router.tsx` (TanStack Router, adresses en `#/…`), `lib/cart.ts` et `lib/cart-store.ts` (panier, lignes calculées par `@cx/domain`), `lib/cash.ts` (montants proposés en un appui), `components/checkout-dialog.tsx` (encaissement), `lib/local/` (base locale et synchro : `caisse.ts` gestes de la caisse, `day.ts` état du jour, `store.ts` démarrage et état Zustand, `transport.ts` appels `/sync/push` et `/sync/pull`, `sqljs-executor.ts` et `tauri-executor.ts` accès SQLite), `components/sync-indicator.tsx` (indicateur et actions refusées), `lib/printing/` (impression : `settings.ts` branchement de l'imprimante, `queue.ts` file d'impression, `drivers.ts` pilotes, `browser-print.ts` impression du système), `components/printer-settings.tsx` et `components/print-status.tsx`, `components/sales-dialog.tsx` (ventes de la session et réimpression), `components/close-session.tsx` (clôture : comptage, écart, PIN du manager, rapport).
- **Vente, hors ligne compris** (docs/07, ADR 0010) : au premier paiement, la vente est écrite dans le journal local avec ses prix et son numéro de ticket (`01-0042`), puis chaque paiement. Rien n'attend le réseau : le moteur `@cx/sync` envoie les actions quand il peut. Identifiants fixés dès le début de la vente : un geste refait ne crée pas de doublon. Paiement mixte possible (ex. Orange Money puis espèces). Menu et personnel viennent de `/sync/pull` et restent sur la caisse.
- **Fin de session** : « Ventes » liste les ventes de la session et réimprime un reçu (duplicata) ; « Clôturer » compte les espèces, demande un motif et le PIN d'un manager en cas d'écart, puis imprime le rapport de clôture (docs/09).

## Mode démo

« Essayer en démo » sur l'écran d'activation ouvre la caisse sans code ni serveur : `lib/demo/demo-data.ts` (caisse, deux employés, menu fictifs) et `lib/demo/demo-transport.ts` (serveur imité : accepte les actions, fournit menu et employés). La caisse fonctionne exactement comme en vrai, journal local compris, dans une base à part (`cx-demo`). « Simuler une coupure » coupe ce serveur imité. PIN : Mamadou Bah 2580, Kadiatou Sylla 1379. « Quitter la démo » efface tout et revient à l'activation.

## Lancer en local

1. API et back-office lancés (voir `apps/web/README.md`), avec `http://localhost:5173` (et pour l'application native `tauri://localhost,http://tauri.localhost`) dans `CORS_ORIGINS` de l'API.
2. Dans le back-office : ajouter des employés (Personnel), puis une caisse (Caisses) et copier son code d'activation.
3. `pnpm --filter @cx/pos dev`, ouvrir http://localhost:5173 et coller le code. L'adresse de l'API se change avec `VITE_API_URL` (par défaut `http://localhost:3000`).

## Application installée (Tauri 2)

Le même code est emballé dans une application native (`src-tauri/`). Le jeton d'appareil y est rangé dans le coffre du système (`src-tauri/src/vault.rs` : Gestionnaire d'identification sous Windows, dossier privé de l'application sous Android) ; `lib/vault.ts` choisit le coffre selon l'environnement.

- Prérequis : Rust stable (`rustup`), et sous Windows les outils de build C++ de Visual Studio et WebView2 (déjà présent sur Windows 10/11).
- `pnpm --filter @cx/pos tauri dev` : fenêtre native branchée sur le serveur Vite.
- `pnpm --filter @cx/pos tauri build` : installateurs `.msi` et `.exe` dans `src-tauri/target/release/bundle/`. Pour viser l'API de production : `VITE_API_URL=https://… pnpm --filter @cx/pos tauri build`.
- La CI (« Caisse Windows ») construit les installateurs sur Windows et les joint au run pendant 14 jours, pour essayer. Ils ne contiennent pas la mise à jour automatique : seules les versions publiées (ci-dessous) l'ont.
- L'identifiant `com.cxcaisse.app` est provisoire, lié au choix du nom de domaine.
- Android : `pnpm --filter @cx/pos tauri android init` puis `tauri android build --apk --target aarch64 armv7` (prérequis : SDK et NDK Android, `ANDROID_HOME` et `NDK_HOME`, Java 17). Le projet Android (`src-tauri/gen/android`) est généré, pas versionné.
- La CI (« Caisse Android ») construit un APK universel (tablettes ARM 64 et 32 bits) et le signe avec une clé de test jetable : il s'installe pour essayer (autoriser les sources inconnues), mais chaque nouvelle version demande de désinstaller la précédente. Les versions publiées (ci-dessous) utilisent la vraie clé.

## Publier une version

Le workflow « Caisse versions » part quand on pousse une étiquette `pos-vX.Y.Z` (par exemple `git tag pos-v0.2.0 && git push origin pos-v0.2.0`). Il construit l'installateur Windows et l'APK Android visant l'API en ligne, les signe, et crée une version GitHub avec `latest.json`. Les caisses Windows la voient en moins de 6 h ; un manager l'installe depuis le bouton « Mise à jour » de l'écran de vente (panier vide), et la caisse redémarre. Sur Android, on installe le nouvel APK par-dessus l'ancien.

À faire une seule fois, dans GitHub (Settings › Secrets and variables › Actions) :

1. Clé de mise à jour : `pnpm --filter @cx/pos tauri signer generate -w ~/.tauri/cx-caisse.key` (choisir un mot de passe). Secrets `TAURI_SIGNING_PRIVATE_KEY` (contenu du fichier `.key`) et `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` ; variable `TAURI_UPDATER_PUBKEY` (contenu du fichier `.key.pub`).
2. Clé Android : `keytool -genkeypair -keystore cx-caisse.jks -alias cx-caisse -keyalg RSA -keysize 4096 -validity 10000`. Secrets `ANDROID_KEYSTORE_BASE64` (`base64 -w0 cx-caisse.jks`), `ANDROID_KEYSTORE_PASSWORD` et `ANDROID_KEY_ALIAS` (`cx-caisse`).
3. Variable `CX_API_URL` : adresse de l'API en ligne (`https://…`).

Garder les deux clés et leurs mots de passe hors du dépôt, dans un coffre de mots de passe : les perdre oblige à réinstaller chaque caisse (docs/06). Les versions de la caisse portent leur propre étiquette : la « dernière version » GitHub doit rester une version de la caisse.

## Commandes

- `pnpm --filter @cx/pos dev` / `build` / `preview`.
- `pnpm typecheck`, `pnpm test` (depuis la racine).
