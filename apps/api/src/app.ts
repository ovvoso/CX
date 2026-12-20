import { OpenAPIHono } from "@hono/zod-openapi";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { loadSession } from "./auth/middleware.ts";
import type { AppDeps, AppEnv } from "./env.ts";
import { ApiError, handleError } from "./lib/errors.ts";
import { cashSessionRoutes } from "./modules/cash-sessions/cash-sessions.routes.ts";
import { deviceRoutes } from "./modules/devices/devices.routes.ts";
import { menuRoutes } from "./modules/menu/menu.routes.ts";
import { orderRoutes } from "./modules/orders/orders.routes.ts";
import { paymentRoutes } from "./modules/payments/payments.routes.ts";
import { reportRoutes } from "./modules/reports/reports.routes.ts";
import { restaurantRoutes } from "./modules/restaurants/restaurants.routes.ts";
import { staffRoutes } from "./modules/staff/staff.routes.ts";
import { syncRoutes } from "./modules/sync/sync.routes.ts";

/** Assemble l'API. Les dépendances sont injectées pour que les tests utilisent une vraie base jetable. */
export function createApp(deps: AppDeps) {
  const app = new OpenAPIHono<AppEnv>();

  app.use("*", secureHeaders());
  app.use(
    "*",
    cors({
      origin: (origin) => (deps.corsOrigins.includes(origin) ? origin : null),
      credentials: true,
      allowHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
      allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      maxAge: 600,
    }),
  );

  app.get("/health", (c) => c.json({ status: "ok" }));

  // Better Auth gère lui-même /api/auth/* (inscription, connexion, déconnexion, session).
  app.on(["GET", "POST"], "/api/auth/*", (c) => deps.auth.handler(c.req.raw));

  app.use("/v1/*", loadSession(deps.auth));
  app.route("/v1", restaurantRoutes(deps));
  app.route("/v1", deviceRoutes(deps));
  app.route("/v1", menuRoutes(deps));
  app.route("/v1", staffRoutes(deps));
  app.route("/v1", cashSessionRoutes(deps));
  app.route("/v1", orderRoutes(deps));
  app.route("/v1", paymentRoutes(deps));
  app.route("/v1", syncRoutes(deps));
  app.route("/v1", reportRoutes(deps));

  app.openAPIRegistry.registerComponent("securitySchemes", "cookieAuth", {
    type: "apiKey",
    in: "cookie",
    name: "better-auth.session_token",
    description: "Session du back-office (Better Auth)",
  });
  app.openAPIRegistry.registerComponent("securitySchemes", "deviceToken", {
    type: "http",
    scheme: "bearer",
    description: "Jeton d'appareil `cxd.…` remis à l'enregistrement de la caisse",
  });
  app.doc31("/openapi.json", {
    openapi: "3.1.0",
    info: { title: "API CX", version: "0.1.0", description: "API REST de CX (docs/01, docs/06)." },
  });

  app.notFound(() => {
    throw new ApiError(404, "NOT_FOUND", "Route introuvable");
  });
  app.onError(handleError);

  return app;
}

export type App = ReturnType<typeof createApp>;
