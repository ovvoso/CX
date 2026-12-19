# 0009 — Photos des produits : stockage compatible S3, fournisseur choisi au déploiement

- **Statut** : accepté
- **Date** : 19/12/2026

## Contexte
Le back-office doit permettre d'ajouter une photo à chaque produit (docs/00). Les photos ne vont pas dans PostgreSQL. Le fournisseur d'hébergement n'est pas encore choisi (docs/02, « Infrastructure »), et les réseaux mobiles de Guinée imposent des fichiers légers.

## Décision
- L'API parle le protocole **S3**, que proposent presque tous les fournisseurs (Cloudflare R2, Backblaze B2, Scaleway, AWS, MinIO…). Le fournisseur se choisit au déploiement par les variables `S3_*` ; le code ne change pas.
- Client : `aws4fetch` (signature des requêtes S3, sans dépendance, ~65 Ko), plutôt que le SDK AWS complet.
- La base garde la **clé** de la photo (`products.image_key`), jamais une adresse : changer de fournisseur ne touche pas aux données. L'API renvoie l'adresse publique (`imageUrl`), construite avec `S3_PUBLIC_URL`.
- Le back-office réduit la photo dans le navigateur (WebP, 800 px au plus) avant l'envoi. L'API revérifie : JPEG, PNG ou WebP reconnu par ses premiers octets, 2 Mo au plus.
- Chaque envoi crée une clé nouvelle ; l'ancienne photo est supprimée du stockage après l'enregistrement. Les photos sont donc mises en cache sans limite de durée.
- Sans configuration S3, l'API démarre quand même : seul l'envoi de photos répond 503.

## Alternatives écartées
- Cloudflare R2 imposé tout de suite : bon choix probable, mais il fige un fournisseur avant de choisir l'hébergement.
- Disque du serveur : simple, mais les photos sont perdues si le serveur change, et l'API ne peut plus tourner sur plusieurs machines.

## Conséquences
Un compte chez un fournisseur S3 et un bucket en lecture publique (ou derrière un CDN) sont nécessaires avant la mise en service. Une photo orpheline peut rester si sa suppression échoue (l'incident est journalisé) : sans gravité. La caisse (étape 4) reçoit `imageUrl` dans son menu et gardera les photos en cache pour le hors ligne.
