import type { SqlExecutor } from "@cx/db-local";
import initSqlJs, { type SqlValue } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url";

/*
 * Base locale en mode navigateur (PWA de secours, mode démo, développement) : le même SQLite,
 * compilé en WebAssembly (sql.js), gardé dans IndexedDB. La base est réécrite après chaque
 * écriture, avant que l'appel ne rende la main : une vente enregistrée est sur le disque.
 */

const STORE = "databases";

let opened: Promise<IDBDatabase> | null = null;

function openStore(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("cx-caisse", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opened;
}

function call<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return openStore().then(
    (idb) =>
      new Promise<T>((resolve, reject) => {
        const transaction = idb.transaction(STORE, mode);
        const request = run(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = () => reject(transaction.error);
      }),
  );
}

/** Efface une base gardée dans le navigateur (en quittant le mode démo). */
export function deleteBrowserDatabase(name: string): Promise<unknown> {
  return call("readwrite", (store) => store.delete(name));
}

export async function openBrowserDatabase(name: string): Promise<SqlExecutor> {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const saved = await call<unknown>("readonly", (store) => store.get(name));
  const database = new SQL.Database(saved instanceof Uint8Array ? saved : undefined);
  // Copies écrites l'une après l'autre : une copie ancienne ne peut pas écraser une plus récente.
  let saving: Promise<unknown> = Promise.resolve();
  const save = () => {
    const bytes = database.export();
    saving = saving
      .catch(() => undefined)
      .then(() => call("readwrite", (store) => store.put(bytes, name)));
    return saving;
  };

  return {
    async execute(sql, params) {
      database.run(sql, params as SqlValue[]);
      await save();
      return undefined;
    },
    async select<T>(sql: string, params: unknown[]) {
      const statement = database.prepare(sql, params as SqlValue[]);
      const rows: T[] = [];
      try {
        while (statement.step()) {
          rows.push(statement.getAsObject() as T);
        }
      } finally {
        statement.free();
      }
      return rows;
    },
  };
}
