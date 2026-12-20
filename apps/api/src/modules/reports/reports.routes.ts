import { dailyReportQuerySchema, dailyReportSchema } from "@cx/contracts";
import { createRoute } from "@hono/zod-openapi";
import { requireMember } from "../../auth/middleware.ts";
import type { AppDeps, AppEnv } from "../../env.ts";
import { createRouter, errorResponses, jsonContent, restaurantParams } from "../../lib/openapi.ts";
import { dailyReport } from "./reports.service.ts";

/** Rapports du back-office : le propriétaire et le manager consultent (docs/06). */
export function reportRoutes(deps: AppDeps) {
  const app = createRouter<AppEnv>();
  const readers = requireMember(deps.db, ["owner", "manager"]);

  app.openapi(
    createRoute({
      method: "get",
      path: "/restaurants/{restaurantId}/reports/daily",
      tags: ["Rapports"],
      security: [{ cookieAuth: [] }],
      summary: "Rapport d'une journée : ventes, produits, moyens de paiement, caisses",
      middleware: [readers] as const,
      request: { params: restaurantParams, query: dailyReportQuerySchema },
      responses: { 200: jsonContent(dailyReportSchema, "Rapport du jour"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        await dailyReport(deps.db, c.req.valid("param").restaurantId, c.req.valid("query").date),
        200,
      ),
  );

  return app;
}
