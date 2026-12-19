import { sql } from "drizzle-orm";
import type { Database } from "./client.ts";

/** Transaction Drizzle, telle que la reçoit `withRestaurant`. */
export type TenantTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Exécute `work` dans une transaction limitée à un restaurant (docs/04, « Isolation »).
 *
 * Le restaurant est fixé avec `set_config(..., true)` : il ne vaut que pour cette transaction.
 * Les politiques RLS filtrent alors toutes les lectures et refusent toute écriture pour un
 * autre restaurant. C'est la SEULE façon autorisée d'accéder aux données métier.
 */
export async function withRestaurant<T>(
  db: Database,
  restaurantId: string,
  work: (tx: TenantTransaction) => Promise<T>,
): Promise<T> {
  if (!UUID.test(restaurantId)) {
    throw new Error("Identifiant de restaurant invalide");
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.restaurant_id', ${restaurantId}, true)`);
    return work(tx);
  });
}
