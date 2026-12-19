# 12 — Workflow Git

## Branches

- `main` : toujours déployable, **protégée** (pas de push direct).
- Branches de travail courtes : `type/sujet-court`, ex. `feat/encaissement-especes`, `fix/arrondi-rendu`, `docs/securite`.

## Commits : Conventional Commits, en français

```
<type>(<portée>): <résumé à l'impératif, minuscule, sans point>

[corps facultatif : pourquoi, pas comment]
```

Types : `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `build`, `ci`.
Portées : `pos`, `web`, `api`, `domain`, `contracts`, `db`, `sync`, `ui`, `printing`, `docs`.

Exemple : `feat(pos): ajouter le pavé de billets pour le rendu`

**Interdit dans les commits** : trailers `Co-Authored-By`, mentions d'outils d'IA ou de sessions générées. Le hook `.githooks/commit-msg` et la CI les refusent.

Activer le hook une fois après le clonage :

```
git config core.hooksPath .githooks
```

## Pull requests

- Petites (idéalement moins de 400 lignes modifiées), un seul sujet.
- Description selon le modèle `.github/PULL_REQUEST_TEMPLATE.md`.
- CI verte + relecture par le propriétaire de la zone (`CODEOWNERS`).
- Fusion en **squash** ; le titre de la PR devient le message du commit (format Conventional Commits).

## Documentation dans les PR

Toute PR remplit la section « Impact sur la documentation » du modèle. La CI refuse une PR qui modifie une zone suivie sans mettre à jour son document, sauf justification. Un changement majeur exige un ADR accepté avant la PR (voir [AGENTS.md § 5](../AGENTS.md)).

## Versions

- SemVer pour la caisse et l'API (`MAJEUR.MINEUR.CORRECTIF`).
- `CHANGELOG.md` généré à partir des commits.
- Étiquettes Git `pos-v1.2.0`, `api-v1.2.0`.

---
_Dernière révision : 19/12/2026_
