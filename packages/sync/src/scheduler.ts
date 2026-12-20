import type { SyncEngine, SyncStatus } from "./engine.ts";

/** Délai avant le prochain essai : 5 s, 10 s, 20 s… plafonné à 2 minutes après des échecs. */
export function nextDelay(status: SyncStatus, failures: number, intervalMs: number): number {
  if (status.state === "online") {
    return intervalMs;
  }
  return Math.min(5_000 * 2 ** Math.max(0, failures - 1), 120_000);
}

/**
 * Synchronise régulièrement : tout de suite au démarrage, puis à intervalle régulier, plus
 * souvent tant que le réseau manque. `stop` arrête la boucle. `unauthorized` l'arrête aussi :
 * la caisse a été révoquée.
 */
export function startSyncLoop(engine: SyncEngine, intervalMs = 30_000): { stop(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let failures = 0;

  async function tick() {
    let status: SyncStatus;
    try {
      status = await engine.sync();
    } catch {
      status = { ...(await engine.status()), state: "offline" };
    }
    failures = status.state === "online" ? 0 : failures + 1;
    if (!stopped && status.state !== "unauthorized") {
      timer = setTimeout(() => void tick(), nextDelay(status, failures, intervalMs));
    }
  }

  void tick();
  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
