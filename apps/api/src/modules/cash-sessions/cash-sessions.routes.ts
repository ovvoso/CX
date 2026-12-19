import {
  cashMovementInputSchema,
  cashSessionSchema,
  closeCashSessionInputSchema,
  openCashSessionInputSchema,
} from "@cx/contracts";
import { createRoute, z } from "@hono/zod-openapi";
import { requireDevice } from "../../auth/middleware.ts";
import type { AppDeps, AppEnv } from "../../env.ts";
import { body, createRouter, errorResponses, jsonContent } from "../../lib/openapi.ts";
import { deviceOf } from "../../lib/pos-actor.ts";
import {
  addMovement,
  closeSession,
  getCurrentSession,
  openSession,
} from "./cash-sessions.service.ts";

const security = [{ deviceToken: [] }];
const tags = ["Caisse : sessions"];
const params = z.object({ id: z.uuid() });

export function cashSessionRoutes(deps: AppDeps) {
  const app = createRouter<AppEnv>();
  const device = requireDevice(deps.db);

  app.openapi(
    createRoute({
      method: "post",
      path: "/device/cash-sessions",
      tags,
      security,
      summary: "Ouvrir la caisse avec un fond de caisse",
      middleware: [device] as const,
      request: { body: body(openCashSessionInputSchema) },
      responses: { 200: jsonContent(cashSessionSchema, "Session ouverte"), ...errorResponses },
    }),
    async (c) => c.json(await openSession(deps.db, deviceOf(c), c.req.valid("json")), 200),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/device/cash-sessions/current",
      tags,
      security,
      summary: "Session ouverte et son résumé (espèces attendues, totaux par moyen)",
      middleware: [device] as const,
      responses: { 200: jsonContent(cashSessionSchema, "Session ouverte"), ...errorResponses },
    }),
    async (c) => c.json(await getCurrentSession(deps.db, deviceOf(c)), 200),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/device/cash-sessions/{id}/movements",
      tags,
      security,
      summary: "Apport ou retrait d'espèces hors vente",
      middleware: [device] as const,
      request: { params, body: body(cashMovementInputSchema) },
      responses: { 200: jsonContent(cashSessionSchema, "Mouvement enregistré"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await addMovement(deps.db, deviceOf(c), c.req.valid("param").id, c.req.valid("json")),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/device/cash-sessions/{id}/close",
      tags,
      security,
      summary: "Clôturer : comptage, écart (validé par un manager s'il n'est pas nul)",
      middleware: [device] as const,
      request: { params, body: body(closeCashSessionInputSchema) },
      responses: { 200: jsonContent(cashSessionSchema, "Session clôturée"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await closeSession(deps.db, deviceOf(c), c.req.valid("param").id, c.req.valid("json")),
        200,
      ),
  );

  return app;
}
