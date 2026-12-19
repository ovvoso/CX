import { cancelOrderInputSchema, createOrderInputSchema, orderSchema } from "@cx/contracts";
import { createRoute, z } from "@hono/zod-openapi";
import { requireDevice } from "../../auth/middleware.ts";
import type { AppDeps, AppEnv } from "../../env.ts";
import { body, createRouter, errorResponses, jsonContent } from "../../lib/openapi.ts";
import { deviceOf } from "../../lib/pos-actor.ts";
import { cancelOrder, createOrder, getOrder } from "./orders.service.ts";

const security = [{ deviceToken: [] }];
const tags = ["Caisse : commandes"];
const params = z.object({ id: z.uuid() });

export function orderRoutes(deps: AppDeps) {
  const app = createRouter<AppEnv>();
  const device = requireDevice(deps.db);

  app.openapi(
    createRoute({
      method: "post",
      path: "/device/orders",
      tags,
      security,
      summary: "Créer une commande (prix et totaux recalculés par le serveur)",
      middleware: [device] as const,
      request: { body: body(createOrderInputSchema) },
      responses: {
        200: jsonContent(orderSchema, "Commande"),
        422: errorResponses[400],
        ...errorResponses,
      },
    }),
    async (c) => c.json(await createOrder(deps.db, deviceOf(c), c.req.valid("json")), 200),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/device/orders/{id}",
      tags,
      security,
      summary: "Lire une commande de cette caisse",
      middleware: [device] as const,
      request: { params },
      responses: { 200: jsonContent(orderSchema, "Commande"), ...errorResponses },
    }),
    async (c) => c.json(await getOrder(deps.db, deviceOf(c), c.req.valid("param").id), 200),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/device/orders/{id}/cancel",
      tags,
      security,
      summary: "Annuler une commande ouverte, sans paiement",
      middleware: [device] as const,
      request: { params, body: body(cancelOrderInputSchema) },
      responses: { 200: jsonContent(orderSchema, "Commande annulée"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await cancelOrder(deps.db, deviceOf(c), c.req.valid("param").id, c.req.valid("json")),
        200,
      ),
  );

  return app;
}
