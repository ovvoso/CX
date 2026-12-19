# AGENTS.md — Règles pour toute personne ou IA qui travaille sur CX

Ce fichier est le point d'entrée obligatoire. Il s'applique à tout contributeur, humain ou assistant de code, quel que soit l'outil utilisé.

## 1. Avant d'écrire la moindre ligne

1. Lire ce fichier en entier.
2. Lire [`docs/README.md`](docs/README.md), puis les documents qui concernent la tâche.
3. Si la tâche contredit un document de `docs/`, **s'arrêter et le signaler**. On ne contourne pas un document : on le modifie d'abord (avec un ADR si c'est une décision d'architecture), puis on code.

## 2. Règles non négociables

- **Stack figée** : uniquement les technologies listées dans [`docs/02-stack-technique.md`](docs/02-stack-technique.md). Toute nouvelle dépendance doit être justifiée dans la PR ; toute nouvelle technologie structurante exige un ADR dans `docs/adr/`.
- **TypeScript strict**, aucun `any` implicite ou explicite, sauf justification commentée.
- **Validation Zod** de toute donnée qui franchit une frontière (requête HTTP, stockage local, fichier, variable d'environnement).
- **Isolation des restaurants** : toute requête métier est filtrée par `restaurant_id`. Voir [`docs/04-base-de-donnees.md`](docs/04-base-de-donnees.md).
- **Argent** : montants en entiers (`bigint`), jamais de nombre à virgule. Voir [`docs/09-paiements.md`](docs/09-paiements.md).
- **Ventes et paiements immuables** : on n'efface ni ne modifie une vente validée ; on l'annule par une écriture inverse.
- **Secrets** : jamais dans le code ni dans Git. Voir [`docs/06-securite.md`](docs/06-securite.md).
- **Design** : uniquement les jetons (couleurs, espacements, polices) du design system. Voir [`docs/10-design-system.md`](docs/10-design-system.md).
- **Langue** : interface et documentation en français ; code (noms de variables, fonctions, tables) en anglais.
- **Simplicité** : la solution la plus simple qui respecte les documents. Pas d'abstraction « pour plus tard ».

## 3. Attribution et paternité

- Aucun commit, aucune PR, aucun fichier ne doit mentionner un outil d'IA, son éditeur ou une session générée.
- Interdit : trailers `Co-Authored-By`, lignes « Generated with… », liens de session, fichiers de configuration propres à un assistant.
- Le hook `.githooks/commit-msg` et la CI refusent ces mentions. Activer le hook une fois : `git config core.hooksPath .githooks`.

## 4. Façon de travailler

- Une tâche = une branche = une PR, petite et relisible (voir [`docs/12-workflow-git.md`](docs/12-workflow-git.md)).
- Commits au format Conventional Commits, en français.
- Tests obligatoires sur les parties critiques : caisse, calcul des totaux, paiements, synchronisation (voir [`docs/11-tests-qualite.md`](docs/11-tests-qualite.md)).
- Toute décision structurante est tracée dans un ADR.
- En cas de doute : demander, ne pas deviner.

## 5. Documentation vivante

La documentation suit le projet. Elle n'est jamais en retard sur le code, et jamais en avance sur les décisions.

1. **Un changement qui touche un sujet documenté met à jour le document dans la même PR** (base de données, synchro, sécurité, paiements, impression, design, architecture…).
2. **Un changement majeur se discute avant d'être écrit.** Est majeur : changer de technologie, de structure de données, de règle métier, de sécurité, d'architecture ou d'identité visuelle. Il faut :
   - proposer la décision au propriétaire du projet (ADR au statut « proposé ») ;
   - attendre son accord explicite (ADR « accepté ») ;
   - seulement ensuite, modifier les documents et le code.
3. **On ne réécrit pas une décision passée** : un nouvel ADR remplace l'ancien, qui est marqué « remplacé par NNNN ».
4. La CI vérifie qu'une PR qui touche une zone suivie met aussi à jour sa documentation (`scripts/check-docs-impact.ts`). Si la PR n'a vraiment aucun impact, cocher « Aucun impact sur la documentation » dans la description, avec une explication.

Détails du processus : [docs/README.md](docs/README.md#faire-évoluer-la-documentation).

## 6. Carte des documents

| Sujet | Document |
|---|---|
| Vision, périmètre MVP | [docs/00-vision-perimetre.md](docs/00-vision-perimetre.md) |
| Architecture | [docs/01-architecture.md](docs/01-architecture.md) |
| Stack technique | [docs/02-stack-technique.md](docs/02-stack-technique.md) |
| Normes de code | [docs/03-normes-code.md](docs/03-normes-code.md) |
| Base de données | [docs/04-base-de-donnees.md](docs/04-base-de-donnees.md) |
| Gestion des données | [docs/05-gestion-donnees.md](docs/05-gestion-donnees.md) |
| Sécurité | [docs/06-securite.md](docs/06-securite.md) |
| Hors ligne et synchronisation | [docs/07-synchronisation-hors-ligne.md](docs/07-synchronisation-hors-ligne.md) |
| Impression et matériel | [docs/08-impression-materiel.md](docs/08-impression-materiel.md) |
| Paiements | [docs/09-paiements.md](docs/09-paiements.md) |
| Design system | [docs/10-design-system.md](docs/10-design-system.md) |
| Tests et qualité | [docs/11-tests-qualite.md](docs/11-tests-qualite.md) |
| Workflow Git | [docs/12-workflow-git.md](docs/12-workflow-git.md) |
| Feuille de route | [docs/13-feuille-de-route.md](docs/13-feuille-de-route.md) |
| Glossaire | [docs/glossaire.md](docs/glossaire.md) |
| Décisions (ADR) | [docs/adr/](docs/adr/) |
