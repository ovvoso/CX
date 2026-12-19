# 09 — Paiements

## Moyens acceptés au MVP (Guinée)

| Code | Moyen | Saisie au MVP |
|---|---|---|
| `cash` | Espèces | Montant reçu → rendu calculé automatiquement |
| `orange_money` | Orange Money | Montant + référence de transaction (saisie manuelle) |
| `mtn_momo` | MTN Mobile Money | Montant + référence de transaction (saisie manuelle) |

Le **paiement mixte** est possible (ex. une partie en espèces, le reste en Orange Money).

Plus tard : encaissement automatique par API des opérateurs, carte bancaire, Wave et XOF pour le Sénégal. Chaque nouveau moyen fait l'objet d'un ADR.

## Déroulé d'un encaissement

```mermaid
flowchart TD
  A["Panier validé<br/>total calculé par domain"] --> B{"Moyen de paiement ?"}
  B -- Espèces --> C["Saisir le montant reçu<br/>(boutons de billets GNF)"]
  C --> C2["Rendu = reçu − reste à payer"]
  B -- Orange Money / MTN MoMo --> M["Le client paie sur son téléphone<br/>vers le numéro marchand"]
  M --> M2["Le caissier vérifie la confirmation<br/>et saisit la référence"]
  C2 --> P["Paiement enregistré<br/>(SQLite + outbox)"]
  M2 --> P
  P --> R{"Reste à payer = 0 ?"}
  R -- Non : paiement mixte --> B
  R -- Oui --> S["Commande « paid »"]
  S --> T["Ticket client + ticket cuisine"]
  S --> O["Ouverture du tiroir (si espèces)"]
```

### Paiement mobile money au MVP (saisie manuelle)

```mermaid
sequenceDiagram
  autonumber
  actor Cl as Client
  actor Ca as Caissier
  participant P as Caisse CX
  participant OM as Opérateur<br/>(Orange Money / MTN MoMo)
  Ca->>P: choisit « Orange Money », montant 45 000 GNF
  Cl->>OM: paiement marchand depuis son téléphone
  OM-->>Cl: SMS de confirmation + référence
  OM-->>Ca: notification marchand + référence
  Ca->>P: saisit la référence
  P->>P: enregistre le paiement (method = orange_money)
  P-->>Ca: commande payée, impression
```

Plus tard (paiement automatique), la caisse demandera le paiement à l'API, qui appellera l'opérateur et recevra la confirmation par webhook. Ce flux fera l'objet d'un ADR.

### Clôture de caisse

```mermaid
flowchart LR
  O["Ouverture<br/>fond de caisse"] --> V["Ventes de la journée"]
  V --> X["Clôture<br/>comptage des espèces"]
  X --> E{"Compté = attendu ?"}
  E -- Oui --> OK["Session close"]
  E -- Non --> EC["Écart enregistré<br/>+ motif + PIN manager<br/>+ journal d'audit"]
  EC --> OK
```

## Règles de calcul

- Montants en **entiers** (`bigint`), en GNF, sans décimales.
- Tous les calculs (sous-total, options, remise, total, rendu) sont dans `packages/domain`, testés de façon exhaustive.
- Arrondis : aucun en GNF. Le jour où une devise à décimales est ajoutée, on stocke en plus petite unité (centimes) et la règle d'arrondi est définie par ADR.
- Une commande est `paid` quand la somme des paiements = total. Le rendu n'existe que pour les espèces.
- Affichage : séparateur de milliers par espace insécable, suffixe `GNF` (`125 000 GNF`).

## Caisse et contrôle

- Chaque paiement est rattaché à une **session de caisse** ouverte.
- À la clôture : total attendu par moyen de paiement, montant compté (espèces), écart, signature du responsable (PIN).
- Remboursement = paiement négatif lié à la commande d'origine, avec motif et validation manager.

## Sécurité

- Aucun code secret mobile money n'est jamais saisi ni stocké dans CX.
- Les futures clés d'API des opérateurs sont des secrets serveur (jamais sur la caisse).

---
_Dernière révision : 19/12/2026_
