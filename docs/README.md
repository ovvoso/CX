# Documentation de référence CX

Ces documents sont **la source de vérité** du projet. Le code doit s'y conformer ; si le code et un document divergent, c'est un bug (de l'un ou de l'autre) à corriger.

## Ordre de lecture conseillé

1. [00 — Vision et périmètre](00-vision-perimetre.md)
2. [01 — Architecture](01-architecture.md)
3. [02 — Stack technique](02-stack-technique.md)
4. [03 — Normes de code](03-normes-code.md)
5. [04 — Base de données](04-base-de-donnees.md)
6. [05 — Gestion des données](05-gestion-donnees.md)
7. [06 — Sécurité](06-securite.md)
8. [07 — Hors ligne et synchronisation](07-synchronisation-hors-ligne.md)
9. [08 — Impression et matériel](08-impression-materiel.md)
10. [09 — Paiements](09-paiements.md)
11. [10 — Design system](10-design-system.md)
12. [11 — Tests et qualité](11-tests-qualite.md)
13. [12 — Workflow Git](12-workflow-git.md)
14. [13 — Feuille de route du MVP](13-feuille-de-route.md)
15. [Glossaire](glossaire.md)
16. [Décisions d'architecture (ADR)](adr/README.md)

Guides pour le restaurant (formation et installation) : [caisse](guides/caisse.md), [back-office](guides/back-office.md), [mise en service](guides/mise-en-service.md).

## Faire évoluer la documentation

La documentation est **vivante** : elle évolue avec le projet, mais **uniquement à partir de décisions discutées et validées**.

```mermaid
flowchart TD
  B["Besoin de changement"] --> Q{"Changement majeur ?<br/>techno, données, règle métier,<br/>sécurité, architecture, identité"}
  Q -- Non --> PR["PR : code + documents concernés<br/>mis à jour ensemble"]
  Q -- Oui --> ADR["ADR « proposé »<br/>contexte, options, recommandation"]
  ADR --> D{"Discussion avec<br/>le propriétaire du projet"}
  D -- Refusé --> X["ADR « rejeté »<br/>rien ne change"]
  D -- Accepté --> ACC["ADR « accepté »"]
  ACC --> PR
  PR --> CI{"CI : documentation à jour ?"}
  CI -- Non --> PR
  CI -- Oui --> REV["Relecture et fusion"]
  REV --> R["Date de révision du document mise à jour"]
```

Règles :
- Une modification de document passe par une PR, comme du code.
- Un document n'anticipe jamais une décision non validée : on n'écrit pas « on utilisera X » tant que X n'est pas accepté.
- On ne réécrit pas l'histoire d'un ADR accepté : on crée un nouvel ADR et on marque l'ancien « remplacé par NNNN ».
- Chaque document indique sa date de dernière révision en bas de page.
- La CI (`scripts/check-docs-impact.ts`) signale toute PR qui modifie une zone suivie sans mettre à jour son document.
