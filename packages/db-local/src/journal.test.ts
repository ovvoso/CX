import type { SyncMutation } from "@cx/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { type LocalDatabase, localDatabase } from "./executor.ts";
import {
  appendAction,
  countByStatus,
  listActions,
  markRejected,
  markSent,
  pendingActions,
  pruneSent,
  recordAttempt,
} from "./journal.ts";
import { getValue, setValue } from "./key-values.ts";
import { MIGRATIONS, migrate } from "./migrations.ts";
import { memoryExecutor } from "./node-sqlite.test-utils.ts";

const uuid = (n: number) => `0190a000-0000-7000-8000-${String(n).padStart(12, "0")}`;

function opening(n: number): SyncMutation {
  return {
    id: uuid(n),
    type: "cash_session.opened",
    occurredAt: "2026-12-20T08:00:00.000Z",
    payload: { id: uuid(1000 + n), staffMemberId: uuid(999), openingFloat: 50_000 },
  };
}

let db: LocalDatabase;

beforeEach(async () => {
  const executor = memoryExecutor();
  await migrate(executor);
  db = localDatabase(executor);
});

describe("migrations", () => {
  it("s'appliquent une seule fois", async () => {
    const executor = memoryExecutor();
    expect(await migrate(executor)).toBe(MIGRATIONS.length);
    expect(await migrate(executor)).toBe(MIGRATIONS.length);
    const [row] = await executor.select<{ user_version: number }>("pragma user_version", []);
    expect(row?.user_version).toBe(MIGRATIONS.length);
  });
});

describe("journal", () => {
  it("garde l'ordre d'écriture et ignore une action réécrite", async () => {
    await appendAction(db, opening(2));
    await appendAction(db, opening(1));
    await appendAction(db, opening(2));
    expect((await pendingActions(db, 10)).map((m) => m.id)).toEqual([uuid(2), uuid(1)]);
    expect((await pendingActions(db, 1)).map((m) => m.id)).toEqual([uuid(2)]);
  });

  it("refuse une action mal formée", async () => {
    await expect(
      appendAction(db, { ...opening(1), payload: { openingFloat: -1 } } as unknown as SyncMutation),
    ).rejects.toThrow();
  });

  it("suit l'envoi : essais ratés, envoyées, refusées", async () => {
    for (const n of [1, 2, 3]) {
      await appendAction(db, opening(n));
    }
    await recordAttempt(db, [uuid(1), uuid(2)], "réseau coupé");
    await markSent(db, [uuid(1)], "2026-12-20T09:00:00.000Z");
    await markRejected(db, uuid(2), "INCONSISTENT_ORDER", "Totaux faux");
    await markSent(db, [], "2026-12-20T09:00:00.000Z");
    await recordAttempt(db, [], "rien");

    expect(await countByStatus(db)).toEqual({ pending: 1, sent: 1, rejected: 1 });
    const entries = await listActions(db);
    expect(entries.map((e) => [e.status, e.attempts, e.errorCode])).toEqual([
      ["sent", 1, null],
      ["rejected", 1, "INCONSISTENT_ORDER"],
      ["pending", 0, null],
    ]);
    expect((await listActions(db, entries[1]?.position)).map((e) => e.mutation.id)).toEqual([
      uuid(3),
    ]);

    await pruneSent(db, "2026-12-21T00:00:00.000Z");
    expect(await countByStatus(db)).toEqual({ pending: 1, sent: 0, rejected: 1 });
  });
});

describe("valeurs persistantes", () => {
  it("lit, écrit et remplace", async () => {
    expect(await getValue(db, "cursor")).toBeNull();
    await setValue(db, "cursor", "a");
    await setValue(db, "cursor", "b");
    expect(await getValue(db, "cursor")).toBe("b");
  });
});
