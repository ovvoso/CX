import {
  categorySchema,
  createCategoryInputSchema,
  createProductInputSchema,
  menuProductSchema,
  menuSchema,
  updateCategoryInputSchema,
  updateProductInputSchema,
} from "@cx/contracts";
import { createRoute, z } from "@hono/zod-openapi";
import { requireDevice, requireMember } from "../../auth/middleware.ts";
import type { AppDeps, AppEnv } from "../../env.ts";
import { actorOf } from "../../lib/actor.ts";
import {
  body,
  createRouter,
  errorResponses,
  jsonContent,
  restaurantParams,
} from "../../lib/openapi.ts";
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  getMenu,
  updateCategory,
  updateProduct,
} from "./menu.service.ts";

const security = [{ cookieAuth: [] }];
const tags = ["Menu"];
const withId = restaurantParams.extend({ id: z.uuid() });

/** Gestion du menu (propriétaire, manager) et menu de la caisse (jeton d'appareil). */
export function menuRoutes(deps: AppDeps) {
  const app = createRouter<AppEnv>();
  const managers = requireMember(deps.db, ["owner", "manager"]);
  const base = "/restaurants/{restaurantId}/menu";

  app.openapi(
    createRoute({
      method: "get",
      path: base,
      tags,
      security,
      summary: "Menu complet (y compris ce qui est masqué à la caisse)",
      middleware: [managers] as const,
      request: { params: restaurantParams },
      responses: { 200: jsonContent(menuSchema, "Menu"), ...errorResponses },
    }),
    async (c) =>
      c.json(await getMenu(deps.db, c.req.valid("param").restaurantId, "back-office"), 200),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: `${base}/categories`,
      tags,
      security,
      summary: "Créer une catégorie",
      middleware: [managers] as const,
      request: { params: restaurantParams, body: body(createCategoryInputSchema) },
      responses: { 201: jsonContent(categorySchema, "Catégorie créée"), ...errorResponses },
    }),
    async (c) => c.json(await createCategory(deps.db, actorOf(c), c.req.valid("json")), 201),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: `${base}/categories/{id}`,
      tags,
      security,
      summary: "Modifier une catégorie (nom, couleur, ordre, active)",
      middleware: [managers] as const,
      request: { params: withId, body: body(updateCategoryInputSchema) },
      responses: { 200: jsonContent(categorySchema, "Catégorie modifiée"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await updateCategory(deps.db, actorOf(c), c.req.valid("param").id, c.req.valid("json")),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: `${base}/categories/{id}`,
      tags,
      security,
      summary: "Supprimer une catégorie vide",
      middleware: [managers] as const,
      request: { params: withId },
      responses: { 204: { description: "Catégorie supprimée" }, ...errorResponses },
    }),
    async (c) => {
      await deleteCategory(deps.db, actorOf(c), c.req.valid("param").id);
      return c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: `${base}/products`,
      tags,
      security,
      summary: "Créer un produit, avec ses options",
      middleware: [managers] as const,
      request: { params: restaurantParams, body: body(createProductInputSchema) },
      responses: { 201: jsonContent(menuProductSchema, "Produit créé"), ...errorResponses },
    }),
    async (c) => c.json(await createProduct(deps.db, actorOf(c), c.req.valid("json")), 201),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: `${base}/products/{id}`,
      tags,
      security,
      summary: "Modifier un produit (les options fournies remplacent les anciennes)",
      middleware: [managers] as const,
      request: { params: withId, body: body(updateProductInputSchema) },
      responses: { 200: jsonContent(menuProductSchema, "Produit modifié"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await updateProduct(deps.db, actorOf(c), c.req.valid("param").id, c.req.valid("json")),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: `${base}/products/{id}`,
      tags,
      security,
      summary: "Supprimer un produit (les tickets passés le gardent)",
      middleware: [managers] as const,
      request: { params: withId },
      responses: { 204: { description: "Produit supprimé" }, ...errorResponses },
    }),
    async (c) => {
      await deleteProduct(deps.db, actorOf(c), c.req.valid("param").id);
      return c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/device/menu",
      tags,
      security: [{ deviceToken: [] }],
      summary: "Menu de la caisse : catégories actives et produits disponibles",
      middleware: [requireDevice(deps.db)] as const,
      responses: { 200: jsonContent(menuSchema, "Menu"), 401: errorResponses[401] },
    }),
    async (c) => c.json(await getMenu(deps.db, c.get("device").restaurantId, "pos"), 200),
  );

  return app;
}
