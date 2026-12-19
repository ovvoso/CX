import { z } from "zod";
import { idSchema } from "./ids.ts";

/** Rôle d'un employé à la caisse (docs/06, « Autorisations »). */
export const staffRoleSchema = z.enum(["owner", "manager", "cashier"]);

/** Codes trop faciles à deviner : tous identiques (1111) ou suite (1234, 9876). */
function isTrivialPin(pin: string): boolean {
  const digits = [...pin].map(Number);
  const steps = new Set(digits.slice(1).map((digit, i) => digit - (digits[i] ?? 0)));
  return steps.size === 1 && [0, 1, -1].includes([...steps][0] ?? 2);
}

/** Code PIN de 4 à 6 chiffres. Il n'est jamais stocké ni renvoyé en clair. */
export const pinSchema = z
  .string()
  .regex(/^\d{4,6}$/, "Le PIN doit contenir 4 à 6 chiffres")
  .refine((pin) => !isTrivialPin(pin), { message: "PIN trop facile à deviner" });

export const staffMemberSchema = z.object({
  id: idSchema,
  fullName: z.string(),
  role: staffRoleSchema,
  isActive: z.boolean(),
});

export const createStaffInputSchema = z.strictObject({
  fullName: z.string().trim().min(1).max(80),
  role: staffRoleSchema,
  pin: pinSchema,
});

export const updateStaffInputSchema = z.strictObject({
  fullName: z.string().trim().min(1).max(80).optional(),
  role: staffRoleSchema.optional(),
  isActive: z.boolean().optional(),
});

export const resetPinInputSchema = z.strictObject({ pin: pinSchema });

/**
 * Employé tel que la caisse le reçoit : avec le PIN HACHÉ, pour vérifier les PIN hors ligne
 * (docs/06). Réservé au jeton d'appareil.
 */
export const deviceStaffMemberSchema = staffMemberSchema.extend({ pinHash: z.string() });

export type StaffRole = z.infer<typeof staffRoleSchema>;
export type StaffMember = z.infer<typeof staffMemberSchema>;
export type CreateStaffInput = z.infer<typeof createStaffInputSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffInputSchema>;
export type DeviceStaffMember = z.infer<typeof deviceStaffMemberSchema>;
