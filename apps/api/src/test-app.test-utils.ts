import { randomBytes } from "node:crypto";
import { createDatabase, type Database, runMigrations } from "@cx/db";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import { type App, createApp } from "./app.ts";
import { createAuth } from "./auth/better-auth.ts";
import { loadConfig } from "./config.ts";

/**
 * Base jetable PROPRE à l'API (`<base>_api`), pour que ses tests ne se mélangent pas à ceux de
 * @cx/db quand Turborepo les lance en parallèle. Elle est créée si besoin, puis vidée.
 */
async function apiDatabaseUrl(): Promise<string> {
  const base = process.env.DATABASE_URL;
  if (base === undefined || base === "") {
    throw new Error("DATABASE_URL est requis pour les tests d'intégration de @cx/api");
  }
  const url = new URL(base);
  const name = `${url.pathname.slice(1)}_api`;
  const admin = postgres(base, { max: 1, onnotice: () => {} });
  try {
    const [found] = await admin`select 1 from pg_database where datname = ${name}`;
    if (found === undefined) {
      await admin.unsafe(`create database "${name}"`);
    }
  } finally {
    await admin.end();
  }
  url.pathname = `/${name}`;
  return url.toString();
}

export const ORIGIN = "http://localhost:5173";

export interface TestContext {
  readonly app: App;
  readonly db: Database;
  readonly close: () => Promise<void>;
}

export async function setupTestApp(): Promise<TestContext> {
  const url = await apiDatabaseUrl();
  const { db, close } = createDatabase(url);
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`drop schema if exists public cascade`);
  await db.execute(sql`create schema public`);
  await runMigrations(db);
  const config = loadConfig({
    NODE_ENV: "test",
    DATABASE_URL: url,
    AUTH_SECRET: randomBytes(32).toString("hex"), // tiré au hasard à chaque lancement
    PUBLIC_URL: "http://localhost:3000",
    CORS_ORIGINS: ORIGIN,
  });
  const app = createApp({ db, auth: createAuth(db, config), corsOrigins: config.CORS_ORIGINS });
  return { app, db, close };
}

/** Inscrit un compte et renvoie le cookie de session à rejouer. */
export async function signUp(app: App, email: string, name = "Gérant"): Promise<string> {
  const response = await app.request("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ email, password: "motdepasse-solide", name }),
  });
  if (response.status !== 200) {
    throw new Error(`Inscription refusée (${response.status}) : ${await response.text()}`);
  }
  const cookie = response.headers.getSetCookie().find((c) => c.includes("session_token"));
  if (cookie === undefined) {
    throw new Error("Aucun cookie de session renvoyé");
  }
  return cookie.split(";")[0] ?? "";
}
