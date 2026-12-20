/**
 * @cx/domain — Règles métier pures de CX : lignes de commande, totaux, paiements, clôture.
 *
 * Aucun accès réseau, base, disque ou horloge : tout est passé en paramètre, ce qui rend
 * chaque règle testable seule et réutilisable telle quelle par l'API et la caisse.
 */
export * from "./cash-session.ts";
export * from "./errors.ts";
export * from "./money.ts";
export * from "./order-line.ts";
export * from "./payments.ts";
export * from "./receipt.ts";
export * from "./totals.ts";
export * from "./verify-order.ts";
