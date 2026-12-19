import { z } from "zod";
import { idSchema } from "./ids.ts";
import { amountSchema, signedAmountSchema } from "./money.ts";

/** Un choix d'option, ex. « Grand (+5 000) ». Le supplément peut être négatif (ex. « Sans frites »). */
export const optionChoiceSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(60),
  priceDelta: signedAmountSchema,
});

/**
 * Une option de produit, ex. « Taille » ou « Suppléments ».
 * Le client doit choisir entre `minChoices` et `maxChoices` choix.
 */
export const productOptionSchema = z
  .object({
    id: idSchema,
    name: z.string().trim().min(1).max(60),
    minChoices: z.number().int().nonnegative(),
    maxChoices: z.number().int().positive(),
    choices: z.array(optionChoiceSchema).min(1),
  })
  .refine((option) => option.minChoices <= option.maxChoices, {
    message: "Le minimum de choix ne peut pas dépasser le maximum",
  })
  .refine((option) => option.maxChoices <= option.choices.length, {
    message: "Le maximum de choix ne peut pas dépasser le nombre de choix proposés",
  });

/** Un produit tel que la caisse le connaît (photo gérée ailleurs). */
export const productSchema = z.object({
  id: idSchema,
  categoryId: idSchema,
  name: z.string().trim().min(1).max(80),
  price: amountSchema,
  isAvailable: z.boolean(),
  options: z.array(productOptionSchema),
});

export type OptionChoice = z.infer<typeof optionChoiceSchema>;
export type ProductOption = z.infer<typeof productOptionSchema>;
export type Product = z.infer<typeof productSchema>;

/* ---------- Gestion du menu (back-office) ---------- */

const colorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Couleur au format #RRGGBB");
const sortOrderSchema = z.number().int().min(0).max(9_999);

/** Catégorie du menu, ex. « Burgers ». */
export const categorySchema = z.object({
  id: idSchema,
  name: z.string(),
  color: z.string().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
});

export const createCategoryInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(40),
  color: colorSchema.nullable().optional(),
  sortOrder: sortOrderSchema.optional(),
});

export const updateCategoryInputSchema = createCategoryInputSchema
  .partial()
  .extend({ isActive: z.boolean().optional() })
  .strict();

/** Option saisie par le manager : les identifiants sont créés par le serveur. */
export const optionInputSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(60),
    minChoices: z.number().int().min(0).max(20),
    maxChoices: z.number().int().min(1).max(20),
    choices: z
      .array(
        z.strictObject({ name: z.string().trim().min(1).max(60), priceDelta: signedAmountSchema }),
      )
      .min(1)
      .max(20),
  })
  .refine((option) => option.minChoices <= option.maxChoices, {
    message: "Le minimum de choix ne peut pas dépasser le maximum",
  })
  .refine((option) => option.maxChoices <= option.choices.length, {
    message: "Le maximum de choix ne peut pas dépasser le nombre de choix proposés",
  });

export const createProductInputSchema = z.strictObject({
  categoryId: idSchema,
  name: z.string().trim().min(1).max(80),
  price: amountSchema,
  isAvailable: z.boolean().optional(),
  sortOrder: sortOrderSchema.optional(),
  options: z.array(optionInputSchema).max(10).optional(),
});

/** Mise à jour partielle. `options`, s'il est fourni, remplace toutes les options du produit. */
export const updateProductInputSchema = createProductInputSchema.partial().strict();

/** Produit tel que le back-office le gère (avec son ordre d'affichage et sa photo). */
export const menuProductSchema = productSchema.extend({
  sortOrder: z.number().int(),
  /** Adresse publique de la photo, ou `null` s'il n'y en a pas (ADR 0009). */
  imageUrl: z.string().nullable(),
});

/** Photos acceptées : formats d'image courants, 2 Mo au plus (le back-office les réduit avant). */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 2_000_000;
export type PhotoType = (typeof PHOTO_TYPES)[number];

/** Menu complet : catégories et produits, triés par ordre d'affichage. */
export const menuSchema = z.object({
  categories: z.array(categorySchema),
  products: z.array(menuProductSchema),
});

export type Category = z.infer<typeof categorySchema>;
export type CreateCategoryInput = z.infer<typeof createCategoryInputSchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategoryInputSchema>;
export type OptionInput = z.infer<typeof optionInputSchema>;
export type CreateProductInput = z.infer<typeof createProductInputSchema>;
export type UpdateProductInput = z.infer<typeof updateProductInputSchema>;
export type MenuProduct = z.infer<typeof menuProductSchema>;
export type Menu = z.infer<typeof menuSchema>;
