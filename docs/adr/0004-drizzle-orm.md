# 0004 — Drizzle comme ORM unique

- **Statut** : accepté
- **Date** : 19/12/2026

## Contexte
Le serveur utilise PostgreSQL et la caisse SQLite ; on veut un seul outil, proche du SQL, compatible avec RLS.

## Décision
Drizzle ORM et drizzle-kit pour les deux bases.

## Alternatives écartées
- Prisma : moteur plus lourd, moins à l'aise avec SQLite embarqué et avec RLS.
- SQL brut : pas de typage.

## Conséquences
Requêtes typées et lisibles ; migrations SQL versionnées et relisibles.
