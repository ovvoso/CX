import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema/index.ts";

export type Database = PostgresJsDatabase<typeof schema>;

/** Connexion à PostgreSQL. L'URL vient toujours de l'environnement, jamais du code. */
export function createDatabase(url: string): { db: Database; close: () => Promise<void> } {
  const client = postgres(url, { max: 10 });
  const db = drizzle(client, { schema, casing: "snake_case" });
  return { db, close: () => client.end() };
}
