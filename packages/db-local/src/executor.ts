import { drizzle, type SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema.ts";

/**
 * Accès SQLite minimal, celui du module SQL de Tauri (`execute`, `select`). Chaque appel est une
 * instruction indépendante : la base locale est conçue pour ne jamais avoir besoin de
 * transaction répartie sur plusieurs appels.
 */
export interface SqlExecutor {
  execute(sql: string, params: unknown[]): Promise<unknown>;
  /** Lignes sous forme d'objets, colonnes dans l'ordre de la requête. */
  select<T = Record<string, unknown>>(sql: string, params: unknown[]): Promise<T[]>;
}

export type LocalDatabase = SqliteRemoteDatabase<typeof schema>;

/** Drizzle branché sur un `SqlExecutor` (Tauri, ou `node:sqlite` dans les tests). */
export function localDatabase(executor: SqlExecutor): LocalDatabase {
  return drizzle(
    async (sql, params, method) => {
      if (method === "run") {
        await executor.execute(sql, params);
        return { rows: [] };
      }
      const rows = (await executor.select(sql, params)).map((row) => Object.values(row as object));
      return { rows: method === "get" ? (rows[0] ?? []) : rows };
    },
    { schema },
  );
}
