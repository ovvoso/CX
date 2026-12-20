# 05 — Gestion des données

## Catégories de données

| Catégorie | Exemples | Sensibilité |
|---|---|---|
| Ventes et paiements | commandes, paiements, sessions de caisse | Élevée (financière, fiscale) |
| Personnel | noms, rôles, codes PIN (hachés) | Élevée (personnelle) |
| Clients finaux | numéro de téléphone mobile money (si saisi) | Élevée (personnelle) — minimiser |
| Référentiels | menu, prix, catégories, photos | Moyenne |
| Techniques | journaux, appareils | Moyenne |

## Minimisation

- On ne collecte que le nécessaire. Pour le mobile money, on enregistre **la référence de transaction**, pas le numéro du client, sauf besoin explicite.
- Pas de donnée personnelle dans les journaux techniques (masquer téléphones et e-mails).

## Durées de conservation (à valider juridiquement)

| Donnée | Durée |
|---|---|
| Ventes, paiements, sessions de caisse | 10 ans (obligations comptables usuelles) |
| Journaux d'audit | 5 ans |
| Journaux techniques | 90 jours |
| Comptes du personnel supprimés | anonymisés, les ventes restent attribuées à un identifiant |
| Restaurant qui résilie | export fourni, puis suppression après 90 jours |

Les durées exactes seront confirmées selon le droit guinéen (protection des données personnelles, obligations comptables) puis sénégalais.

## Sauvegardes

- Sauvegarde automatique quotidienne de PostgreSQL, **chiffrée**, conservée 30 jours, plus une sauvegarde mensuelle conservée 12 mois.
- Sauvegardes stockées hors de l'hébergeur principal.
- **Test de restauration** au moins une fois par trimestre, consigné.
- Sur la caisse : la base SQLite locale est copiée chaque jour dans un dossier de sauvegarde local (7 jours glissants).

## Rapport du jour (étape 7)

Route `GET /v1/restaurants/{id}/reports/daily?date=AAAA-MM-JJ` (propriétaire et manager, docs/06), page « Rapports » du back-office. Sans date : la journée en cours dans le fuseau du restaurant. Tout est calculé en base, à partir des montants enregistrés à la vente (jamais recalculés avec les prix actuels).

- **Jour** : date comptable de la vente (`orders.business_date`), fixée par la caisse dans le fuseau du restaurant.
- **Chiffre d'affaires** : total des ventes payées, remises déduites. Panier moyen = chiffre d'affaires ÷ ventes payées, arrondi au franc inférieur.
- **Annulées et en cours** : comptées à part, hors chiffre d'affaires.
- **Moyens de paiement** : paiements des ventes du jour, remboursements déduits.
- **Produits** : quantités et montants des lignes des ventes payées, avant remise (la remise porte sur la vente entière). Un produit renommé reste une seule ligne, sous son dernier nom.
- **Sessions de caisse** : ouvertes ce jour-là ou portant des ventes du jour, avec fond, espèces attendues et comptées, écart et motif.
- Une caisse hors ligne n'apparaît qu'une fois synchronisée : le rapport le dit quand il est vide.

## Export et portabilité

- Le propriétaire pourra exporter ses ventes, son menu et ses rapports (CSV) : pas encore fait.
- Le super-admin peut fournir un export complet d'un restaurant.

## Environnements

- `development`, `staging`, `production` : bases séparées.
- **Jamais de données de production en développement.** Les jeux de test sont générés (graines déterministes).

## Qualité des données

- Validation Zod à chaque entrée.
- Contraintes en base (non nul, clés étrangères, `CHECK` sur les montants et statuts) : la base est le dernier rempart.
- Rapprochement quotidien automatique : somme des paiements = somme des commandes payées ; un écart déclenche une alerte.

---
_Dernière révision : 20/12/2026_
