import { type Database, schema, withRestaurant } from "@cx/db";
import { and, eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import type { AppEnv, MemberRole } from "../env.ts";
import { ApiError, forbidden, unauthenticated } from "../lib/errors.ts";
import type { Auth } from "./better-auth.ts";
import { parseDeviceToken, tokenMatches } from "./device-token.ts";

/** Lit la session du back-office (cookie) si elle existe ; ne bloque pas. */
export function loadSession(auth: Auth) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    c.set(
      "user",
      session === null
        ? null
        : { id: session.user.id, email: session.user.email, name: session.user.name },
    );
    await next();
  });
}

/**
 * Exige un compte connecté membre du restaurant `:restaurantId`, avec l'un des rôles donnés.
 * Le refus est la règle par défaut (docs/06).
 */
export function requireMember(db: Database, roles: readonly MemberRole[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get("user");
    if (user === null) {
      throw unauthenticated();
    }
    const restaurantId = c.req.param("restaurantId");
    if (restaurantId === undefined) {
      throw forbidden();
    }
    const [membership] = await db
      .select({ role: schema.restaurantMembers.role })
      .from(schema.restaurantMembers)
      .where(
        and(
          eq(schema.restaurantMembers.userId, user.id),
          eq(schema.restaurantMembers.restaurantId, restaurantId),
        ),
      );
    if (membership === undefined || !roles.includes(membership.role)) {
      throw forbidden();
    }
    c.set("member", { restaurantId, role: membership.role });
    await next();
  });
}

/** Exige un jeton d'appareil valide et non révoqué (`Authorization: Bearer cxd.…`). */
export function requireDevice(db: Database) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const header = c.req.header("authorization") ?? "";
    const parsed = header.startsWith("Bearer ") ? parseDeviceToken(header.slice(7)) : null;
    if (parsed === null) {
      throw unauthenticated();
    }
    const [device] = await withRestaurant(db, parsed.restaurantId, (tx) =>
      tx.select().from(schema.devices).where(eq(schema.devices.id, parsed.deviceId)),
    );
    if (device === undefined || !tokenMatches(parsed.secret, device.tokenHash)) {
      throw unauthenticated();
    }
    if (device.revokedAt !== null) {
      throw new ApiError(401, "DEVICE_REVOKED", "Cette caisse a été révoquée");
    }
    c.set("device", {
      id: device.id,
      restaurantId: device.restaurantId,
      code: device.code,
      name: device.name,
    });
    await next();
  });
}
