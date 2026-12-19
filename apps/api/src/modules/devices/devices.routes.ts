import { deviceRegistrationSchema, deviceSchema, registerDeviceInputSchema } from "@cx/contracts";
import { createRoute, z } from "@hono/zod-openapi";
import { requireDevice, requireMember } from "../../auth/middleware.ts";
import type { AppDeps, AppEnv } from "../../env.ts";
import { unauthenticated } from "../../lib/errors.ts";
import { createRouter, errorResponses, jsonContent, restaurantParams } from "../../lib/openapi.ts";
import { getDevices, registerDevice, revokeDevice } from "./devices.service.ts";

const cookie = [{ cookieAuth: [] }];

/** Routes des caisses : enregistrement, liste, révocation (back-office) et identité (caisse). */
export function deviceRoutes(deps: AppDeps) {
  const app = createRouter<AppEnv>();
  const managers = requireMember(deps.db, ["owner", "manager"]);

  app.openapi(
    createRoute({
      method: "post",
      path: "/restaurants/{restaurantId}/devices",
      tags: ["Caisses"],
      summary: "Enregistrer une caisse (le jeton n'est renvoyé qu'une fois)",
      security: cookie,
      middleware: [managers] as const,
      request: {
        params: restaurantParams,
        body: {
          content: { "application/json": { schema: registerDeviceInputSchema } },
          required: true,
        },
      },
      responses: {
        201: jsonContent(deviceRegistrationSchema, "Caisse enregistrée"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const user = c.get("user");
      if (user === null) {
        throw unauthenticated();
      }
      const input = c.req.valid("json");
      const result = await registerDevice(deps.db, {
        restaurantId: c.req.valid("param").restaurantId,
        userId: user.id,
        name: input.name,
        platform: input.platform,
      });
      return c.json(result, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/restaurants/{restaurantId}/devices",
      tags: ["Caisses"],
      summary: "Lister les caisses du restaurant",
      security: cookie,
      middleware: [managers] as const,
      request: { params: restaurantParams },
      responses: { 200: jsonContent(z.array(deviceSchema), "Caisses"), ...errorResponses },
    }),
    async (c) => c.json(await getDevices(deps.db, c.req.valid("param").restaurantId), 200),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/restaurants/{restaurantId}/devices/{deviceId}/revoke",
      tags: ["Caisses"],
      summary: "Révoquer une caisse perdue ou volée",
      security: cookie,
      middleware: [managers] as const,
      request: { params: restaurantParams.extend({ deviceId: z.uuid() }) },
      responses: { 200: jsonContent(deviceSchema, "Caisse révoquée"), ...errorResponses },
    }),
    async (c) => {
      const user = c.get("user");
      if (user === null) {
        throw unauthenticated();
      }
      const { restaurantId, deviceId } = c.req.valid("param");
      return c.json(await revokeDevice(deps.db, { restaurantId, deviceId, userId: user.id }), 200);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/device/me",
      tags: ["Caisses"],
      summary: "Identité de la caisse qui appelle (jeton d'appareil)",
      security: [{ deviceToken: [] }],
      middleware: [requireDevice(deps.db)] as const,
      responses: {
        200: jsonContent(
          z.object({
            id: z.uuid(),
            restaurantId: z.uuid(),
            code: z.number().int(),
            name: z.string(),
          }),
          "Caisse authentifiée",
        ),
        401: errorResponses[401],
      },
    }),
    (c) => c.json(c.get("device"), 200),
  );

  return app;
}
