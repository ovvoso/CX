import { addPaymentInputSchema, orderSchema, refundInputSchema } from "@cx/contracts";
import { createRoute, z } from "@hono/zod-openapi";
import { requireDevice } from "../../auth/middleware.ts";
import type { AppDeps, AppEnv } from "../../env.ts";
import { body, createRouter, errorResponses, jsonContent } from "../../lib/openapi.ts";
import { deviceOf } from "../../lib/pos-actor.ts";
import { addPayment, refundOrder } from "./payments.service.ts";

const security = [{ deviceToken: [] }];
const tags = ["Caisse : paiements"];
const params = z.object({ id: z.uuid() });

export function paymentRoutes(deps: AppDeps) {
  const app = createRouter<AppEnv>();
  const device = requireDevice(deps.db);

  app.openapi(
    createRoute({
      method: "post",
      path: "/device/orders/{id}/payments",
      tags,
      security,
      summary: "Encaisser (espèces avec rendu, ou mobile money avec sa référence)",
      middleware: [device] as const,
      request: { params, body: body(addPaymentInputSchema) },
      responses: {
        200: jsonContent(orderSchema, "Commande mise à jour"),
        422: errorResponses[400],
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await addPayment(deps.db, deviceOf(c), c.req.valid("param").id, c.req.valid("json")),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/device/orders/{id}/refunds",
      tags,
      security,
      summary: "Rembourser une commande payée (validation manager)",
      middleware: [device] as const,
      request: { params, body: body(refundInputSchema) },
      responses: {
        200: jsonContent(orderSchema, "Commande remboursée"),
        422: errorResponses[400],
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        await refundOrder(deps.db, deviceOf(c), c.req.valid("param").id, c.req.valid("json")),
        200,
      ),
  );

  return app;
}
