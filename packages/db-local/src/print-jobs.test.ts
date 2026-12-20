import { beforeEach, describe, expect, it } from "vitest";
import { type LocalDatabase, localDatabase } from "./executor.ts";
import { migrate } from "./migrations.ts";
import { memoryExecutor } from "./node-sqlite.test-utils.ts";
import {
  addPrintJob,
  cancelPrintJob,
  markPrinted,
  markPrintFailed,
  prunePrinted,
  waitingPrintJobs,
} from "./print-jobs.ts";

let db: LocalDatabase;

beforeEach(async () => {
  const executor = memoryExecutor();
  await migrate(executor);
  db = localDatabase(executor);
});

const job = (n: number, createdAt = `2026-12-20T10:00:0${n}.000Z`) => ({
  id: `job-${n}`,
  label: `Ticket client 01-000${n}`,
  ticket: JSON.stringify({ blocks: [], openDrawer: false }),
  createdAt,
});

describe("file d'impression", () => {
  it("garde les tickets dans l'ordre, sans doublon, jusqu'à leur impression", async () => {
    await addPrintJob(db, job(1));
    await addPrintJob(db, job(2));
    await addPrintJob(db, job(1));
    expect((await waitingPrintJobs(db)).map((j) => j.id)).toEqual(["job-1", "job-2"]);

    await markPrintFailed(db, "job-1", "Imprimante injoignable");
    const [failed] = await waitingPrintJobs(db);
    expect(failed).toMatchObject({
      status: "failed",
      attempts: 1,
      error: "Imprimante injoignable",
    });

    await markPrinted(db, "job-1");
    await cancelPrintJob(db, "job-2");
    expect(await waitingPrintJobs(db)).toEqual([]);
  });

  it("oublie les tickets imprimés anciens", async () => {
    await addPrintJob(db, job(1, "2026-12-01T10:00:00.000Z"));
    await addPrintJob(db, job(2, "2026-12-20T10:00:00.000Z"));
    await markPrinted(db, "job-1");
    await markPrinted(db, "job-2");
    await prunePrinted(db, "2026-12-10T00:00:00.000Z");
    const rows = await db.query.printJobs.findMany();
    expect(rows.map((r) => r.id)).toEqual(["job-2"]);
  });
});
