import { createDatabase } from "../client.ts";
import { runMigrations } from "../migrate.ts";

/* Applique les migrations en attente sur DATABASE_URL : `pnpm --filter @cx/db db:migrate`. */
const url = process.env.DATABASE_URL;
if (url === undefined || url === "") {
  console.error("DATABASE_URL est requis");
  process.exit(1);
}
const { db, close } = createDatabase(url);
try {
  await runMigrations(db);
  console.log("Migrations appliquées.");
} finally {
  await close();
}
