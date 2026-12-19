import type { Context } from "hono";
import type { AppEnv } from "../env.ts";
import { unauthenticated } from "./errors.ts";

/** Compte du back-office qui agit, dans le restaurant vérifié par `requireMember`. */
export interface Actor {
  readonly restaurantId: string;
  readonly userId: string;
}

export function actorOf(c: Context<AppEnv>): Actor {
  const user = c.get("user");
  if (user === null) {
    throw unauthenticated();
  }
  return { restaurantId: c.get("member").restaurantId, userId: user.id };
}
