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
    message: "minChoices doit être inférieur ou égal à maxChoices",
  })
  .refine((option) => option.maxChoices <= option.choices.length, {
    message: "maxChoices ne peut pas dépasser le nombre de choix",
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
