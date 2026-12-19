"use client";

import { useParams } from "next/navigation";
import { useMyRestaurants } from "./queries.ts";

/** Restaurant de l'URL (`/r/[restaurantId]`) et rôle du compte connecté dans ce restaurant. */
export function useCurrentRestaurant() {
  const { restaurantId } = useParams<{ restaurantId: string }>();
  const query = useMyRestaurants();
  const restaurant = query.data?.find((r) => r.id === restaurantId);
  return { restaurantId, restaurant, isPending: query.isPending, error: query.error };
}
