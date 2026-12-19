import { describe, expect, it } from "vitest";
import {
  attemptsLeft,
  initialLockout,
  type LockoutState,
  recordFailure,
  recordSuccess,
  remainingLock,
} from "./lockout.ts";

function fail(times: number, now = 0, from: LockoutState = initialLockout): LockoutState {
  let state = from;
  for (let i = 0; i < times; i++) {
    state = recordFailure(state, now);
  }
  return state;
}

describe("verrouillage du PIN", () => {
  it("laisse 5 essais, puis bloque une minute", () => {
    expect(attemptsLeft(fail(4))).toBe(1);
    expect(remainingLock(fail(4), 0)).toBe(0);
    const locked = fail(5, 1_000);
    expect(remainingLock(locked, 1_000)).toBe(60_000);
    expect(remainingLock(locked, 61_000)).toBe(0);
  });

  it("double la durée à chaque nouvel échec, sans dépasser 15 minutes", () => {
    expect(remainingLock(fail(6), 0)).toBe(120_000);
    expect(remainingLock(fail(7), 0)).toBe(240_000);
    expect(remainingLock(fail(20), 0)).toBe(15 * 60_000);
  });

  it("un PIN correct remet le compteur à zéro", () => {
    expect(recordSuccess()).toEqual(initialLockout);
    expect(attemptsLeft(recordSuccess())).toBe(5);
  });
});
