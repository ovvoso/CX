import { SYNC_BATCH_MAX, type SyncMutation, type SyncPullResult } from "@cx/contracts";
import {
  appendAction,
  countByStatus,
  getValue,
  type LocalDatabase,
  markRejected,
  markSent,
  pendingActions,
  recordAttempt,
  setValue,
} from "@cx/db-local";
import { type SyncTransport, TransportError } from "./transport.ts";

/** Ce que l'indicateur de la caisse affiche (docs/07, « Ce que voit l'utilisateur »). */
export interface SyncStatus {
  /** `online` : tout est parti ; `syncing` : envoi en cours ; `offline` : en attente du réseau. */
  readonly state: "online" | "syncing" | "offline" | "unauthorized";
  readonly pending: number;
  /** Actions refusées par le serveur : à montrer au manager. */
  readonly rejected: number;
  readonly lastSyncAt: string | null;
}

export interface SyncEngineOptions {
  readonly db: LocalDatabase;
  readonly transport: SyncTransport;
  /** Référentiels reçus (menu, personnel…) : l'application les range et les affiche. */
  readonly onPull?: (result: SyncPullResult) => Promise<void> | void;
  readonly onStatus?: (status: SyncStatus) => void;
  readonly batchSize?: number;
  readonly now?: () => Date;
}

const CURSOR_KEY = "sync.cursor";
const LAST_SYNC_KEY = "sync.lastSyncAt";

/**
 * Moteur de synchronisation de la caisse (docs/07, ADR 0006) :
 * - `record` écrit une action dans le journal local ; la vente est finie, réseau ou pas ;
 * - `sync` envoie les actions en attente dans l'ordre, par lots, puis reçoit les référentiels.
 *   Une action acceptée ou déjà reçue sort de la file ; une action refusée est mise de côté,
 *   sans bloquer les suivantes. Une panne de réseau ou de serveur laisse tout en attente.
 */
export function createSyncEngine(options: SyncEngineOptions) {
  const { db, transport } = options;
  const batchSize = Math.min(options.batchSize ?? SYNC_BATCH_MAX, SYNC_BATCH_MAX);
  const now = options.now ?? (() => new Date());
  let state: SyncStatus["state"] = "offline";
  let running: Promise<SyncStatus> | null = null;

  async function status(): Promise<SyncStatus> {
    const counts = await countByStatus(db);
    return {
      state,
      pending: counts.pending,
      rejected: counts.rejected,
      lastSyncAt: await getValue(db, LAST_SYNC_KEY),
    };
  }

  async function publish(): Promise<SyncStatus> {
    const current = await status();
    options.onStatus?.(current);
    return current;
  }

  async function pushAll(): Promise<void> {
    for (;;) {
      const batch = await pendingActions(db, batchSize);
      if (batch.length === 0) {
        return;
      }
      const ids = batch.map((m) => m.id);
      let results: Awaited<ReturnType<SyncTransport["push"]>>["results"];
      try {
        ({ results } = await transport.push(batch));
      } catch (error) {
        await recordAttempt(db, ids, error instanceof Error ? error.message : String(error));
        throw error;
      }
      const byId = new Map(results.map((r) => [r.id, r]));
      const sent: string[] = [];
      for (const mutation of batch) {
        const result = byId.get(mutation.id);
        if (result === undefined) {
          // Réponse incomplète : on renverra cette action (le serveur ignore les doublons).
          continue;
        }
        if (result.status === "rejected") {
          await markRejected(db, mutation.id, result.code, result.message);
        } else {
          sent.push(mutation.id);
        }
      }
      await markSent(db, sent, now().toISOString());
      if (sent.length + results.filter((r) => r.status === "rejected").length < batch.length) {
        // Rien n'a avancé pour une partie du lot : on s'arrête pour ne pas boucler.
        return;
      }
    }
  }

  async function pull(): Promise<void> {
    const result = await transport.pull(await getValue(db, CURSOR_KEY));
    await options.onPull?.(result);
    await setValue(db, CURSOR_KEY, result.cursor);
  }

  async function run(): Promise<SyncStatus> {
    state = "syncing";
    await publish();
    try {
      await pushAll();
      await pull();
      state = "online";
      await setValue(db, LAST_SYNC_KEY, now().toISOString());
    } catch (error) {
      if (!(error instanceof TransportError)) {
        state = "offline";
        await publish();
        throw error;
      }
      state = error.kind === "unauthorized" ? "unauthorized" : "offline";
    }
    return publish();
  }

  return {
    /** Enregistre une action faite à la caisse. Ne touche jamais au réseau. */
    async record(mutation: SyncMutation): Promise<void> {
      await appendAction(db, mutation);
      await publish();
    },
    /** Lance un échange avec le serveur ; un seul à la fois (les appels se rejoignent). */
    sync(): Promise<SyncStatus> {
      running ??= run().finally(() => {
        running = null;
      });
      return running;
    },
    status,
  };
}

export type SyncEngine = ReturnType<typeof createSyncEngine>;
