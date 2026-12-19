# 00 — Vision et périmètre

## Vision

CX est un logiciel de caisse et de gestion pour la restauration rapide et casual (burgers, shawarma, pizza, sandwichs, grillades…). Il doit donner l'impression d'un outil **premium, simple et fiable** : chaque écran réduit la charge mentale du personnel, surtout pendant le rush.

## Pour qui

| Utilisateur | Besoin principal | Où |
|---|---|---|
| Caissier / serveur | Prendre une commande et encaisser en quelques secondes | Caisse (PC Windows ou tablette Android) |
| Cuisine | Voir les commandes à préparer, dans l'ordre | Ticket cuisine imprimé (MVP), écran cuisine (plus tard) |
| Manager / propriétaire | Gérer le menu, les prix, le personnel ; voir les ventes | Back-office web |
| Éditeur de CX (super-admin) | Gérer les restaurants clients et leurs abonnements | Console super-admin web |

## Contexte de marché

- **Pays** : Guinée d'abord, Sénégal ensuite.
- **Monnaie** : franc guinéen (GNF), sans décimales.
- **Paiements** : espèces, Orange Money, MTN MoMo.
- **Langue** : français uniquement.
- **Réalité terrain** : connexion internet et électricité instables, matériel parfois modeste. D'où une caisse qui fonctionne **entièrement hors ligne**.

## Périmètre du MVP

Un **restaurant pilote**, **un poste de caisse**.

Inclus :
- Prise de commande : sur place, à emporter, comptoir ; commandes en attente.
- Menu : catégories, produits avec photo, prix, options simples (taille, suppléments), disponibilité.
- Encaissement : espèces (avec calcul du rendu), Orange Money, MTN MoMo (saisie manuelle de la référence), paiement mixte.
- Ticket client et ticket cuisine sur imprimante thermique 80 mm.
- Utilisateurs et rôles : propriétaire, manager, caissier ; connexion rapide par code PIN sur la caisse.
- Ouverture / clôture de caisse avec fond de caisse et écart.
- Rapports simples : ventes du jour, par produit, par moyen de paiement.
- Fonctionnement hors ligne et synchronisation automatique.
- Back-office web minimal (menu, utilisateurs, rapports).

Exclu du MVP (prévu plus tard, dans cet ordre indicatif) :
1. Écran cuisine (KDS).
2. Gestion des tables / plan de salle.
3. Stocks basiques.
4. Paiement mobile money automatique par API.
5. Plusieurs postes de caisse dans un même restaurant.
6. Abonnements et facturation en ligne ; ouverture à d'autres restaurants.
7. Sénégal (XOF, Wave).

Hors périmètre : chaînes / franchises multi-sites avec siège central, commande en ligne par les clients finaux, livraison.

## Critères de réussite du MVP

- Une commande simple (3 produits, paiement espèces) se saisit et s'encaisse en **moins de 15 secondes**.
- La caisse fonctionne une journée complète sans internet, puis se synchronise **sans perte ni doublon**.
- Un nouveau caissier sait utiliser la caisse après **10 minutes** de prise en main.

---
_Dernière révision : 19/12/2026_
