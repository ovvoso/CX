# 04 — Base de données

## Principes

1. **PostgreSQL** sur le serveur, **SQLite** sur la caisse ; schémas décrits avec Drizzle.
2. **Chaque table métier porte `restaurant_id`** (non nul, indexé).
3. **Row-Level Security (RLS)** activée sur toutes les tables métier, en plus du filtrage applicatif : deux barrières.
4. **Identifiants UUIDv7**, générés par le client si besoin (la caisse crée des commandes hors ligne).
5. **Montants en `bigint`**, en unité entière de la monnaie (GNF n'a pas de décimales). Côté TypeScript, ils circulent en `number` entier sûr (voir [09 — Paiements](09-paiements.md)). Chaque montant est accompagné de la devise au niveau du restaurant.
6. **Immutabilité** des ventes validées, paiements et mouvements de caisse : aucune mise à jour ni suppression ; correction par écriture inverse.
7. **Migrations** versionnées (drizzle-kit), jamais de modification manuelle en production.

## Colonnes communes

| Colonne | Type | Rôle |
|---|---|---|
| `id` | `uuid` (v7) | Clé primaire |
| `restaurant_id` | `uuid` | Isolation |
| `created_at` | `timestamptz` | Création (UTC) |
| `updated_at` | `timestamptz` | Dernière modification (UTC) |
| `deleted_at` | `timestamptz` nullable | Suppression logique (référentiels uniquement : produits, catégories, utilisateurs) |
| `version` | `integer` | Incrémentée à chaque modification, sert à la synchronisation |

Toutes les dates sont stockées en **UTC** et affichées dans le fuseau du restaurant (`Africa/Conakry`).

## Modèle de données du MVP

```mermaid
erDiagram
  RESTAURANTS ||--o{ DEVICES : "enregistre"
  RESTAURANTS ||--o{ STAFF_MEMBERS : "emploie"
  RESTAURANTS ||--o{ CATEGORIES : "possède"
  CATEGORIES ||--o{ PRODUCTS : "contient"
  PRODUCTS ||--o{ PRODUCT_OPTIONS : "propose"
  PRODUCT_OPTIONS ||--o{ OPTION_CHOICES : "offre"
  RESTAURANTS ||--o{ CASH_SESSIONS : "ouvre"
  CASH_SESSIONS ||--o{ CASH_MOVEMENTS : "enregistre"
  CASH_SESSIONS ||--o{ ORDERS : "regroupe"
  CASH_SESSIONS ||--o{ PAYMENTS : "encaisse"
  DEVICES ||--o{ ORDERS : "crée"
  STAFF_MEMBERS ||--o{ ORDERS : "saisit"
  ORDERS ||--|{ ORDER_LINES : "contient"
  ORDER_LINES ||--o{ ORDER_LINE_CHOICES : "précise"
  PRODUCTS ||--o{ ORDER_LINES : "copié dans"
  ORDERS ||--o{ PAYMENTS : "réglée par"
  RESTAURANTS ||--o{ AUDIT_LOGS : "trace"

  RESTAURANTS {
    uuid id PK
    text name
    text currency "GNF"
    text timezone "Africa/Conakry"
  }
  DEVICES {
    uuid id PK
    uuid restaurant_id FK
    text name
    text platform "windows | android | web"
    smallint code "1 à 99"
    text token_hash
    timestamptz revoked_at
  }
  STAFF_MEMBERS {
    uuid id PK
    uuid restaurant_id FK
    text full_name
    text role "owner | manager | cashier"
    text pin_hash
    boolean is_active
  }
  CATEGORIES {
    uuid id PK
    uuid restaurant_id FK
    text name
    int sort_order
  }
  PRODUCTS {
    uuid id PK
    uuid restaurant_id FK
    uuid category_id FK
    text name
    bigint price
    text image_key
    boolean is_available
  }
  PRODUCT_OPTIONS {
    uuid id PK
    uuid restaurant_id FK
    uuid product_id FK
    text name "ex. Taille"
    int min_choices
    int max_choices
  }
  OPTION_CHOICES {
    uuid id PK
    uuid restaurant_id FK
    uuid option_id FK
    text name "ex. Grand"
    bigint price_delta
  }
  CASH_SESSIONS {
    uuid id PK
    uuid restaurant_id FK
    uuid device_id FK
    bigint opening_float
    bigint counted_cash
    bigint expected_cash
    bigint variance
    uuid closed_by FK
    timestamptz opened_at
    timestamptz closed_at
  }
  CASH_MOVEMENTS {
    uuid id PK
    uuid restaurant_id FK
    uuid cash_session_id FK
    text kind "float | in | out"
    bigint amount
    text reason
  }
  ORDERS {
    uuid id PK
    uuid restaurant_id FK
    uuid cash_session_id FK
    uuid device_id FK
    uuid staff_member_id FK
    text number "ex. 0042"
    date business_date
    text type "dine_in | takeaway | counter"
    text status "open | paid | cancelled"
    bigint subtotal
    bigint discount
    bigint total
  }
  ORDER_LINES {
    uuid id PK
    uuid restaurant_id FK
    uuid order_id FK
    uuid product_id FK
    text product_name "copié"
    bigint base_price "copié"
    bigint unit_price "copié"
    int quantity
    bigint line_total
  }
  ORDER_LINE_CHOICES {
    uuid id PK
    uuid restaurant_id FK
    uuid order_line_id FK
    text choice_name "copié"
    bigint price_delta "copié"
  }
  PAYMENTS {
    uuid id PK
    uuid restaurant_id FK
    uuid order_id FK
    uuid cash_session_id FK
    uuid staff_member_id FK
    text method "cash | orange_money | mtn_momo"
    bigint amount
    bigint amount_received
    bigint change_given
    text transaction_ref
    text reason "remboursement"
  }
  AUDIT_LOGS {
    uuid id PK
    uuid restaurant_id FK
    text actor_id
    text action
    jsonb before
    jsonb after
    timestamptz at
  }
```

Toutes les tables portent `restaurant_id`. Les colonnes communes (`created_at`, `updated_at`, `version`, et `deleted_at` pour les référentiels) ne sont pas répétées dans le schéma. Tables techniques non dessinées : `receipt_counters` (dernier numéro de ticket par caisse et par jour) et `processed_mutations` (anti-doublon de la synchro).

### Cycle de vie d'une commande

```mermaid
stateDiagram-v2
  [*] --> open : création à la caisse
  open --> open : ajout / retrait de lignes
  open --> paid : somme des paiements = total
  open --> cancelled : annulation avant paiement
  paid --> paid : remboursement (paiement négatif, validation manager)
  paid --> [*]
  cancelled --> [*]
```

### Tables principales

- **restaurants** : nom, adresse, téléphone, devise (`GNF`), fuseau, mentions du ticket.
- **devices** : poste de caisse autorisé (nom, plateforme, date d'enregistrement, révoqué ou non).
- **staff_members** : nom, rôle (`owner`, `manager`, `cashier`), code PIN haché, actif.
- **categories** : nom, ordre d'affichage, couleur, actif.
- **products** : catégorie, nom, prix (`bigint`), photo (`image_key` : clé dans le stockage S3, jamais une adresse, ADR 0009), disponible, ordre.
- **product_options** / **option_choices** : ex. « Taille » → « Grand (+5 000) ».
- **orders** : numéro lisible, type (`dine_in`, `takeaway`, `counter`), statut (`open`, `paid`, `cancelled`), totaux figés, `device_id`, `staff_member_id`, `cash_session_id`.
- **order_lines** : produit, **nom et prix copiés au moment de la vente** (le menu peut changer après), quantité, total de ligne.
- **payments** : commande, session de caisse où l'argent est entré ou sorti, méthode (`cash`, `orange_money`, `mtn_momo`), montant, montant reçu et rendu (espèces), référence de transaction (mobile money).
- **cash_sessions** / **cash_movements** : fond de caisse, encaissements, retraits, montant compté à la clôture, écart.
- **audit_logs** : qui, quoi, quand, depuis quel appareil, avant/après (voir sécurité).

### Règles

- Une commande `paid` ou `cancelled` est figée. Une annulation après paiement crée un remboursement (paiement négatif) et un journal d'audit.
- Les totaux d'une commande sont recalculés par `packages/domain` côté serveur ; le serveur refuse une commande dont les totaux envoyés ne correspondent pas.
- Les numéros de ticket sont séquentiels par caisse et par jour, préfixés par le code de la caisse ; hors ligne, la caisse les attribue elle-même et le serveur fait avancer `receipt_counters` jusqu'au dernier reçu.

## Isolation (RLS)

```mermaid
sequenceDiagram
  participant C as Client (caisse ou web)
  participant A as API
  participant P as PostgreSQL
  C->>A: requête + session / jeton d'appareil
  A->>A: identifie le restaurant et le rôle
  A->>P: BEGIN · SET LOCAL app.restaurant_id = '…'
  A->>P: SELECT … (filtré par l'application)
  P->>P: politique RLS : restaurant_id = app.restaurant_id
  P-->>A: lignes de CE restaurant uniquement
  A->>P: COMMIT
  A-->>C: réponse
```

- Chaque requête de l'API ouvre une transaction et fixe `app.restaurant_id` (`SET LOCAL`).
- Les politiques RLS n'autorisent que les lignes de ce restaurant.
- Le rôle PostgreSQL de l'application n'est **pas** propriétaire des tables et ne contourne pas RLS.
- Le super-admin passe par un rôle distinct, journalisé.
- Des tests automatisés vérifient qu'un restaurant ne peut jamais lire les données d'un autre.

## Base locale (caisse)

- Côté serveur, la table technique `processed_mutations` (id de mutation, appareil, date, résultat) garantit qu'une mutation n'est appliquée qu'une fois.
- Côté caisse (SQLite, `packages/db-local`, [ADR 0010](adr/0010-journal-local-unique.md)) : un **journal d'actions** `journal` (position, id de mutation, type, charge utile JSON, heure, statut `pending` / `sent` / `rejected`, essais, erreur) et une table `key_values` (curseur de synchro, référentiels reçus, compteur de tickets). Chaque action est **une seule insertion**, qui sert aussi de file d'envoi : pas de transaction à répartir sur plusieurs appels. L'état du jour se recalcule depuis le journal. Migrations dans `migrations.ts`, version gardée dans `PRAGMA user_version`.
- File d'impression `print_jobs` (migration 2, docs/08) : position, id, libellé, description du ticket en JSON, date, statut `pending` / `printed` / `failed`, essais, erreur. Elle ne part jamais au serveur.
- Clés de `key_values` utilisées par la caisse : `sync.cursor`, `sync.lastSyncAt`, `ref.menu`, `ref.staff`, `ref.restaurant`, `ref.timezone` (JSON revalidé par Zod à la lecture) et `receipt.counter` (`{ businessDate, lastNumber }`).
- Voir [07 — Hors ligne et synchronisation](07-synchronisation-hors-ligne.md).

## Mise en œuvre (étape 2a)

Code : [`packages/db`](../packages/db). Schéma Drizzle dans `src/schema/`, migrations dans `migrations/`.

| Mécanisme | Comment |
|---|---|
| Restaurant courant | `withRestaurant(db, restaurantId, travail)` ouvre une transaction et exécute `set_config('app.restaurant_id', …, true)` ; la valeur disparaît à la fin de la transaction. |
| RLS | Activée **et forcée** (`FORCE ROW LEVEL SECURITY`) sur les 16 tables : même le propriétaire des tables y est soumis. Politique unique : `restaurant_id = cx_current_restaurant()` en lecture et en écriture. Sans restaurant courant, aucune ligne n'est visible. |
| Références entre restaurants | Toutes les clés étrangères sont **composites** `(restaurant_id, id)` : impossible de pointer vers la donnée d'un autre restaurant, même si PostgreSQL vérifie les clés étrangères sans RLS. |
| Immuabilité | Triggers : `payments`, `cash_movements`, `audit_logs`, `processed_mutations`, `order_line_choices` refusent toute modification ou suppression (`IMMUTABLE_RECORD`). Une commande payée ou annulée et ses lignes sont figées (`ORDER_SETTLED`). |
| Cohérence | Contraintes `CHECK` : total = sous-total − remise, ligne = prix × quantité, quantité 1–999, prix ≥ 0, référence obligatoire en mobile money, motif obligatoire pour un remboursement, clôture complète (compté, attendu, écart = compté − attendu). |
| Numéros de ticket | Uniques par restaurant et par jour (`orders_number_per_day`) ; `receipt_counters` garde le dernier numéro par caisse et par jour ; `devices.code` (1 à 99) sert de préfixe : `01-0042` = caisse 1, 42ᵉ ticket du jour. La journée est celle du fuseau du restaurant. |
| Montants | `bigint` en base, lus en `number` entier par Drizzle (`mode: "number"`). |

Tests : `packages/db/src/database.test.ts` (isolation, références croisées, immuabilité, contraintes), sur un vrai PostgreSQL avec un rôle non superutilisateur.

## Identité et accès (étape 2b)

Migration `0002_identite_et_membres.sql`. Ces tables sont **hors RLS** : on les lit avant de connaître le restaurant, et seul le module d'authentification de l'API y accède (voir [06 — Sécurité](06-securite.md)).

```mermaid
erDiagram
  AUTH_USERS ||--o{ AUTH_SESSIONS : "ouvre"
  AUTH_USERS ||--o{ AUTH_ACCOUNTS : "s'identifie par"
  AUTH_USERS ||--o{ RESTAURANT_MEMBERS : "appartient à"
  RESTAURANTS ||--o{ RESTAURANT_MEMBERS : "accorde l'accès"
  RESTAURANT_MEMBERS {
    uuid id PK
    uuid restaurant_id FK
    text user_id FK
    text role "owner | manager"
  }
```

- **auth_users**, **auth_sessions**, **auth_accounts**, **auth_verifications** : tables de Better Auth (identifiants texte, mot de passe haché en Argon2id dans `auth_accounts.password`).
- **restaurant_members** : un compte back-office, un restaurant, un rôle ; unique par couple restaurant + compte.
- **audit_logs.actor_id** passe de `uuid` à `text`, pour accepter les identifiants des comptes Better Auth.
- Les caissiers ne sont pas des comptes : ils restent dans `staff_members` (PIN), sous RLS.

## Paiements par session (étape 2c)

Migration `0003_paiements_par_session.sql` : `payments.cash_session_id` (obligatoire, clé étrangère composite). Un remboursement fait aujourd'hui sur une commande d'hier sort du tiroir d'aujourd'hui : le rattacher à la session de la commande fausserait les deux clôtures. Le résumé de session additionne donc les paiements **de la session**, pas ceux de ses commandes.

## Migrations

- Appliquées par `pnpm --filter @cx/db db:migrate` (sur `DATABASE_URL`) ; les tests d'intégration les appliquent eux-mêmes sur leur base jetable.
- Générées par `pnpm --filter @cx/db db:generate` à partir du schéma ; les politiques RLS et triggers sont écrits à la main dans une migration SQL dédiée (`db:custom`), relue ligne à ligne.
- Une migration par PR qui change le schéma, relue avec attention.
- Migrations **compatibles avec la version précédente** de l'application (ajouter avant de supprimer ; renommer en deux temps).
- Jamais de suppression de colonne contenant des données sans sauvegarde vérifiée.

---
_Dernière révision : 19/12/2026 (étape 2a : schéma, RLS, immuabilité)_
