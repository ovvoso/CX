import { formatGnf } from "@cx/domain";

/** Supplément d'un choix : « +5 000 GNF », « -2 000 GNF » ou « inclus ». */
export function formatDelta(delta: number): string {
  if (delta === 0) {
    return "inclus";
  }
  return delta > 0 ? `+${formatGnf(delta)}` : formatGnf(delta);
}
