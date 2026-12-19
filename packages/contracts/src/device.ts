import { z } from "zod";
import { idSchema } from "./ids.ts";

/** Plateforme d'un poste de caisse (PC Windows, tablette Android, navigateur en secours). */
export const devicePlatformSchema = z.enum(["windows", "android", "web"]);

/** Demande d'enregistrement d'une caisse par un manager. */
export const registerDeviceInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  platform: devicePlatformSchema,
});

/** Caisse telle que la voit le back-office. Le jeton n'en fait jamais partie. */
export const deviceSchema = z.object({
  id: idSchema,
  name: z.string(),
  platform: devicePlatformSchema,
  code: z.number().int().min(1).max(99),
  revokedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

/** Réponse à l'enregistrement : le jeton n'est montré qu'une seule fois. */
export const deviceRegistrationSchema = z.object({
  device: deviceSchema,
  token: z.string(),
});

export type DevicePlatform = z.infer<typeof devicePlatformSchema>;
export type RegisterDeviceInput = z.infer<typeof registerDeviceInputSchema>;
export type Device = z.infer<typeof deviceSchema>;
export type DeviceRegistration = z.infer<typeof deviceRegistrationSchema>;
