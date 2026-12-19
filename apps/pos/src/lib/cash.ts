/** Billets guinéens en circulation courante (GNF). */
export const GNF_NOTES = [1_000, 2_000, 5_000, 10_000, 20_000] as const;

const roundUp = (value: number, step: number) => Math.ceil(value / step) * step;

/**
 * Montants proposés d'un appui pour l'argent reçu (docs/10, « pavé de paiement ») : le montant
 * exact, puis les montants ronds au-dessus (multiples de 5 000, 10 000, 20 000 et 50 000),
 * sans doublon, du plus petit au plus grand.
 */
export function quickAmounts(due: number, count = 4): number[] {
  if (due <= 0) {
    return [];
  }
  const candidates = [due, ...[5_000, 10_000, 20_000, 50_000].map((step) => roundUp(due, step))];
  return [...new Set(candidates)].sort((a, b) => a - b).slice(0, count);
}
