import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Jeton d'appareil (caisse) : `cxd.<restaurantId>.<deviceId>.<secret>`.
 * Le restaurant et l'appareil sont lisibles pour retrouver la caisse sous RLS ; seul le
 * secret (256 bits aléatoires) prouve l'autorisation. En base, on ne garde que son SHA-256.
 */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATTERN = new RegExp(`^cxd\\.(${UUID})\\.(${UUID})\\.([A-Za-z0-9_-]{43})$`);

export interface ParsedDeviceToken {
  readonly restaurantId: string;
  readonly deviceId: string;
  readonly secret: string;
}

export function issueDeviceToken(
  restaurantId: string,
  deviceId: string,
): { token: string; secretHash: string } {
  const secret = randomBytes(32).toString("base64url");
  return { token: `cxd.${restaurantId}.${deviceId}.${secret}`, secretHash: hashToken(secret) };
}

export function parseDeviceToken(token: string): ParsedDeviceToken | null {
  const match = PATTERN.exec(token);
  if (match === null) {
    return null;
  }
  const [, restaurantId, deviceId, secret] = match;
  if (restaurantId === undefined || deviceId === undefined || secret === undefined) {
    return null;
  }
  return { restaurantId, deviceId, secret };
}

export function hashToken(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

/** Comparaison en temps constant, pour ne rien révéler par la durée de réponse. */
export function tokenMatches(secret: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashToken(secret), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
