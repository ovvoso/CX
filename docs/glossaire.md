# Glossaire

| Terme | Définition |
|---|---|
| **Caisse / POS** | Application de prise de commande et d'encaissement (`apps/pos`). |
| **Back-office** | Interface web du restaurant : menu, personnel, rapports. |
| **Super-admin** | Console de l'éditeur de CX pour gérer les restaurants clients. |
| **Restaurant (tenant)** | Client de CX ; toutes ses données portent son `restaurant_id`. |
| **Appareil (device)** | Poste de caisse enregistré et autorisé. |
| **Session de caisse** | Période entre l'ouverture (fond de caisse) et la clôture (comptage). |
| **Mutation** | Action enregistrée hors ligne en attente d'envoi au serveur. |
| **Outbox** | Table locale contenant les mutations à envoyer. |
| **Idempotence** | Envoyer deux fois la même mutation ne produit qu'un seul effet. |
| **RLS** | Row-Level Security : filtrage des lignes par PostgreSQL lui-même. |
| **ESC/POS** | Langage de commande des imprimantes thermiques de caisse. |
| **KDS** | Kitchen Display System : écran de cuisine (après le MVP). |
| **ADR** | Architecture Decision Record : court document qui trace une décision technique. |
| **GNF** | Franc guinéen. |
| **Jeton (token)** | Valeur nommée du design system (couleur, espacement…). |
