import type { Database } from "@cx/db";
import { schema } from "@cx/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { Config } from "../config.ts";
import { hashSecret, verifySecret } from "../lib/hashing.ts";

/** Comptes du back-office : e-mail + mot de passe, sessions en cookie (docs/06, ADR 0008). */
export function createAuth(db: Database, config: Config) {
  return betterAuth({
    secret: config.AUTH_SECRET,
    baseURL: config.PUBLIC_URL,
    basePath: "/api/auth",
    trustedOrigins: config.CORS_ORIGINS,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.authUsers,
        session: schema.authSessions,
        account: schema.authAccounts,
        verification: schema.authVerifications,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      password: {
        hash: hashSecret,
        verify: ({ hash, password }) => verifySecret(hash, password),
      },
    },
    rateLimit: { enabled: config.NODE_ENV === "production", window: 60, max: 20 },
    telemetry: { enabled: false },
    advanced: {
      useSecureCookies: config.NODE_ENV === "production",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
