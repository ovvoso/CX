import { syncPullResultSchema, syncPushInputSchema, syncPushResultSchema } from "@cx/contracts";
import { createRoute, z } from "@hono/zod-openapi";
import { requireDevice } from "../../auth/middleware.ts";
import type { AppDeps, AppEnv } from "../../env.ts";
import { body, createRouter, errorResponses, jsonContent } from "../../lib/openapi.ts";
import { deviceOf } from "../../lib/pos-actor.ts";
import { pullChanges, pushMutations } from "./sync.service.ts";

const security = [{ deviceToken: [] }];
const tags = ["Caisse : synchronisation"];

export function syncRoutes(deps: AppDeps) {
  const app = createRouter<AppEnv>();
  const device = requireDevice(deps.db);

  app.openapi(
    createRoute({
      method: "post",
      path: "/sync/push",
      tags,
      security,
      summary: "Envoyer les actions faites à la caisse (dans l'ordre, sans doublon)",
      middleware: [device] as const,
      request: { body: body(syncPushInputSchema) },
      responses: {
        200: jsonContent(syncPushResultSchema, "Sort de chaque mutation"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(await pushMutations(deps.db, deviceOf(c), c.req.valid("json").mutations), 200),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/sync/pull",
      tags,
      security,
      summary: "Recevoir le menu et le personnel s'ils ont changé",
      middleware: [device] as const,
      request: { query: z.object({ cursor: z.string().max(100).optional() }) },
      responses: {
        200: jsonContent(syncPullResultSchema, "Référentiels de la caisse"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await pullChanges(deps.db, deps.photos, deviceOf(c), c.req.valid("query").cursor),
        200,
      ),
  );

  return app;
}
