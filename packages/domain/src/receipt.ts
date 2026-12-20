/*
 * Numérotation des tickets (docs/07) : chaque caisse numérote ses ventes elle-même, hors ligne
 * compris, avec son code puis le rang du jour (« 01-0042 »). Le rang repart à 1 chaque jour,
 * selon le fuseau horaire du restaurant.
 */

/** Jour d'exploitation d'un instant, dans le fuseau du restaurant (AAAA-MM-JJ). */
export function businessDateOf(at: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** Numéro lisible : code de la caisse puis rang du jour, ex. « 01-0042 ». */
export function formatReceiptNumber(deviceCode: number, rank: number): string {
  return `${String(deviceCode).padStart(2, "0")}-${String(rank).padStart(4, "0")}`;
}

/** Dernier rang attribué par une caisse pour un jour donné. */
export interface ReceiptCounter {
  readonly businessDate: string;
  readonly lastNumber: number;
}

/** Compteur après une nouvelle vente : rang suivant, ou 1 si le jour a changé. */
export function nextReceiptCounter(
  counter: ReceiptCounter | null,
  businessDate: string,
): ReceiptCounter {
  const last = counter?.businessDate === businessDate ? counter.lastNumber : 0;
  return { businessDate, lastNumber: last + 1 };
}

/**
 * Compteur de la caisse après avoir reçu celui du serveur (réinstallation, base locale perdue) :
 * pour un même jour, on garde le plus grand, pour ne jamais redonner un numéro déjà utilisé.
 * Les dates ISO se comparent comme des chaînes.
 */
export function mergeReceiptCounter(
  local: ReceiptCounter | null,
  remote: ReceiptCounter,
): ReceiptCounter {
  if (local === null || remote.businessDate > local.businessDate) {
    return remote;
  }
  if (remote.businessDate < local.businessDate) {
    return local;
  }
  return {
    businessDate: local.businessDate,
    lastNumber: Math.max(local.lastNumber, remote.lastNumber),
  };
}
