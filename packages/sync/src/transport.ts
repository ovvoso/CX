import type { SyncMutation, SyncPullResult, SyncPushResult } from "@cx/contracts";

/**
 * Pourquoi un échange avec le serveur a échoué :
 * - `offline` : pas de réseau ou serveur injoignable ; on réessaie plus tard ;
 * - `server` : le serveur a répondu par une panne (5xx) ; on réessaie plus tard ;
 * - `unauthorized` : jeton refusé (caisse révoquée) ; on arrête d'envoyer.
 */
export type TransportFailure = "offline" | "server" | "unauthorized";

export class TransportError extends Error {
  readonly kind: TransportFailure;

  constructor(kind: TransportFailure, message: string) {
    super(message);
    this.name = "TransportError";
    this.kind = kind;
  }
}

/** Accès au serveur (`/sync/push`, `/sync/pull`), fourni par l'application. */
export interface SyncTransport {
  push(mutations: readonly SyncMutation[]): Promise<SyncPushResult>;
  pull(cursor: string | null): Promise<SyncPullResult>;
}
