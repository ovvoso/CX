import { z } from "zod";
import type { S3Settings } from "./lib/photo-storage.ts";

/** Configuration lue depuis l'environnement (jamais de secret dans le code, docs/06). */
const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET doit faire au moins 32 caractères"),
  PUBLIC_URL: z.url(),
  CORS_ORIGINS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin !== ""),
    ),
  // Stockage des photos (compatible S3, ADR 0009). Tout ou rien : sans S3_BUCKET, l'envoi de
  // photos est désactivé et le reste de l'API fonctionne.
  S3_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().min(1).default("auto"),
  S3_BUCKET: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  S3_PUBLIC_URL: z.url().optional(),
  // Suivi des erreurs (Sentry) : facultatif ; sans DSN, les erreurs restent dans les journaux.
  SENTRY_DSN: z.url().optional(),
  SENTRY_ENVIRONMENT: z.string().min(1).optional(),
});

export type Config = z.infer<typeof configSchema>;

const S3_KEYS = [
  "S3_ENDPOINT",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_PUBLIC_URL",
] as const;

/** Réglages S3 complets, ou `null` si le stockage des photos n'est pas configuré. */
export function s3Settings(config: Config): S3Settings | null {
  const missing = S3_KEYS.filter((key) => config[key] === undefined);
  if (missing.length === S3_KEYS.length) {
    return null;
  }
  if (
    config.S3_ENDPOINT === undefined ||
    config.S3_BUCKET === undefined ||
    config.S3_ACCESS_KEY_ID === undefined ||
    config.S3_SECRET_ACCESS_KEY === undefined ||
    config.S3_PUBLIC_URL === undefined
  ) {
    throw new Error(`Configuration invalide : il manque ${missing.join(", ")}`);
  }
  return {
    endpoint: config.S3_ENDPOINT,
    region: config.S3_REGION,
    bucket: config.S3_BUCKET,
    accessKeyId: config.S3_ACCESS_KEY_ID,
    secretAccessKey: config.S3_SECRET_ACCESS_KEY,
    publicUrl: config.S3_PUBLIC_URL,
  };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // Une variable laissée vide chez l'hébergeur compte comme absente (ex. SENTRY_DSN="").
  const filled = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
  const result = configSchema.safeParse(filled);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join(".")} : ${issue.message}`,
    );
    throw new Error(`Configuration invalide :\n- ${problems.join("\n- ")}`);
  }
  return result.data;
}
