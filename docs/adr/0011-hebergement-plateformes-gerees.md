# 0011 — Hébergement du pilote : plateformes gérées en Europe

- **Statut** : accepté
- **Date** : 20/12/2026
- **Validé par** : propriétaire du projet, 20/12/2026 (choix « Plateformes gérées en Europe »)

## Contexte

Le pilote (docs/13, étape 8) a besoin de l'API, de PostgreSQL et du back-office en ligne, en HTTPS. docs/02 laissait l'hébergeur ouvert. Personne n'est chargé de surveiller un serveur : sauvegardes, certificats et correctifs doivent être pris en charge. Conakry rejoint internet surtout par le câble sous-marin ACE vers l'Europe : un datacenter d'Europe de l'Ouest est le plus proche en pratique.

## Décision

- **API et PostgreSQL sur Render, région Francfort**, décrits dans `render.yaml` (plan de déploiement versionné). L'API tourne dans une image Docker (`apps/api/Dockerfile`) ; les migrations passent avant chaque déploiement (`preDeployCommand`) ; Render vérifie `/health`. La base n'accepte que le réseau privé de Render. Les instances payantes ont la restauration à un instant donné.
- **Back-office (Next.js) sur Vercel, région Francfort**, avec `API_URL` vers l'API : le navigateur ne parle qu'au back-office, qui relaie `/v1` et `/api/auth` (docs/01).
- **Suivi des erreurs** : un compte Sentry, région Europe. L'API envoie elle-même les erreurs inattendues au format de Sentry (`SENTRY_DSN`, facultatif), sans le SDK.
- Secrets saisis dans les tableaux de bord de Render et Vercel, jamais dans le dépôt (docs/06).

## Alternatives écartées

- **Un serveur loué à Paris (VPS)** : moins cher, mais sauvegardes, sécurité et mises à jour à notre charge, et une panne arrête tout. Écarté par le propriétaire le 20/12/2026.
- **Railway** : simple aussi, mais la base y est un conteneur avec un volume ; Render fournit une base gérée avec restauration à un instant donné et une région à Francfort.
- **SDK Sentry pour Node** : il apporte OpenTelemetry, qui dédouble Drizzle dans l'installation (ses types ne se reconnaissent plus d'un paquet à l'autre). Un envoi de quelques dizaines de lignes, au format d'enveloppe de Sentry, suffit pour les erreurs.

## Conséquences

- Coût mensuel de quelques dizaines de dollars (API, base, Vercel). Trois comptes à créer par le propriétaire : Render, Vercel, Sentry.
- L'image garde la forme du monorepo : Node exécute les sources TypeScript des paquets hors de `node_modules` (il refuse de le faire dedans). La CI construit l'image à chaque PR.
- L'application se connecte à la base avec le rôle propriétaire créé par Render : la RLS reste appliquée (`FORCE ROW LEVEL SECURITY`, docs/04), mais ce rôle pourrait la désactiver. Un rôle applicatif séparé, sans droits sur le schéma, reste à créer après la première mise en ligne.
- Une sauvegarde hors de Render (docs/05) reste à organiser : export quotidien vers le stockage des photos, par exemple.
- Changer d'hébergeur plus tard reste simple : image Docker standard, PostgreSQL standard.
