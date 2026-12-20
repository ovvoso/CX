import {
  myRestaurantSchema,
  receiptHeaderSchema,
  updateRestaurantInputSchema,
} from "@cx/contracts";
import { createRoute, z } from "@hono/zod-openapi";
import { requireMember } from "../../auth/middleware.ts";
import type { AppDeps, AppEnv } from "../../env.ts";
import { actorOf } from "../../lib/actor.ts";
import { unauthenticated } from "../../lib/errors.ts";
import {
  body,
  createRouter,
  errorResponses,
  jsonContent,
  restaurantParams,
} from "../../lib/openapi.ts";
import {
  getRestaurantSettings,
  listMyRestaurants,
  updateRestaurantSettings,
} from "./restaurants.service.ts";

export function restaurantRoutes(deps: AppDeps) {
  const app = createRouter<AppEnv>();

  app.openapi(
    createRoute({
      method: "get",
      path: "/me/restaurants",
      tags: ["Compte"],
      summary: "Restaurants accessibles au compte connecté",
      security: [{ cookieAuth: [] }],
      responses: {
        200: jsonContent(z.array(myRestaurantSchema), "Restaurants"),
        401: errorResponses[401],
      },
    }),
    async (c) => {
      const user = c.get("user");
      if (user === null) {
        throw unauthenticated();
      }
      return c.json(await listMyRestaurants(deps.db, user.id), 200);
    },
  );

  const settings = "/restaurants/{restaurantId}/settings";
  const tags = ["Restaurant"];
  const security = [{ cookieAuth: [] }];

  app.openapi(
    createRoute({
      method: "get",
      path: settings,
      tags,
      security,
      summary: "Nom et coordonnées du restaurant (en-tête des tickets)",
      middleware: [requireMember(deps.db, ["owner", "manager"])] as const,
      request: { params: restaurantParams },
      responses: { 200: jsonContent(receiptHeaderSchema, "Réglages"), ...errorResponses },
    }),
    async (c) =>
      c.json(await getRestaurantSettings(deps.db, c.req.valid("param").restaurantId), 200),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: settings,
      tags,
      security,
      summary: "Modifier le nom et les coordonnées du restaurant",
      middleware: [requireMember(deps.db, ["owner"])] as const,
      request: { params: restaurantParams, body: body(updateRestaurantInputSchema) },
      responses: { 200: jsonContent(receiptHeaderSchema, "Réglages modifiés"), ...errorResponses },
    }),
    async (c) =>
      c.json(await updateRestaurantSettings(deps.db, actorOf(c), c.req.valid("json")), 200),
  );

  return app;
}
