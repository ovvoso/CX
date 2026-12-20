import { createDatabase } from "@cx/db";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { createAuth } from "./auth/better-auth.ts";
import { loadConfig, s3Settings } from "./config.ts";
import { initErrorReporting } from "./lib/error-reporting.ts";
import { logger } from "./lib/logger.ts";
import { createS3Storage } from "./lib/photo-storage.ts";

const config = loadConfig();
if (!initErrorReporting(config.SENTRY_DSN, config.SENTRY_ENVIRONMENT ?? config.NODE_ENV)) {
  logger.warn("Suivi des erreurs non configuré (SENTRY_DSN) : erreurs dans les journaux seulement");
}
const { db, close } = createDatabase(config.DATABASE_URL);
const s3 = s3Settings(config);
if (s3 === null) {
  logger.warn("Stockage des photos non configuré (S3_*) : l'envoi de photos est désactivé");
}
const app = createApp({
  db,
  auth: createAuth(db, config),
  corsOrigins: config.CORS_ORIGINS,
  photos: s3 === null ? null : createS3Storage(s3),
});

const server = serve({ fetch: app.fetch, port: config.PORT }, (info) => {
  logger.info({ port: info.port }, "API CX démarrée");
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => {
      void close().then(() => process.exit(0));
    });
  });
}
