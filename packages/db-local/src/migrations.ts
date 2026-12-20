import type { SqlExecutor } from "./executor.ts";

/**
 * Migrations de la base locale, dans l'ordre. Chaque élément est appliqué une fois ; la version
 * atteinte est gardée dans `PRAGMA user_version`. Ne jamais modifier une migration publiée :
 * en ajouter une.
 */
export const MIGRATIONS: readonly (readonly string[])[] = [
  [
    `create table journal (
      position integer primary key autoincrement,
      id text not null unique,
      type text not null,
      payload text not null,
      occurred_at text not null,
      status text not null default 'pending' check (status in ('pending', 'sent', 'rejected')),
      attempts integer not null default 0,
      error_code text,
      error_message text,
      sent_at text
    )`,
    "create index journal_status_idx on journal (status, position)",
    "create table key_values (key text primary key, value text not null)",
  ],
  [
    `create table print_jobs (
      position integer primary key autoincrement,
      id text not null unique,
      label text not null,
      ticket text not null,
      created_at text not null,
      status text not null default 'pending' check (status in ('pending', 'printed', 'failed')),
      attempts integer not null default 0,
      error text
    )`,
    "create index print_jobs_status_idx on print_jobs (status, position)",
  ],
];

export async function migrate(executor: SqlExecutor): Promise<number> {
  const [row] = await executor.select<{ user_version: number }>("pragma user_version", []);
  const current = row?.user_version ?? 0;
  for (const [index, statements] of MIGRATIONS.entries()) {
    const version = index + 1;
    if (version <= current) {
      continue;
    }
    for (const statement of statements) {
      await executor.execute(statement, []);
    }
    await executor.execute(`pragma user_version = ${version}`, []);
  }
  return MIGRATIONS.length;
}
