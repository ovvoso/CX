# 09 — Paiements

## Moyens acceptés au MVP (Guinée)

| Code | Moyen | Saisie au MVP |
|---|---|---|
| `cash` | Espèces | Montant reçu → rendu calculé automatiquement |
| `orange_money` | Orange Money | Montant + référence de transaction (saisie manuelle) |
| `mtn_momo` | MTN Mobile Money | Montant + référence de transaction (saisie manuelle) |

Le **paiement mixte** est possible (ex. une partie en espèces, le reste en Orange Money).

Plus tard : encaissement automatique par API des opérateurs, carte bancaire, Wave et XOF pour le Sénégal. Chaque nouveau moyen fait l'objet d'un ADR.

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
