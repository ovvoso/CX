# 07 — Hors ligne et synchronisation

## Objectif

La caisse fonctionne **toute une journée sans internet** et se synchronise dès que la connexion revient, **sans perte ni doublon**.

## Principe : écriture locale + file de mutations

1. Toute action à la caisse (créer une commande, encaisser, clôturer…) est écrite **dans SQLite local**, dans une transaction qui ajoute aussi une ligne dans la table `outbox`.
2. Chaque mutation a un **identifiant unique** (UUIDv7) qui sert de clé d'idempotence, un type (`order.created`, `payment.recorded`…), une charge utile validée par Zod (`packages/contracts`) et l'heure locale.
3. Le module `packages/sync` envoie les mutations **dans l'ordre**, par lots, à `POST /sync/push`.
4. Le serveur applique chaque mutation **une seule fois** (il mémorise les identifiants déjà traités) et répond, pour chacune : acceptée, déjà traitée, ou refusée avec un code.
5. La caisse récupère les changements du serveur (menu, prix, personnel…) via `GET /sync/pull?cursor=…`, en ne demandant que ce qui a changé depuis son dernier curseur.

## Qui fait foi

| Donnée | Source de vérité | Conflit possible ? |
|---|---|---|
| Commandes, paiements, sessions de caisse | La caisse qui les crée | Non : une seule caisse les écrit |
| Menu, prix, personnel, réglages | Le serveur (back-office) | La caisse ne les modifie pas |

Grâce à ce partage, le MVP **n'a pas de conflit d'écriture concurrente**. Pas de CRDT, pas de fusion complexe.

## Cas particuliers

- **Prix modifié pendant une coupure** : la commande garde le prix affiché à la caisse au moment de la vente (copié dans la ligne). Le serveur accepte et journalise l'écart.
- **Produit supprimé pendant une coupure** : la vente reste valable (nom et prix copiés).
- **Mutation refusée** (données invalides) : elle est mise de côté, signalée au manager dans la caisse et dans le back-office ; elle ne bloque pas les suivantes sauf dépendance directe.
- **Numérotation des tickets** : plage réservée par appareil (voir base de données).
- **Horloge** : l'heure de l'appareil est enregistrée et comparée à celle du serveur ; un décalage important est signalé.

## Ce que voit l'utilisateur

- Un indicateur discret : « En ligne », « Hors ligne », « Synchronisation… (n en attente) ».
- Jamais de blocage de la vente à cause du réseau.

## Évolution : plusieurs caisses

Quand un restaurant aura plusieurs postes, une commande pourra être modifiée à deux endroits. On ajoutera alors un contrôle de `version` (rejet si la version a changé) ; ce sera décidé dans un ADR.

## Tests obligatoires

Coupure en pleine vente, double envoi d'une même mutation, reprise après redémarrage, lot partiellement refusé, 1 000 mutations en attente.

---
_Dernière révision : 19/12/2026_
