import { createDatabase } from "@cx/db";
import { loadConfig } from "../config.ts";
import { createRestaurantWithOwner } from "../modules/restaurants/restaurants.service.ts";

/*
 * Crée un restaurant et le rattache à un compte déjà inscrit (propriétaire).
 * Usage : pnpm --filter @cx/api restaurant:create "Le Bon Goût" proprio@exemple.com
 */
const [name, ownerEmail] = process.argv.slice(2);
if (name === undefined || ownerEmail === undefined) {
  console.error('Usage : restaurant:create "<nom>" <e-mail du propriétaire>');
  process.exit(1);
}

const config = loadConfig();
const { db, close } = createDatabase(config.DATABASE_URL);
try {
  const { restaurantId } = await createRestaurantWithOwner(db, { name, ownerEmail });
  console.log(`Restaurant créé : ${restaurantId}`);
} finally {
  await close();
}
