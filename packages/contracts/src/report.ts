import { z } from "zod";
import { idSchema } from "./ids.ts";
import { amountSchema, signedAmountSchema } from "./money.ts";
import { paymentMethodSchema } from "./payment.ts";

/** Jour comptable demandé (date de la vente dans le fuseau du restaurant) ; par défaut, aujourd'hui. */
export const dailyReportQuerySchema = z.object({ date: z.iso.date().optional() });

/** Ventes d'un produit sur la journée, ventes payées seulement. */
export const productSalesSchema = z.object({
  productId: idSchema,
  productName: z.string(),
  quantity: z.number().int().nonnegative(),
  /** Avant remise : la remise porte sur la commande, pas sur chaque produit. */
  revenue: amountSchema,
});

/** Session de caisse ouverte ce jour-là ou portant des ventes de ce jour. */
export const reportCashSessionSchema = z.object({
  id: idSchema,
  deviceName: z.string(),
  openedBy: z.string(),
  openedAt: z.iso.datetime({ offset: true }),
  openingFloat: amountSchema,
  closedBy: z.string().nullable(),
  closedAt: z.iso.datetime({ offset: true }).nullable(),
  expectedCash: signedAmountSchema.nullable(),
  countedCash: amountSchema.nullable(),
  variance: signedAmountSchema.nullable(),
  varianceReason: z.string().nullable(),
});

/** Rapport du jour (docs/00, « Rapports simples ») : ventes, produits, moyens de paiement, caisses. */
export const dailyReportSchema = z.object({
  date: z.iso.date(),
  timezone: z.string(),
  /** Ventes payées. */
  orders: z.number().int().nonnegative(),
  /** Total des ventes payées, remises déduites. */
  revenue: amountSchema,
  /** Panier moyen, arrondi au franc inférieur ; 0 sans vente. */
  averageTicket: amountSchema,
  discounts: amountSchema,
  cancelledOrders: z.number().int().nonnegative(),
  /** Ventes commencées mais pas encore payées. */
  openOrders: z.number().int().nonnegative(),
  /** Encaissé par moyen de paiement (remboursements déduits), pour les ventes du jour. */
  byPaymentMethod: z.record(paymentMethodSchema, signedAmountSchema),
  /** Du plus vendu (en montant) au moins vendu. */
  byProduct: z.array(productSalesSchema),
  cashSessions: z.array(reportCashSessionSchema),
});

export type DailyReport = z.infer<typeof dailyReportSchema>;
export type ProductSales = z.infer<typeof productSalesSchema>;
export type ReportCashSession = z.infer<typeof reportCashSessionSchema>;
