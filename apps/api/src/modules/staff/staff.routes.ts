import {
  createStaffInputSchema,
  deviceStaffMemberSchema,
  resetPinInputSchema,
  staffMemberSchema,
  updateStaffInputSchema,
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
  createStaff,
  deleteStaff,
  getStaff,
  getStaffForDevice,
  resetPin,
  updateStaff,
} from "./staff.service.ts";

const security = [{ cookieAuth: [] }];
const tags = ["Personnel"];
const withId = restaurantParams.extend({ id: z.uuid() });

/** Personnel : le propriétaire gère, le manager consulte (docs/06, « Autorisations »). */
export function staffRoutes(deps: AppDeps) {
  const app = createRouter<AppEnv>();
  const readers = requireMember(deps.db, ["owner", "manager"]);
  const owners = requireMember(deps.db, ["owner"]);
  const base = "/restaurants/{restaurantId}/staff";

  app.openapi(
    createRoute({
      method: "get",
      path: base,
      tags,
      security,
      summary: "Lister le personnel",
      middleware: [readers] as const,
      request: { params: restaurantParams },
      responses: { 200: jsonContent(z.array(staffMemberSchema), "Personnel"), ...errorResponses },
    }),
    async (c) => c.json(await getStaff(deps.db, c.req.valid("param").restaurantId), 200),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: base,
      tags,
      security,
      summary: "Ajouter un employé avec son PIN",
      middleware: [owners] as const,
      request: { params: restaurantParams, body: body(createStaffInputSchema) },
      responses: { 201: jsonContent(staffMemberSchema, "Employé ajouté"), ...errorResponses },
    }),
    async (c) => c.json(await createStaff(deps.db, actorOf(c), c.req.valid("json")), 201),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: `${base}/{id}`,
      tags,
      security,
      summary: "Modifier un employé (nom, rôle, actif)",
      middleware: [owners] as const,
      request: { params: withId, body: body(updateStaffInputSchema) },
      responses: { 200: jsonContent(staffMemberSchema, "Employé modifié"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await updateStaff(deps.db, actorOf(c), c.req.valid("param").id, c.req.valid("json")),
        200,
      ),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: `${base}/{id}/pin`,
      tags,
      security,
      summary: "Changer le PIN d'un employé",
      middleware: [owners] as const,
      request: { params: withId, body: body(resetPinInputSchema) },
      responses: { 204: { description: "PIN changé" }, ...errorResponses },
    }),
    async (c) => {
      await resetPin(deps.db, actorOf(c), c.req.valid("param").id, c.req.valid("json").pin);
      return c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: `${base}/{id}`,
      tags,
      security,
      summary: "Retirer un employé",
      middleware: [owners] as const,
      request: { params: withId },
      responses: { 204: { description: "Employé retiré" }, ...errorResponses },
    }),
    async (c) => {
      await deleteStaff(deps.db, actorOf(c), c.req.valid("param").id);
      return c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/device/staff",
      tags,
      security: [{ deviceToken: [] }],
      summary: "Personnel actif, avec PIN hachés, pour la vérification à la caisse",
      middleware: [requireDevice(deps.db)] as const,
      responses: {
        200: jsonContent(z.array(deviceStaffMemberSchema), "Personnel"),
        401: errorResponses[401],
      },
    }),
    async (c) => c.json(await getStaffForDevice(deps.db, c.get("device").restaurantId), 200),
  );

  return app;
}
