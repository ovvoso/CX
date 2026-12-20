import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { SqlExecutor } from "./executor.ts";

/** Base SQLite en mémoire pour les tests, avec la même interface que le module SQL de Tauri. */
export function memoryExecutor(path = ":memory:"): SqlExecutor & { close(): void } {
  const database = new DatabaseSync(path);
  return {
    async execute(sql, params) {
      return database.prepare(sql).run(...(params as SQLInputValue[]));
    },
    async select<T>(sql: string, params: unknown[]) {
      return database.prepare(sql).all(...(params as SQLInputValue[])) as T[];
    },
    close: () => database.close(),
  };
}
