# 03 — Normes de code

## Langue

- Code, noms de fichiers, tables, colonnes : **anglais**.
- Interface, messages à l'utilisateur, documentation, commits : **français**.
- Les textes de l'interface sont centralisés (un fichier de messages par app), jamais écrits en dur dans les composants.

## Nommage

| Élément | Convention | Exemple |
|---|---|---|
| Fichiers | `kebab-case` | `order-summary.tsx` |
| Composants React | `PascalCase` | `OrderSummary` |
| Fonctions, variables | `camelCase` | `computeOrderTotal` |
| Constantes globales | `SCREAMING_SNAKE_CASE` | `MAX_ITEMS_PER_ORDER` |
| Types, interfaces | `PascalCase`, sans préfixe `I` | `Order`, `OrderLine` |
| Schémas Zod | `camelCase` + `Schema` | `createOrderSchema` |
| Tables, colonnes SQL | `snake_case`, tables au pluriel | `order_lines.unit_price` |
| Booléens | `is`/`has`/`can` | `isAvailable` |

## TypeScript

- `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`.
- Pas de `any`. Utiliser `unknown` puis valider avec Zod.
- Pas d'`enum` TypeScript : unions de chaînes ou objets `as const`.
- Types déduits des schémas Zod (`z.infer`) : une seule définition par concept, dans `packages/contracts`.
- Fonctions exportées : type de retour explicite.

## Structure et taille

- Une fonction fait une chose. Au-delà d'environ 40 lignes, on découpe.
- Un fichier au-delà d'environ 300 lignes est un signal de découpage.
- Pas de « utils » fourre-tout : nommer le module d'après ce qu'il fait.
- Le domaine (`packages/domain`) est **pur** : pas d'I/O, pas de date système implicite (on passe l'heure en paramètre), pas d'accès réseau ou base.

## Erreurs

- Erreurs métier typées (ex. `ProductUnavailableError`) dans `domain`, traduites en réponses HTTP dans la couche routes.
- Réponses d'erreur de l'API au format unique `{ error: { code, message, details? } }`, `code` stable en `SCREAMING_SNAKE_CASE`.
- Jamais de `catch` vide. Une erreur est soit gérée, soit relancée, soit journalisée.

## React

- Composants fonctionnels uniquement.
- Logique dans des hooks ; composants d'affichage sans appels réseau.
- Styles uniquement via les classes Tailwind issues des jetons du design system. Pas de couleur en dur.
- Accessibilité : vrais `<button>`, `<label>`, attributs `aria-*` pour les boutons-icônes.

## Commentaires et documentation

- Le code dit **quoi**, le commentaire dit **pourquoi**.
- Toute fonction exportée de `domain` et `contracts` a un commentaire TSDoc.
- Chaque paquet a un `README.md` court : rôle, points d'entrée, commandes.

## Dépendances

- Avant d'ajouter une dépendance : est-elle maintenue, légère, sans alternative déjà présente ?
- Justification dans la description de la PR.
- Versions exactes figées par le fichier de verrouillage.

## Propriété du code

- `CODEOWNERS` désigne le relecteur obligatoire de chaque zone.
- Tout le code appartient au titulaire des droits du dépôt (voir `LICENSE`).
- Aucun code copié d'une source dont la licence est incompatible ; tout extrait repris est cité avec sa source et sa licence.

---
_Dernière révision : 19/12/2026_
