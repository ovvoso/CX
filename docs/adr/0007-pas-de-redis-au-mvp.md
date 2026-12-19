# 0007 — Pas de Redis au MVP

- **Statut** : accepté
- **Date** : 19/12/2026

## Contexte
Le prompt initial prévoyait Redis. Au MVP, le volume est faible.

## Décision
Pas de Redis. Les tâches de fond utilisent pg-boss (dans PostgreSQL). Redis ne sera ajouté qu'après mesure d'un besoin réel.

## Alternatives écartées
- Redis dès le départ : un service de plus à opérer, sauvegarder et sécuriser, sans gain mesurable.

## Conséquences
Infrastructure plus simple et moins chère. À réévaluer à partir de plusieurs dizaines de restaurants actifs.
