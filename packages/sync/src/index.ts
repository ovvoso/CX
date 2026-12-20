/**
 * @cx/sync — Synchronisation de la caisse : journal local, envoi ordonné et idempotent vers
 * `/sync/push`, réception des référentiels par `/sync/pull`, reprises (docs/07, ADR 0006).
 */
export * from "./engine.ts";
export * from "./scheduler.ts";
export * from "./transport.ts";
