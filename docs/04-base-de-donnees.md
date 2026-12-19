# 04 — Base de données

## Principes

1. **PostgreSQL** sur le serveur, **SQLite** sur la caisse ; schémas décrits avec Drizzle.
2. **Chaque table métier porte `restaurant_id`** (non nul, indexé).
3. **Row-Level Security (RLS)** activée sur toutes les tables métier, en plus du filtrage applicatif : deux barrières.
4. **Identifiants UUIDv7**, générés par le client si besoin (la caisse crée des commandes hors ligne).
5. **Montants en `bigint`**, en unité entière de la monnaie (GNF n'a pas de décimales). Chaque montant est accompagné de la devise au niveau du restaurant.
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

```
restaurants ─┬─ devices (postes de caisse enregistrés)
             ├─ staff_members ── staff_roles
             ├─ categories ── products ── product_options ── option_choices
             ├─ cash_sessions (ouverture / clôture de caisse)
             │      └─ cash_movements (fond, entrées, sorties)
             ├─ orders ── order_lines ── order_line_choices
             │      └─ payments
             ├─ receipt_counters (numérotation des tickets)
             └─ audit_logs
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

- Chaque requête de l'API ouvre une transaction et fixe `app.restaurant_id` (`SET LOCAL`).
- Les politiques RLS n'autorisent que les lignes de ce restaurant.
- Le rôle PostgreSQL de l'application n'est **pas** propriétaire des tables et ne contourne pas RLS.
- Le super-admin passe par un rôle distinct, journalisé.
- Des tests automatisés vérifient qu'un restaurant ne peut jamais lire les données d'un autre.

## Base locale (caisse)

- Même modèle simplifié, plus deux tables techniques : `outbox` (mutations à envoyer) et `sync_state` (curseurs de synchronisation).
- Voir [07 — Hors ligne et synchronisation](07-synchronisation-hors-ligne.md).

## Migrations

- Une migration par PR qui change le schéma, relue avec attention.
- Migrations **compatibles avec la version précédente** de l'application (ajouter avant de supprimer ; renommer en deux temps).
- Jamais de suppression de colonne contenant des données sans sauvegarde vérifiée.

---
_Dernière révision : 19/12/2026_
