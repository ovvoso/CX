# 0005 — PostgreSQL, restaurant_id partout et RLS

- **Statut** : accepté
- **Date** : 19/12/2026

## Contexte
Le MVP n'a qu'un restaurant, mais CX deviendra un service pour plusieurs restaurants indépendants. Une fuite de données entre restaurants serait grave.

## Décision
Une seule base PostgreSQL ; chaque table métier porte `restaurant_id` ; Row-Level Security activée en seconde barrière ; identifiants UUIDv7.

## Alternatives écartées
- Une base par restaurant : opérations et migrations multipliées.
- Filtrage applicatif seul : une erreur suffit à exposer des données.

## Conséquences
Isolation testable automatiquement. Chaque requête doit fixer le restaurant courant dans sa transaction.
