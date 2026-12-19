import { createDatabase } from "@cx/db";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { createAuth } from "./auth/better-auth.ts";
import { loadConfig } from "./config.ts";
import { logger } from "./lib/logger.ts";

const config = loadConfig();
const { db, close } = createDatabase(config.DATABASE_URL);
const app = createApp({ db, auth: createAuth(db, config), corsOrigins: config.CORS_ORIGINS });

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
