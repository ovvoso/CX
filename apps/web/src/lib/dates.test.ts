import { describe, expect, it } from "vitest";
import { formatLongDate, formatTime, shiftDate } from "./dates.ts";

describe("dates des rapports", () => {
  it("passe au jour d'avant ou d'après, même entre deux mois ou deux années", () => {
    expect(shiftDate("2026-12-20", -1)).toBe("2026-12-19");
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDate("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("écrit le jour en toutes lettres et l'heure dans le fuseau du restaurant", () => {
    expect(formatLongDate("2026-12-20")).toBe("dimanche 20 décembre 2026");
    expect(formatTime("2026-12-20T23:30:00Z", "Africa/Conakry")).toBe("23:30");
    expect(formatTime("2026-12-20T23:30:00Z", "Asia/Tokyo")).toBe("08:30");
  });
});
