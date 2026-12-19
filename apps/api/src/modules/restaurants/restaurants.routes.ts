import { myRestaurantSchema } from "@cx/contracts";
import { createRoute, z } from "@hono/zod-openapi";
import type { AppDeps, AppEnv } from "../../env.ts";
import { unauthenticated } from "../../lib/errors.ts";
import { createRouter, errorResponses, jsonContent } from "../../lib/openapi.ts";
import { listMyRestaurants } from "./restaurants.service.ts";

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

  return app;
}
