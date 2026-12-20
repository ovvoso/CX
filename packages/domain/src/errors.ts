/** Codes d'erreur métier, stables : l'API les renvoie tels quels au client. */
export type DomainErrorCode =
  | "INVALID_AMOUNT"
  | "PRODUCT_UNAVAILABLE"
  | "UNKNOWN_CHOICE"
  | "TOO_FEW_CHOICES"
  | "TOO_MANY_CHOICES"
  | "NEGATIVE_UNIT_PRICE"
  | "INVALID_QUANTITY"
  | "ORDER_ALREADY_SETTLED"
  | "PAYMENT_EXCEEDS_REMAINING"
  | "REFUND_EXCEEDS_PAID"
  | "VARIANCE_REASON_REQUIRED"
  | "INCONSISTENT_ORDER";

/** Erreur métier : une règle n'est pas respectée. Le message est en français, pour l'utilisateur. */
export class DomainError extends Error {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode, message: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
  }
}
