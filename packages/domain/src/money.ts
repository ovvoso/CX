import type { Amount, SignedAmount } from "@cx/contracts";
import { DomainError } from "./errors.ts";

/** Vérifie qu'une valeur est un montant valide (entier sûr, positif ou nul). */
export function assertAmount(value: number, label = "Montant"): Amount {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new DomainError("INVALID_AMOUNT", `${label} invalide : ${value}`);
  }
  return value;
}

/** Additionne des montants signés en vérifiant qu'on reste dans les entiers sûrs. */
export function sumAmounts(values: readonly SignedAmount[]): SignedAmount {
  let total = 0;
  for (const value of values) {
    total += value;
    if (!Number.isSafeInteger(total)) {
      throw new DomainError("INVALID_AMOUNT", "Somme hors limites");
    }
  }
  return total;
}

/** Multiplie un montant par une quantité entière, sans dépasser les entiers sûrs. */
export function multiplyAmount(amount: Amount, quantity: number): Amount {
  const result = amount * quantity;
  if (!Number.isSafeInteger(result)) {
    throw new DomainError("INVALID_AMOUNT", "Montant hors limites");
  }
  return result;
}

const NO_BREAK_SPACE = "\u00A0";

/**
 * Formate un montant en GNF pour l'affichage : séparateur de milliers par espace insécable,
 * suffixe « GNF ». Exemple : 125000 → « 125 000 GNF ».
 * Pour les tickets thermiques, passer `separator: " "` (espace simple, compatible ESC/POS).
 */
export function formatGnf(
  amount: SignedAmount,
  options: { readonly separator?: string; readonly withCurrency?: boolean } = {},
): string {
  const separator = options.separator ?? NO_BREAK_SPACE;
  const withCurrency = options.withCurrency ?? true;
  const sign = amount < 0 ? "-" : "";
  const digits = Math.abs(amount).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  return withCurrency ? `${sign}${grouped}${separator}GNF` : `${sign}${grouped}`;
}
