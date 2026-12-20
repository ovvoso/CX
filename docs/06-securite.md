# 06 — Sécurité

Référence : OWASP ASVS (niveau 2) et OWASP Top 10.

## Authentification

- **Back-office et super-admin** : e-mail + mot de passe (Better Auth), hachage Argon2id, sessions en cookie `HttpOnly`, `Secure`, `SameSite=Lax`. Double authentification obligatoire pour le super-admin, recommandée pour les propriétaires.
- **Caisse** : l'appareil s'authentifie d'abord (enregistrement par un manager, jeton d'appareil stocké dans le coffre sécurisé du système). Ensuite, chaque employé se connecte par **code PIN** (4 à 6 chiffres) pour changer d'utilisateur en une seconde.
- PIN hachés (Argon2id) ; verrouillage temporaire après 5 essais ratés.
- Hors ligne, la caisse vérifie les PIN avec la copie locale hachée.
- Verrouillage automatique de la caisse après inactivité (durée réglable).

### Mise en service d'une caisse puis connexion d'un employé

```mermaid
sequenceDiagram
  autonumber
  actor M as Manager
  actor C as Caissier
  participant P as Caisse
  participant K as Coffre sécurisé du système
  participant A as API
  M->>P: se connecte (e-mail + mot de passe)
  P->>A: demande d'enregistrement de l'appareil
  A-->>P: jeton d'appareil (révocable)
  P->>K: stocke le jeton
  A-->>P: liste du personnel avec PIN hachés
  Note over P: Ensuite, chaque jour, même hors ligne
  C->>P: saisit son PIN
  P->>P: vérifie le hachage localement (5 essais max)
  P-->>C: session caissier ouverte
  P->>A: chaque envoi porte jeton d'appareil + id employé
```

### Mise en œuvre (API, étape 2)

- **Comptes du back-office** : Better Auth, e-mail + mot de passe (10 à 128 caractères), haché en **Argon2id** (`@node-rs/argon2`, 19 Mio, 2 passes). Routes sous `/api/auth/*`. Télémétrie de Better Auth désactivée.
- **Rattachement aux restaurants** : table `restaurant_members` (rôle `owner` ou `manager`). Chaque route d'un restaurant (`/v1/restaurants/{restaurantId}/…`) vérifie l'appartenance et le rôle avant tout accès ; sinon 401 ou 403.
- **Tables hors RLS** : `auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications` et `restaurant_members`. On les lit *avant* de connaître le restaurant ; seul le module d'authentification de l'API y accède. Toutes les autres tables restent sous RLS.
- **Création d'un restaurant** : pas de route publique. Le script `pnpm --filter @cx/api restaurant:create "<nom>" <e-mail>` crée le restaurant et en fait propriétaire un compte déjà inscrit (en attendant le super-admin).
- **Jeton d'appareil** : `cxd.<restaurantId>.<deviceId>.<secret>`, secret de 256 bits aléatoires. Il n'est montré **qu'une fois**, à l'enregistrement ; la base ne garde que son SHA-256, comparé en temps constant. Le restaurant et l'appareil lisibles dans le jeton servent seulement à retrouver la caisse sous RLS : un jeton présenté avec un autre restaurant est refusé.
- **Révocation** : `POST /v1/restaurants/{restaurantId}/devices/{deviceId}/revoke`. Le jeton est refusé dès la requête suivante (`401 DEVICE_REVOKED`).
- **PIN du personnel** : 4 à 6 chiffres, les codes évidents (1111, 1234, 9876…) sont refusés. Seul le propriétaire ajoute, modifie ou retire un employé et change son PIN ; le manager consulte la liste. Le PIN est haché en Argon2id avant d'entrer en base et n'est jamais renvoyé.
- **PIN à la caisse** : `GET /v1/device/staff` (jeton d'appareil) renvoie le personnel actif avec les PIN **hachés** ; la caisse vérifie le PIN elle-même (Argon2id compilé en WebAssembly, `hash-wasm`), en ligne comme hors ligne : le PIN ne quitte jamais l'appareil. Au 5e échec de suite, la caisse se bloque 1 minute, puis 2, 4… jusqu'à 15 minutes ; un PIN correct remet le compteur à zéro. Le blocage survit à un redémarrage de l'application.
- **Photos des produits** (ADR 0009) : le format est reconnu par les premiers octets du fichier (JPEG, PNG ou WebP ; jamais SVG, qui peut contenir du script), 2 Mo au plus, quel que soit le type annoncé. La clé est créée par le serveur (`restaurants/<id>/products/<id>/<uuid>.webp`) : le client ne choisit jamais le chemin. Les clés d'accès S3 sont des secrets (variables `S3_*`).
- **Audit** : `restaurant.created`, `device.registered`, `device.revoked`, `category.*`, `product.*` (dont `product.price_changed` avec l'ancien et le nouveau prix, et `product.photo_changed` avec l'ancienne et la nouvelle clé), `staff.created`, `staff.updated`, `staff.role_changed`, `staff.pin_reset`, `staff.deleted`. Le PIN et son hachage n'y figurent jamais.
- **Actions de la caisse** : chaque envoi porte l'employé qui agit ; l'API vérifie qu'il existe et qu'il est actif. Remise, remboursement et écart de caisse exigent en plus un manager ou le propriétaire (`approvedBy`), sinon `403 MANAGER_APPROVAL_REQUIRED`. Tracé : `cash_session.opened`, `cash_session.closed`, `cash_session.variance`, `cash_movement.in|out`, `order.created`, `order.discount_applied`, `order.cancelled`, `payment.recorded`, `order.refunded` (acteur : l'employé, avec l'appareil). `audit_logs.actor_id` est un texte, car les identifiants de comptes Better Auth ne sont pas des UUID.

### Défense en profondeur

```mermaid
flowchart LR
  U["Requête"] --> T["HTTPS / HSTS"]
  T --> RL["Limitation de débit"]
  RL --> AU["Authentification<br/>session ou jeton d'appareil"]
  AU --> Z["Validation Zod"]
  Z --> RB["Contrôle du rôle"]
  RB --> AP["Filtre restaurant_id<br/>(application)"]
  AP --> RLS["RLS PostgreSQL"]
  RLS --> AUD["Journal d'audit"]
```

## Autorisations (rôles)

| Action | Caissier | Manager | Propriétaire | Super-admin |
|---|---|---|---|---|
| Prendre une commande, encaisser | ✅ | ✅ | ✅ | — |
| Annuler une ligne avant paiement | ✅ | ✅ | ✅ | — |
| Annuler / rembourser une commande payée | ❌ (code manager) | ✅ | ✅ | — |
| Appliquer une remise | ❌ (code manager) | ✅ | ✅ | — |
| Ouvrir / clôturer la caisse | ✅ | ✅ | ✅ | — |
| Modifier le menu et les prix | ❌ | ✅ | ✅ | — |
| Gérer le personnel | ❌ | ❌ | ✅ | — |
| Voir les rapports | ❌ | ✅ | ✅ | — |
| Gérer les restaurants et abonnements | — | — | — | ✅ |

Les autorisations sont vérifiées **côté serveur** (et côté caisse pour l'affichage). Le refus est la règle par défaut.

## Journal d'audit

Enregistré pour : connexion, changement d'utilisateur, annulation, remboursement, remise, modification de prix, ouverture/clôture de caisse, écart de caisse, modification de rôle, action du super-admin. Le journal est en **ajout seul** (aucune modification ni suppression).

## API

- HTTPS uniquement (TLS 1.2+), HSTS.
- Validation Zod de toutes les entrées ; rejet des champs inconnus. Une entrée invalide renvoie `400 VALIDATION_ERROR` avec la liste des champs en cause.
- Limitation de débit sur la connexion et les PIN.
- En-têtes de sécurité (CSP, X-Content-Type-Options, Referrer-Policy), posés par `secureHeaders` de Hono.
- CORS limité aux origines listées dans `CORS_ORIGINS`, cookies autorisés uniquement pour elles.
- Requêtes SQL uniquement via Drizzle (requêtes paramétrées).
- Messages d'erreur sans détail technique côté client.

## Secrets

- Jamais dans le code, jamais dans Git. `.env` ignoré ; `.env.example` sans valeurs réelles.
- Secrets de production dans le gestionnaire de l'hébergeur.
- Analyse automatique des secrets en CI.
- Rotation immédiate de tout secret exposé.

## Caisse (application installée)

- Mises à jour signées (Tauri updater) ; refuser une mise à jour non signée. Une version se publie en poussant une étiquette `pos-vX.Y.Z` (workflow « Caisse versions ») : la CI signe l'installateur Windows avec la clé privée de mise à jour (secret GitHub `TAURI_SIGNING_PRIVATE_KEY` et son mot de passe) et publie `latest.json`. La caisse n'accepte un installateur que si sa signature correspond à la clé publique intégrée à la construction (variable `TAURI_UPDATER_PUBKEY`). Perdre la clé privée oblige à réinstaller chaque caisse à la main ; elle se garde hors du dépôt, dans un coffre de mots de passe.
- La caisse cherche une version au démarrage puis toutes les 6 h ; elle ne l'installe jamais seule : seul un manager la lance, panier vide. Permissions limitées à `updater:default` et `process:allow-restart`, sur ordinateur seulement.
- Android : pas de mise à jour automatique au pilote. L'APK publié est signé avec la clé de publication (secret `ANDROID_KEYSTORE_BASE64`, mot de passe et alias) : la même d'une version à l'autre, ce qui permet d'installer une nouvelle version par-dessus l'ancienne sans perdre les données. La perdre oblige à désinstaller, donc à perdre les ventes non envoyées.
- Installateur Windows non signé par un certificat de code au pilote : Windows affiche un avertissement SmartScreen à la première installation. Les mises à jour, elles, restent vérifiées par la signature Tauri.
- Permissions Tauri minimales (liste blanche).
- Base SQLite dans le dossier applicatif ; jeton d'appareil dans le coffre du système. Sous Windows, c'est le Gestionnaire d'identification (service `cx-caisse`) ; sous Android, un fichier du dossier privé de l'application, que les autres applications ne peuvent pas lire. Le code natif refuse d'enregistrer ce qui n'a pas la forme d'un jeton. En mode navigateur (PWA de secours, développement), le jeton reste dans le stockage local du navigateur : ce mode ne sert qu'en dépannage.
- L'interface n'a accès qu'aux trois commandes du coffre (lire, écrire, effacer), aux permissions `core:default`, à la base locale (`sql:default`, `sql:allow-execute` : ouvrir, lire et écrire les bases SQLite du dossier de l'application) et à trois commandes d'impression (docs/08) : ni fichiers, ni shell.
- Impression : `printer_send_network` ouvre une connexion TCP vers l'adresse et le port réglés pour l'imprimante (5 s au plus) ; `printer_send_windows` passe les octets au spouleur Windows ; `printer_list_windows` liste les imprimantes installées. Le code natif refuse un envoi vide ou de plus de 512 Kio, une adresse ou un nom invalide. Les réglages de l'imprimante ne s'ouvrent qu'à un manager ou au propriétaire.
- CSP de la fenêtre : scripts et styles de l'application seulement (avec `wasm-unsafe-eval`, nécessaire au WebAssembly qui vérifie les PIN ; il n'autorise pas `eval`) ; appels réseau vers l'API en HTTPS (et `localhost:3000` pour le développement) ; images en HTTPS (photos des produits).
- Un jeton refusé par l'API (caisse révoquée) est effacé et la caisse revient à l'écran d'activation. Sa base locale reste sur le disque : une base par caisse activée (`cx-<id de la caisse>.db`), pour ne jamais envoyer les ventes d'une caisse avec le jeton d'une autre.
- **Mode démo** (« Essayer en démo » sur l'écran d'activation) : la caisse répond elle-même avec un menu et des employés fictifs, sans jeton ni réseau. Il n'ouvre aucun accès au serveur ni aux données d'un restaurant ; ses ventes restent dans une base à part du navigateur (`cx-demo`, même dans l'application installée) et sont effacées en quittant la démo. Un bandeau permanent le signale.
- Un appareil perdu ou volé est révoqué depuis le back-office.

## Chaîne d'approvisionnement

- Dépendances verrouillées, mises à jour par PR (Dependabot ou Renovate).
- Les scripts d'installation des dépendances sont bloqués par défaut ; seuls les paquets listés dans `allowBuilds` (`pnpm-workspace.yaml`) peuvent en exécuter (aujourd'hui : `esbuild`). Ajouter un paquet à cette liste se justifie dans la PR.
- pnpm refuse par défaut une version publiée depuis moins de quelques jours (`minimumReleaseAge`). Une exception, listée dans `minimumReleaseAgeExclude` avec sa version exacte, se justifie dans la PR (aujourd'hui : `better-auth` 1.7.31 et ses sous-paquets, version retenue à l'étape 2 et publiée trop récemment pour la règle par défaut ; l'exception tombe d'elle-même une fois le délai passé).
- Audit des vulnérabilités en CI ; une vulnérabilité critique bloque la fusion.
- Branche `main` protégée : PR, revue et CI verte obligatoires.

## Signaler une faille

Voir `SECURITY.md` à la racine du dépôt.

---
_Dernière révision : 20/12/2026_
