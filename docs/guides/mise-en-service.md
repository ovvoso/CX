# Mise en service du restaurant pilote

Liste à suivre, dans l'ordre, pour installer CX dans le restaurant pilote (étape 8, docs/13). Cocher chaque ligne ; noter ce qui ne marche pas.

## 1. Avant le jour J (à distance)

- [ ] API, base et back-office en ligne chez l'hébergeur choisi (ADR à venir), en HTTPS, avec sauvegarde quotidienne de la base.
- [ ] Le propriétaire a créé son compte ; l'équipe CX a créé le restaurant (`restaurant:create`, apps/api).
- [ ] Back-office, page **Réglages** : nom, adresse, téléphone et message en bas du ticket renseignés (ils s'impriment sur les tickets).
- [ ] Menu complet saisi avec le propriétaire, prix vérifiés produit par produit.
- [ ] Personnel saisi : au moins un manager en plus du propriétaire. Chaque employé connaît son PIN.
- [ ] Installateur de la caisse de la dernière version (Windows ou Android) téléchargé et copié sur une clé USB, au cas où le réseau du restaurant serait lent.

## 2. Sur place : matériel

- [ ] PC Windows 10 ou 11 (ou tablette Android) branché sur un onduleur.
- [ ] Imprimante thermique 80 mm : en réseau (adresse IP fixe, notée ici : ……………) ou en USB sur le PC. Papier en réserve.
- [ ] Tiroir-caisse branché sur l'imprimante.
- [ ] Internet : box ou clé 4G. La caisse marche sans, mais les ventes ne remontent au back-office qu'avec.
- [ ] Téléphone du restaurant qui reçoit les SMS Orange Money et MTN MoMo, à portée du caissier.

## 3. Sur place : installation

- [ ] Installer la caisse. Windows peut afficher un avertissement tant que l'application n'est pas signée : « Informations complémentaires », puis « Exécuter quand même ».
- [ ] Back-office, page Caisses : enregistrer le poste, taper le code d'activation dans la caisse.
- [ ] La caisse affiche le menu et le personnel (sinon : vérifier internet, attendre une minute).
- [ ] Un manager règle l'imprimante (bouton **Imprimante**) et imprime un **ticket d'essai** : accents lisibles, montants alignés, coupe du papier.
- [ ] Vente d'essai payée en espèces : le ticket sort et le tiroir s'ouvre.
- [ ] Débrancher internet, faire deux ventes, rebrancher : l'indicateur repasse à **En ligne**, les ventes apparaissent dans le rapport du jour.
- [ ] Clôture d'essai : le rapport de clôture s'imprime.
- [ ] Supprimer les ventes d'essai de la tête de chacun : elles restent dans le rapport du jour de l'installation (les ventes ne s'effacent jamais).

## 4. Formation (environ une heure)

- [ ] Caissiers : [guide de la caisse](caisse.md), chacun fait au moins trois ventes seul (espèces avec rendu, Orange Money, paiement en deux fois), puis réimprime un reçu.
- [ ] Managers : ouverture, clôture avec un écart (motif et PIN), réglage de l'imprimante, tickets en attente.
- [ ] Propriétaire : [guide du back-office](back-office.md), changer un prix et le voir arriver sur la caisse, lire le rapport du jour.
- [ ] Laisser une copie imprimée du guide de la caisse près du poste.

## 5. Pendant la semaine pilote

- [ ] Chaque soir : clôture faite, rapport du jour cohérent avec le rapport de clôture imprimé.
- [ ] Noter chaque problème (date, heure, ce qui s'est passé, numéro de ticket) et le remonter à l'équipe CX.
- [ ] Fin de semaine : bilan avec le propriétaire (temps par vente, pannes, demandes).

Critère de réussite (docs/13) : le restaurant pilote vend une semaine avec CX.

---
_Dernière révision : 20/12/2026_
