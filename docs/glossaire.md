# Glossaire

## Abréviations et sigles

| Sigle | Signification | Dans CX |
|---|---|---|
| **2FA** | Two-Factor Authentication — double authentification | Obligatoire pour le super-admin |
| **ADR** | Architecture Decision Record — fiche de décision d'architecture | Dossier `docs/adr/` |
| **API** | Application Programming Interface — interface de programmation | `apps/api`, seule porte vers la base |
| **ASVS** | Application Security Verification Standard (OWASP) | Référence sécurité, niveau 2 |
| **CI/CD** | Continuous Integration / Continuous Delivery — intégration et livraison continues | GitHub Actions |
| **CORS** | Cross-Origin Resource Sharing — partage entre origines web | Limité aux domaines CX |
| **CRDT** | Conflict-free Replicated Data Type — structure de données fusionnable sans conflit | Écarté au MVP |
| **CRUD** | Create, Read, Update, Delete — créer, lire, modifier, supprimer | Opérations de base du back-office |
| **CSP** | Content Security Policy — politique de sécurité du contenu | En-tête HTTP |
| **CSS** | Cascading Style Sheets — feuilles de style | Via Tailwind CSS |
| **CSV** | Comma-Separated Values — fichier tableur texte | Exports de ventes |
| **DB** | Database — base de données | PostgreSQL, SQLite |
| **E2E** | End-to-End — test de bout en bout | Playwright |
| **ER** | Entity-Relationship — entité-association | Schéma de la base (doc 04) |
| **ESC/POS** | Epson Standard Code for Point of Sale — langage des imprimantes de caisse | Tickets 80 mm |
| **FK** | Foreign Key — clé étrangère | Liens entre tables |
| **GNF** | Franc guinéen | Monnaie du MVP |
| **HSTS** | HTTP Strict Transport Security — HTTPS forcé | En-tête HTTP |
| **HTTP(S)** | HyperText Transfer Protocol (Secure) — protocole web (chiffré) | Tous les échanges |
| **i18n** | Internationalisation (« i », 18 lettres, « n ») | Textes centralisés, français seul au MVP |
| **I/O** | Input/Output — entrées/sorties (disque, réseau…) | Interdit dans `domain` |
| **JSON** | JavaScript Object Notation — format de données texte | Format de l'API |
| **KDS** | Kitchen Display System — écran de cuisine | Après le MVP |
| **LTS** | Long-Term Support — version maintenue longtemps | Node.js LTS |
| **MoMo** | Mobile Money (MTN) | Moyen de paiement |
| **MTN** | Opérateur télécom (MTN Group) | MTN MoMo |
| **MVP** | Minimum Viable Product — première version utile | 1 restaurant, 1 caisse |
| **ORM** | Object-Relational Mapping — accès à la base par le code | Drizzle |
| **OWASP** | Open Worldwide Application Security Project | Référence sécurité |
| **PIN** | Personal Identification Number — code personnel | Connexion rapide à la caisse |
| **PK** | Primary Key — clé primaire | Colonne `id` |
| **POS** | Point of Sale — point de vente, caisse | `apps/pos` |
| **PR** | Pull Request — demande de fusion | Une tâche = une PR |
| **PWA** | Progressive Web App — application web installable | Caisse de secours dans le navigateur |
| **RAM** | Random Access Memory — mémoire vive | 4 Go minimum pour la caisse |
| **REST** | Representational State Transfer — style d'API web | API de CX |
| **RGPD** | Règlement général sur la protection des données (UE) | Référence de bonnes pratiques |
| **RLS** | Row-Level Security — sécurité au niveau des lignes | Isolation des restaurants dans PostgreSQL |
| **RSC** | React Server Components | Rendu serveur de Next.js |
| **S3** | Simple Storage Service — stockage objet (standard d'Amazon) | Photos des produits |
| **SaaS** | Software as a Service — logiciel par abonnement en ligne | Modèle économique visé |
| **SemVer** | Semantic Versioning — versions `MAJEUR.MINEUR.CORRECTIF` | Caisse et API |
| **SMS** | Short Message Service | Confirmation mobile money |
| **SPA** | Single-Page Application — application monopage | La caisse |
| **SQL** | Structured Query Language — langage des bases relationnelles | PostgreSQL, SQLite |
| **SSR** | Server-Side Rendering — rendu côté serveur | Site Next.js |
| **TCP** | Transmission Control Protocol | Imprimante réseau, port 9100 |
| **TLS** | Transport Layer Security — chiffrement des connexions | HTTPS, base de données |
| **TSDoc** | Format de commentaires de documentation TypeScript | Fonctions de `domain` et `contracts` |
| **UI / UX** | User Interface / User Experience — interface / expérience utilisateur | Design system |
| **USB** | Universal Serial Bus | Imprimante, tiroir |
| **UTC** | Temps universel coordonné | Stockage des dates |
| **UUID / UUIDv7** | Universally Unique Identifier (version 7, ordonnée dans le temps) | Identifiants, générés même hors ligne |
| **XOF** | Franc CFA d'Afrique de l'Ouest | Sénégal, plus tard |

## Termes métier et techniques

| Terme | Définition |
|---|---|
| **Appareil (device)** | Poste de caisse enregistré et autorisé ; révocable. |
| **Back-office** | Interface web du restaurant : menu, personnel, rapports. |
| **Caisse** | Application de prise de commande et d'encaissement (`apps/pos`). |
| **Clôture** | Fin d'une session de caisse : comptage, écart, validation. |
| **Contrat** | Schéma Zod partagé qui décrit une donnée échangée (`packages/contracts`). |
| **Curseur de synchro** | Repère qui indique à la caisse ce qu'elle a déjà reçu du serveur. |
| **Domaine (domain)** | Règles métier pures (totaux, rendu, remises), sans base ni réseau. |
| **Duplicata** | Réimpression d'un ticket, marquée comme telle. |
| **Écart de caisse** | Différence entre espèces attendues et comptées. |
| **Fond de caisse** | Espèces présentes à l'ouverture de la caisse. |
| **Idempotence** | Envoyer deux fois la même mutation ne produit qu'un seul effet. |
| **Jeton (design)** | Valeur nommée du design system (couleur, espacement…). |
| **Jeton d'appareil** | Secret qui prouve qu'une caisse est autorisée. |
| **Monolithe modulaire** | Une seule application serveur découpée en modules indépendants. |
| **Monorepo** | Un seul dépôt Git contenant toutes les applications et paquets. |
| **Mutation** | Action enregistrée à la caisse, en attente d'envoi au serveur. |
| **Offline-first** | L'application travaille d'abord en local, puis synchronise. |
| **Outbox** | Table locale qui contient les mutations à envoyer. |
| **Paiement mixte** | Une commande réglée par plusieurs moyens de paiement. |
| **Référentiel** | Données de configuration : menu, prix, personnel, réglages. |
| **Rendu** | Monnaie rendue au client lors d'un paiement en espèces. |
| **Restaurant (tenant)** | Client de CX ; toutes ses données portent son `restaurant_id`. |
| **Session de caisse** | Période entre l'ouverture et la clôture de la caisse. |
| **Super-admin** | Console de l'éditeur de CX pour gérer les restaurants clients. |
| **Webhook** | Appel automatique d'un service externe vers l'API (ex. confirmation de paiement). |

---
_Dernière révision : 19/12/2026_
