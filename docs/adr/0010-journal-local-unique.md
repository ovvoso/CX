# 0010 — Base locale de la caisse : un journal d'actions unique

- **Statut** : accepté
- **Date** : 20/12/2026
- **Validé par** : propriétaire du projet, le 20/12/2026

## Contexte
ADR 0006 et docs/07 prévoient, sur la caisse, des tables locales (commandes, paiements…) et une file `outbox`, écrites ensemble dans une transaction SQLite. Mais le module SQL de Tauri exécute chaque appel séparément : une transaction répartie sur plusieurs appels n'est pas garantie. Une coupure de courant au mauvais moment pourrait laisser une vente enregistrée sans son envoi, ou l'inverse.

## Décision
La base locale (SQLite, module SQL de Tauri, Drizzle) n'a qu'un **journal d'actions** (`journal`) et une table de petites valeurs (`key_values` : curseur de synchro, référentiels reçus, compteur de tickets). Chaque action de la caisse (ouverture, vente, paiement, annulation) y est écrite en **une seule insertion**, qui sert à la fois d'enregistrement local et de file d'envoi. L'état du jour (ventes, reste à payer, tiroir) se recalcule à partir du journal avec `@cx/domain`.

## Alternatives écartées
- Tables classiques + transaction via un module Rust maison (rusqlite) : garde le modèle de la doc, mais remplace le module SQL de Tauri par du code natif à maintenir.
- Tables classiques sans transaction : risque de vente sans envoi.

## Conséquences
- Atomicité garantie sans transaction ; la file d'envoi et l'historique local ne peuvent pas diverger.
- L'état du jour est recalculé (quelques centaines d'actions par jour : instantané) ; les actions envoyées anciennes sont purgées.
- docs/04 (« Base locale ») et docs/07 sont mis à jour en conséquence.
