/**
 * Verrouillage après des PIN ratés (docs/06) : au 5e échec de suite, la caisse se bloque une
 * minute, puis deux, quatre… jusqu'à 15 minutes. Un PIN correct remet le compteur à zéro.
 * Fonctions pures : l'heure est passée en paramètre.
 */
export interface LockoutState {
  readonly failures: number;
  readonly lockedUntil: number | null;
}

export const MAX_ATTEMPTS = 5;
const BASE_LOCK_MS = 60_000;
const MAX_LOCK_MS = 15 * 60_000;

export const initialLockout: LockoutState = { failures: 0, lockedUntil: null };

/** Millisecondes restantes de blocage (0 si la caisse n'est pas bloquée). */
export function remainingLock(state: LockoutState, now: number): number {
  return state.lockedUntil === null ? 0 : Math.max(0, state.lockedUntil - now);
}

export function recordFailure(state: LockoutState, now: number): LockoutState {
  const failures = state.failures + 1;
  if (failures < MAX_ATTEMPTS) {
    return { failures, lockedUntil: null };
  }
  const round = failures - MAX_ATTEMPTS; // 0 au 5e échec, 1 au 6e…
  const duration = Math.min(BASE_LOCK_MS * 2 ** round, MAX_LOCK_MS);
  return { failures, lockedUntil: now + duration };
}

export function recordSuccess(): LockoutState {
  return initialLockout;
}

/** Essais restants avant le blocage. */
export function attemptsLeft(state: LockoutState): number {
  return Math.max(0, MAX_ATTEMPTS - state.failures);
}
