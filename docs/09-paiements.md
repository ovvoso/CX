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

- Montants en **entiers**, en GNF, sans décimales : `bigint` en base ; en TypeScript, `number` entier sûr (≤ 2^53 − 1, vérifié par `amountSchema`), ce qui reste transportable en JSON.
- Tous les calculs (sous-total, options, remise, total, rendu) sont dans `packages/domain`, testés de façon exhaustive.
- Arrondis : aucun en GNF. Le jour où une devise à décimales est ajoutée, on stocke en plus petite unité (centimes) et la règle d'arrondi est définie par ADR.
- Une commande est `paid` quand la somme des paiements = total. Le rendu n'existe que pour les espèces.
- Affichage : séparateur de milliers par espace insécable, suffixe `GNF` (`125 000 GNF`).

## Règles implémentées (`packages/domain`)

| Règle | Fonction | Exemple |
|---|---|---|
| Prix unitaire = prix de base + suppléments (jamais négatif) ; nom et prix copiés | `buildOrderLine` | Cheese burger 40 000 + Grand 5 000 + Fromage 3 000 = 48 000 |
| Options : nombre de choix entre min et max, pas de doublon ni de choix inconnu | `buildOrderLine` | Taille : exactement 1 choix |
| Remise en montant plafonnée au sous-total | `computeOrderTotals` | 5 000 sur 3 000 → total 0 |
| Remise en pourcentage arrondie au franc inférieur | `computeOrderTotals` | 10 % de 35 005 → 3 500 |
| Espèces : imputé = min(reçu, reste) ; rendu = reçu − imputé | `recordPayment` | reste 126 000, reçu 200 000 → rendu 74 000 |
| Mobile money : montant ≤ reste à payer, référence obligatoire | `recordPayment` | pas de rendu possible |
| Pas de paiement sur une commande soldée | `recordPayment` | erreur `ORDER_ALREADY_SETTLED` |
| Remboursement négatif, ≤ net encaissé, avec motif | `createRefund` | −20 000 « Produit manquant » |
| Espèces attendues = fond + espèces nettes + apports − retraits | `summarizeCashSession` | 50 000 + 116 000 + 20 000 − 15 000 = 171 000 |
| Écart de caisse = compté − attendu ; motif obligatoire si ≠ 0 | `closeCashSession` | manque de 1 000 → motif exigé |
| Affichage « 125 000 GNF » (espace insécable ; espace simple pour les tickets) | `formatGnf` | |

Chaque règle est couverte par des tests (couverture 100 % à l'étape 1). Les erreurs ont un code stable (`DomainError.code`) que l'API renverra tel quel.

## Caisse et contrôle

- Chaque paiement est rattaché à une **session de caisse** ouverte.
- À la clôture : total attendu par moyen de paiement, montant compté (espèces), écart, signature du responsable (PIN).

### Clôture sur la caisse (étape 7)

- Bouton « Clôturer » dans l'en-tête, pour tout employé. Impossible tant qu'une vente reste à encaisser : on l'encaisse ou on l'annule d'abord.
- La caisse montre le fond de caisse, les espèces encaissées, les espèces attendues et les totaux mobile money. L'employé saisit les espèces comptées ; l'écart s'affiche aussitôt (« Juste », « Manque 5 000 GNF », « Excédent 2 000 GNF »).
- Écart non nul : motif obligatoire, puis PIN d'un manager ou du propriétaire, vérifié sur la caisse comme à la connexion (même blocage après 5 essais ratés). Un manager qui clôture lui-même valide avec sa propre session.
- La clôture est une action du journal (`cash_session.closed`, docs/07) : elle se fait hors ligne et part au serveur avec le reste. Le serveur refait les mêmes contrôles.
- Le rapport de clôture s'affiche et s'imprime (docs/08) ; la caisse revient à « Ouvrir la caisse ».

| Comptage et écart | Rapport de clôture |
|---|---|
| ![Clôture](assets/caisse/cloture.png) | ![Rapport](assets/caisse/cloture-rapport.png) |
- Remboursement = paiement négatif lié à la commande d'origine, avec motif et validation manager.

## API de la caisse (étape 2c)

Toutes les routes exigent le jeton d'appareil ; chaque envoi porte l'employé qui agit (`staffMemberId`) et, pour une action sensible, le manager qui la valide (`approvedBy`), après vérification de leur PIN par la caisse. Les identifiants sont créés par la caisse : renvoyer la même requête (coupure réseau) ne crée jamais de doublon.

| Route | Effet | Refus possibles |
|---|---|---|
| `POST /v1/device/cash-sessions` | Ouvre la caisse avec un fond | `CASH_SESSION_ALREADY_OPEN` |
| `GET /v1/device/cash-sessions/current` | Session ouverte + espèces attendues, totaux par moyen | `NO_OPEN_CASH_SESSION` |
| `POST /v1/device/cash-sessions/{id}/movements` | Apport (`in`) ou retrait (`out`) d'espèces, avec motif | `CASH_SESSION_CLOSED` |
| `POST /v1/device/cash-sessions/{id}/close` | Comptage, écart ; écart non nul = motif + manager | `OPEN_ORDERS_REMAIN`, `VARIANCE_REASON_REQUIRED`, `MANAGER_APPROVAL_REQUIRED` |
| `POST /v1/device/orders` | Commande : le serveur recalcule lignes et totaux depuis le menu en base | `TOTALS_MISMATCH` (total de la caisse ≠ calcul), `UNKNOWN_PRODUCT`, erreurs du domaine (422), remise sans manager |
| `POST /v1/device/orders/{id}/payments` | Encaisse ; la commande passe à « payée » une fois soldée | `ORDER_SETTLED`, `PAYMENT_EXCEEDS_REMAINING` |
| `POST /v1/device/orders/{id}/refunds` | Paiement négatif, avec motif et manager, imputé à la session ouverte | `ORDER_NOT_PAID`, `REFUND_EXCEEDS_PAID` |
| `POST /v1/device/orders/{id}/cancel` | Annule une commande ouverte sans paiement | `ORDER_SETTLED`, `ORDER_HAS_PAYMENTS` |

- La commande est verrouillée pendant un encaissement : deux paiements simultanés ne peuvent pas dépasser le total.
- Ces routes servent la caisse **en ligne**. Hors ligne, les mêmes opérations passeront par la file de synchronisation (étape 5), avec les mêmes règles.

## Sécurité

- Aucun code secret mobile money n'est jamais saisi ni stocké dans CX.
- Les futures clés d'API des opérateurs sont des secrets serveur (jamais sur la caisse).

---
_Dernière révision : 20/12/2026_
