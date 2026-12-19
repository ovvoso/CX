const formatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Montant en francs guinéens, sans décimales : 45000 → « 45 000 GNF ». */
export function formatGnf(amount: number): string {
  return `${formatter.format(amount)} GNF`;
}

/** Supplément d'un choix : « +5 000 GNF », « −2 000 GNF », ou « inclus ». */
export function formatDelta(amount: number): string {
  if (amount === 0) {
    return "inclus";
  }
  return `${amount > 0 ? "+" : "−"}${formatGnf(Math.abs(amount))}`;
}
