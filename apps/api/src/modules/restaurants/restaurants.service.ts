import type { MyRestaurant, ReceiptHeader, UpdateRestaurantInput } from "@cx/contracts";
import { type Database, schema, withRestaurant } from "@cx/db";
import { eq } from "drizzle-orm";
import type { Actor } from "../../lib/actor.ts";
import { writeAudit } from "../../lib/audit.ts";
import { ApiError, notFound } from "../../lib/errors.ts";
import { newId } from "../../lib/ids.ts";

/**
 * Crée un restaurant et en fait propriétaire un compte existant.
 * Pas de route publique : c'est une opération d'exploitation (script `create-restaurant`).
 */
export async function createRestaurantWithOwner(
  db: Database,
  input: { name: string; ownerEmail: string },
): Promise<{ restaurantId: string; ownerUserId: string }> {
  const [owner] = await db
    .select({ id: schema.authUsers.id })
    .from(schema.authUsers)
    .where(eq(schema.authUsers.email, input.ownerEmail.toLowerCase()));
  if (owner === undefined) {
    throw new ApiError(
      404,
      "NOT_FOUND",
      "Aucun compte avec cet e-mail : il doit d'abord s'inscrire",
    );
  }
  const restaurantId = newId();
  await withRestaurant(db, restaurantId, async (tx) => {
    await tx
      .insert(schema.restaurants)
      .values({ id: restaurantId, restaurantId, name: input.name });
    await tx
      .insert(schema.restaurantMembers)
      .values({ id: newId(), restaurantId, userId: owner.id, role: "owner" });
    await writeAudit(tx, {
      restaurantId,
      actorType: "system",
      actorId: null,
      action: "restaurant.created",
      entity: "restaurants",
      entityId: restaurantId,
      after: { name: input.name, ownerUserId: owner.id },
    });
  });
  return { restaurantId, ownerUserId: owner.id };
}

/** Restaurants auxquels un compte a accès, avec son rôle dans chacun. */
export async function listMyRestaurants(db: Database, userId: string): Promise<MyRestaurant[]> {
  const memberships = await db
    .select({
      restaurantId: schema.restaurantMembers.restaurantId,
      role: schema.restaurantMembers.role,
    })
    .from(schema.restaurantMembers)
    .where(eq(schema.restaurantMembers.userId, userId));
  const result: MyRestaurant[] = [];
  for (const membership of memberships) {
    const [restaurant] = await withRestaurant(db, membership.restaurantId, (tx) =>
      tx
        .select({ id: schema.restaurants.id, name: schema.restaurants.name })
        .from(schema.restaurants)
        .where(eq(schema.restaurants.id, membership.restaurantId)),
    );
    if (restaurant !== undefined) {
      result.push({ id: restaurant.id, name: restaurant.name, role: membership.role });
    }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

const headerColumns = {
  name: schema.restaurants.name,
  address: schema.restaurants.address,
  phone: schema.restaurants.phone,
  receiptFooter: schema.restaurants.receiptFooter,
};

/** Nom et coordonnées du restaurant, imprimés en tête des tickets (docs/08). */
export async function getRestaurantSettings(
  db: Database,
  restaurantId: string,
): Promise<ReceiptHeader> {
  const [row] = await withRestaurant(db, restaurantId, (tx) =>
    tx
      .select(headerColumns)
      .from(schema.restaurants)
      .where(eq(schema.restaurants.id, restaurantId)),
  );
  if (row === undefined) {
    throw notFound("Restaurant");
  }
  return row;
}

const orNull = (value: string | null) => (value === null || value === "" ? null : value);

/** Modifie le nom et les coordonnées ; la caisse les reçoit à sa prochaine synchro. Tracé. */
export function updateRestaurantSettings(
  db: Database,
  actor: Actor,
  input: UpdateRestaurantInput,
): Promise<ReceiptHeader> {
  return withRestaurant(db, actor.restaurantId, async (tx) => {
    const [before] = await tx
      .select(headerColumns)
      .from(schema.restaurants)
      .where(eq(schema.restaurants.id, actor.restaurantId));
    if (before === undefined) {
      throw notFound("Restaurant");
    }
    const after: ReceiptHeader = {
      name: input.name,
      address: orNull(input.address),
      phone: orNull(input.phone),
      receiptFooter: orNull(input.receiptFooter),
    };
    await tx
      .update(schema.restaurants)
      .set({ ...after, updatedAt: new Date() })
      .where(eq(schema.restaurants.id, actor.restaurantId));
    await writeAudit(tx, {
      restaurantId: actor.restaurantId,
      actorType: "user",
      actorId: actor.userId,
      action: "restaurant.updated",
      entity: "restaurants",
      entityId: actor.restaurantId,
      before,
      after,
    });
    return after;
  });
}
