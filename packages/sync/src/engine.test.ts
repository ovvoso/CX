import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SyncMutation, SyncPullResult, SyncResult } from "@cx/contracts";
import { getValue, listActions, localDatabase, migrate } from "@cx/db-local";
import { memoryExecutor } from "@cx/db-local/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSyncEngine, type SyncStatus } from "./engine.ts";
import { nextDelay, startSyncLoop } from "./scheduler.ts";
import { type SyncTransport, TransportError } from "./transport.ts";

const uuid = (n: number) => `0190a000-0000-7000-8000-${String(n).padStart(12, "0")}`;

function action(n: number): SyncMutation {
  return {
    id: uuid(n),
    type: "cash_session.opened",
    occurredAt: new Date(Date.UTC(2026, 11, 20, 8, 0, n)).toISOString(),
    payload: { id: uuid(100_000 + n), staffMemberId: uuid(999_999), openingFloat: n },
  };
}

/** Serveur imité : n'applique qu'une fois chaque mutation, peut être coupé ou refuser. */
class FakeServer implements SyncTransport {
  online = true;
  failure: "offline" | "server" | "unauthorized" = "offline";
  readonly applied: string[] = [];
  readonly batches: number[] = [];
  readonly rejectIds = new Set<string>();
  cursor = "c1";

  async push(mutations: readonly SyncMutation[]) {
    if (!this.online) {
      throw new TransportError(this.failure, "Réseau coupé");
    }
    this.batches.push(mutations.length);
    const results: SyncResult[] = mutations.map((m) => {
      if (this.rejectIds.has(m.id)) {
        return { id: m.id, status: "rejected", code: "INCONSISTENT_ORDER", message: "Faux" };
      }
      if (this.applied.includes(m.id)) {
        return { id: m.id, status: "already_processed", code: null, message: null };
      }
      this.applied.push(m.id);
      return { id: m.id, status: "accepted", code: null, message: null };
    });
    return { results };
  }

  async pull(cursor: string | null): Promise<SyncPullResult> {
    if (!this.online) {
      throw new TransportError(this.failure, "Réseau coupé");
    }
    const changed = cursor !== this.cursor;
    return {
      cursor: this.cursor,
      timezone: "Africa/Conakry",
      deviceCode: 1,
      receiptCounter: { businessDate: "2026-12-20", lastNumber: 0 },
      menu: changed ? { categories: [], products: [] } : null,
      staff: changed ? [] : null,
      restaurant: null,
    };
  }
}

async function setup(executor = memoryExecutor()) {
  await migrate(executor);
  const db = localDatabase(executor);
  const server = new FakeServer();
  const pulls: SyncPullResult[] = [];
  const statuses: SyncStatus[] = [];
  const engine = createSyncEngine({
    db,
    transport: server,
    onPull: (r) => {
      pulls.push(r);
    },
    onStatus: (s) => statuses.push(s),
    now: () => new Date("2026-12-20T12:00:00.000Z"),
  });
  return { db, server, engine, pulls, statuses };
}

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("moteur de synchronisation", () => {
  it("coupure en pleine vente : rien n'est perdu, tout part dans l'ordre au retour du réseau", async () => {
    const { server, engine, statuses } = await setup();
    server.online = false;
    await engine.record(action(1));
    await engine.record(action(2));
    expect(await engine.sync()).toMatchObject({ state: "offline", pending: 2 });
    await engine.record(action(3));

    server.online = true;
    expect(await engine.sync()).toMatchObject({ state: "online", pending: 0, rejected: 0 });
    expect(server.applied).toEqual([uuid(1), uuid(2), uuid(3)]);
    expect(statuses.map((s) => s.state)).toContain("syncing");
  });

  it("double envoi : une action déjà reçue sort de la file sans être appliquée deux fois", async () => {
    const { db, server, engine } = await setup();
    await engine.record(action(1));
    server.applied.push(uuid(1)); // reçue lors d'un envoi dont la réponse s'est perdue
    await engine.sync();
    expect(server.applied).toEqual([uuid(1)]);
    expect((await listActions(db)).map((e) => e.status)).toEqual(["sent"]);
    await engine.record(action(1)); // réécrire la même action ne la renvoie pas
    expect((await engine.sync()).pending).toBe(0);
  });

  it("reprise après redémarrage : les actions en attente survivent et partent", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cx-sync-"));
    dirs.push(dir);
    const file = join(dir, "caisse.db");
    const first = await setup(memoryExecutor(file));
    first.server.online = false;
    await first.engine.record(action(1));
    await first.engine.record(action(2));
    await first.engine.sync();

    const restarted = await setup(memoryExecutor(file));
    expect((await restarted.engine.status()).pending).toBe(2);
    await restarted.engine.sync();
    expect(restarted.server.applied).toEqual([uuid(1), uuid(2)]);
  });

  it("lot partiellement refusé : le refus est mis de côté, les suivantes partent", async () => {
    const { db, server, engine } = await setup();
    for (const n of [1, 2, 3]) {
      await engine.record(action(n));
    }
    server.rejectIds.add(uuid(2));
    expect(await engine.sync()).toMatchObject({ state: "online", pending: 0, rejected: 1 });
    expect(server.applied).toEqual([uuid(1), uuid(3)]);
    const rejected = (await listActions(db)).find((e) => e.status === "rejected");
    expect(rejected).toMatchObject({ errorCode: "INCONSISTENT_ORDER" });
    // Un refus ne repart pas au prochain envoi.
    await engine.sync();
    expect(server.batches).toEqual([3]);
  });

  it("1 000 actions en attente : envoyées par lots de 100, dans l'ordre", async () => {
    const { server, engine } = await setup();
    server.online = false;
    for (let n = 1; n <= 1_000; n++) {
      await engine.record(action(n));
    }
    server.online = true;
    expect(await engine.sync()).toMatchObject({ pending: 0 });
    expect(server.batches).toEqual(Array.from({ length: 10 }, () => 100));
    expect(server.applied).toEqual(Array.from({ length: 1_000 }, (_, i) => uuid(i + 1)));
  });

  it("compte les essais ratés, et s'arrête si la caisse est révoquée", async () => {
    const { db, server, engine } = await setup();
    await engine.record(action(1));
    server.online = false;
    server.failure = "server";
    await engine.sync();
    expect((await listActions(db))[0]).toMatchObject({ attempts: 1, status: "pending" });
    server.failure = "unauthorized";
    expect((await engine.sync()).state).toBe("unauthorized");
  });

  it("reçoit les référentiels, puis seulement ce qui a changé", async () => {
    const { db, server, engine, pulls } = await setup();
    await engine.sync();
    await engine.sync();
    expect(pulls.map((p) => p.menu === null)).toEqual([false, true]);
    server.cursor = "c2";
    await engine.sync();
    expect(pulls[2]?.menu).not.toBeNull();
    expect(await getValue(db, "sync.cursor")).toBe("c2");
    expect((await engine.status()).lastSyncAt).toBe("2026-12-20T12:00:00.000Z");
  });

  it("un seul échange à la fois", async () => {
    const { engine } = await setup();
    const [a, b] = [engine.sync(), engine.sync()];
    expect(a).toBe(b);
    await a;
  });

  it("une erreur inattendue remonte et laisse les actions en attente", async () => {
    const { engine, server } = await setup();
    await engine.record(action(1));
    server.push = async () => {
      throw new Error("bogue");
    };
    await expect(engine.sync()).rejects.toThrow("bogue");
    expect((await engine.status()).pending).toBe(1);
  });
});

describe("délai entre deux échanges", () => {
  const status = (state: SyncStatus["state"]): SyncStatus => ({
    state,
    pending: 0,
    rejected: 0,
    lastSyncAt: null,
  });

  it("régulier en ligne, de plus en plus espacé hors ligne, plafonné à 2 minutes", () => {
    expect(nextDelay(status("online"), 0, 30_000)).toBe(30_000);
    expect(nextDelay(status("offline"), 1, 30_000)).toBe(5_000);
    expect(nextDelay(status("offline"), 3, 30_000)).toBe(20_000);
    expect(nextDelay(status("offline"), 10, 30_000)).toBe(120_000);
  });
});

describe("boucle de synchronisation", () => {
  it("synchronise au démarrage, recommence, et s'arrête sur demande ou si la caisse est révoquée", async () => {
    vi.useFakeTimers();
    try {
      const { server, engine } = await setup();
      let calls = 0;
      const original = engine.sync;
      engine.sync = () => {
        calls++;
        return original();
      };
      const loop = startSyncLoop(engine, 1_000);
      await vi.advanceTimersByTimeAsync(10);
      expect(calls).toBe(1);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(calls).toBe(2);
      loop.stop();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(calls).toBe(2);

      server.online = false;
      server.failure = "unauthorized";
      startSyncLoop(engine, 1_000);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(calls).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
