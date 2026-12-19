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
    text image_url
    boolean is_available
  }
  PRODUCT_OPTIONS {
    uuid id PK
    uuid product_id FK
    text name "ex. Taille"
    boolean is_required
  }
  OPTION_CHOICES {
    uuid id PK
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
    timestamptz opened_at
    timestamptz closed_at
  }
  CASH_MOVEMENTS {
    uuid id PK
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
    text type "dine_in | takeaway | counter"
    text status "open | paid | cancelled"
    bigint subtotal
    bigint discount
    bigint total
  }
  ORDER_LINES {
    uuid id PK
    uuid order_id FK
    uuid product_id FK
    text product_name "copié"
    bigint unit_price "copié"
    int quantity
    bigint line_total
  }
  ORDER_LINE_CHOICES {
    uuid id PK
    uuid order_line_id FK
    text choice_name "copié"
    bigint price_delta "copié"
  }
  PAYMENTS {
    uuid id PK
    uuid order_id FK
    text method "cash | orange_money | mtn_momo"
    bigint amount
    bigint amount_received
    bigint change_given
    text transaction_ref
  }
  AUDIT_LOGS {
    uuid id PK
    uuid restaurant_id FK
    uuid actor_id
    text action
    jsonb before
    jsonb after
    timestamptz at
  }
```

Les colonnes communes (`created_at`, `updated_at`, `version`, `deleted_at`) existent sur toutes les tables mais ne sont pas répétées dans le schéma.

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
- **products** : catégorie, nom, prix (`bigint`), photo, disponible, ordre.
- **product_options** / **option_choices** : ex. « Taille » → « Grand (+5 000) ».
- **orders** : numéro lisible, type (`dine_in`, `takeaway`, `counter`), statut (`open`, `paid`, `cancelled`), totaux figés, `device_id`, `staff_member_id`, `cash_session_id`.
- **order_lines** : produit, **nom et prix copiés au moment de la vente** (le menu peut changer après), quantité, total de ligne.
- **payments** : commande, méthode (`cash`, `orange_money`, `mtn_momo`), montant, montant reçu et rendu (espèces), référence de transaction (mobile money).
- **cash_sessions** / **cash_movements** : fond de caisse, encaissements, retraits, montant compté à la clôture, écart.
- **audit_logs** : qui, quoi, quand, depuis quel appareil, avant/après (voir sécurité).

### Règles

- Une commande `paid` ou `cancelled` est figée. Une annulation après paiement crée un remboursement (paiement négatif) et un journal d'audit.
- Les totaux d'une commande sont recalculés par `packages/domain` côté serveur ; le serveur refuse une commande dont les totaux envoyés ne correspondent pas.
- Les numéros de ticket sont séquentiels par restaurant et par jour ; hors ligne, la caisse utilise une plage réservée à son `device_id`.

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
- Même modèle simplifié, plus deux tables techniques : `outbox` (mutations à envoyer) et `sync_state` (curseurs de synchronisation).
- Voir [07 — Hors ligne et synchronisation](07-synchronisation-hors-ligne.md).

## Migrations

- Une migration par PR qui change le schéma, relue avec attention.
- Migrations **compatibles avec la version précédente** de l'application (ajouter avant de supprimer ; renommer en deux temps).
- Jamais de suppression de colonne contenant des données sans sauvegarde vérifiée.

---
_Dernière révision : 19/12/2026_
