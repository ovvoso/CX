/**
 * Règles d'architecture de CX (docs/01-architecture.md, « Règles de dépendance »).
 * Toute modification de ce fichier exige une décision validée (ADR).
 */
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "pas-de-cycle",
      severity: "error",
      comment: "Aucune dépendance circulaire.",
      from: {},
      to: { circular: true },
    },
    {
      name: "apps-independantes",
      severity: "error",
      comment: "Une application ne dépend jamais d'une autre application.",
      from: { path: "^apps/([^/]+)/" },
      to: { path: "^apps/", pathNot: "^apps/$1/" },
    },
    {
      name: "contracts-zod-uniquement",
      severity: "error",
      comment: "packages/contracts ne dépend que de zod.",
      from: { path: "^packages/contracts/src/", pathNot: "\\.test(-utils)?\\.ts$" },
      to: { pathNot: ["^packages/contracts/", "node_modules/zod/"] },
    },
    {
      name: "domain-pur",
      severity: "error",
      comment: "packages/domain ne dépend que de contracts (aucun I/O, aucune bibliothèque).",
      from: { path: "^packages/domain/src/", pathNot: "\\.test(-utils)?\\.ts$" },
      to: { pathNot: ["^packages/(domain|contracts)/", "node_modules/zod/"] },
    },
    {
      name: "ui-sans-metier",
      severity: "error",
      comment: "packages/ui ne contient aucune logique métier.",
      from: { path: "^packages/ui/" },
      to: { path: "^packages/(domain|contracts|db|db-local|sync|printing)/" },
    },
    {
      name: "bases-isolees",
      severity: "error",
      comment: "db et db-local ne dépendent que de domain et contracts.",
      from: { path: "^packages/(db|db-local)/" },
      to: { path: "^packages/(sync|ui|printing)/|^apps/" },
    },
    {
      name: "sync-perimetre",
      severity: "error",
      comment: "packages/sync dépend uniquement de contracts et db-local.",
      from: { path: "^packages/sync/" },
      to: { path: "^packages/(db|ui|printing|domain)/" },
    },
    {
      name: "printing-perimetre",
      severity: "error",
      comment: "packages/printing dépend uniquement de contracts et domain.",
      from: { path: "^packages/printing/" },
      to: { path: "^packages/(db|db-local|sync|ui)/" },
    },
    {
      name: "web-sans-acces-base",
      severity: "error",
      comment: "apps/web passe toujours par l'API : jamais de base, de domaine ni de synchro.",
      from: { path: "^apps/web/" },
      to: { path: "^packages/(db|db-local|domain|sync|printing)/" },
    },
    {
      name: "api-perimetre",
      severity: "error",
      comment: "apps/api n'utilise ni l'interface, ni la base locale, ni la synchro client.",
      from: { path: "^apps/api/" },
      to: { path: "^packages/(ui|db-local|sync|printing)/" },
    },
    {
      name: "pos-sans-base-serveur",
      severity: "error",
      comment: "apps/pos n'accède jamais à PostgreSQL.",
      from: { path: "^apps/pos/" },
      to: { path: "^packages/db/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(dist|build|coverage|\\.turbo|\\.next)/" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs", ".json"],
    },
  },
};
