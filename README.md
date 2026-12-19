<p align="center"><img src="docs/assets/logo/cx-logo.svg" width="96" alt="Logo CX"></p>

# CX

**Logiciel de caisse et de gestion pour restaurants** (fast-food, burgers, shawarma, pizza, sandwichs…).

CX permet de prendre une commande en quelques clics, de l'envoyer en cuisine, d'encaisser (espèces, mobile money) et d'imprimer le ticket, même sans connexion internet.

> **Statut : étape 0 (socle).** Documentation validée ; le squelette du monorepo est en place, sans fonctionnalité. Voir la [feuille de route](docs/13-feuille-de-route.md).

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white) ![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat&logo=nextdotjs&logoColor=white) ![React](https://img.shields.io/badge/React-149ECA?style=flat&logo=react&logoColor=white) ![Tauri 2](https://img.shields.io/badge/Tauri_2-24C8D8?style=flat&logo=tauri&logoColor=white) ![Hono](https://img.shields.io/badge/Hono-E36002?style=flat&logo=hono&logoColor=white) ![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-C5F74F?style=flat&logo=drizzle&logoColor=black) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat&logo=postgresql&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat&logo=sqlite&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white)

![Écran de caisse CX](docs/assets/design-system/caisse.png)

## Pour commencer

Toute personne ou tout outil qui contribue au projet **lit d'abord [`AGENTS.md`](AGENTS.md)**, puis les documents de [`docs/`](docs/README.md).

## Périmètre actuel

- Marché : Guinée (franc guinéen, GNF), Sénégal ensuite.
- Langue : français.
- MVP : un restaurant pilote, un poste de caisse (PC Windows ou tablette Android).

## Démarrer en local

Prérequis : Node.js 26 et pnpm 12 (`corepack enable`).

```
pnpm install
pnpm check
```

Lancer l'API et le back-office : voir [`apps/web/README.md`](apps/web/README.md).

## Licence

Code propriétaire. © 2026 ovvoso, tous droits réservés. Voir [`LICENSE`](LICENSE).
