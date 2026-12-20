import type { SqlExecutor } from "@cx/db-local";
import Database from "@tauri-apps/plugin-sql";

/**
 * Base locale de l'application installée : SQLite par le module SQL de Tauri, dans le dossier
 * de données de l'application (Windows, Android).
 */
export async function openTauriDatabase(name: string): Promise<SqlExecutor> {
  const database = await Database.load(`sqlite:${name}.db`);
  return {
    execute: (sql, params) => database.execute(sql, params),
    select: <T>(sql: string, params: unknown[]) => database.select<T[]>(sql, params),
  };
}
