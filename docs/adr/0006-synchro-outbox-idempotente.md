# 0006 — Synchronisation par file de mutations idempotentes

- **Statut** : accepté
- **Date** : 19/12/2026

## Contexte
Connexion instable en Guinée ; la caisse doit vendre sans réseau, sans perte ni doublon.

## Décision
Écriture locale dans SQLite + table `outbox` ; envoi ordonné et idempotent à l'API ; le serveur fait foi pour les référentiels ; la caisse fait foi pour ses ventes. Détails : docs/07.

## Alternatives écartées
- CRDT ou moteur de synchro tiers : puissant mais complexe ou dépendant d'un service externe, inutile tant qu'il n'y a qu'une caisse.
- Caisse toujours connectée : inacceptable sur le terrain.

## Conséquences
Simple à comprendre et à tester. Le passage à plusieurs caisses demandera un contrôle de version (nouvel ADR).
