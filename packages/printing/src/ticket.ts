/*
 * Description neutre d'un ticket (docs/08) : une suite de blocs, sans rien qui dépende d'une
 * imprimante. Les pilotes la traduisent (texte, ESC/POS, page HTML 80 mm).
 */

export type Align = "left" | "center" | "right";

export type TicketBlock =
  /** Texte, coupé en plusieurs lignes s'il est trop long. `large` : double hauteur et largeur. */
  | {
      readonly kind: "text";
      readonly text: string;
      readonly align?: Align | undefined;
      readonly bold?: boolean | undefined;
      readonly large?: boolean | undefined;
    }
  /** Libellé à gauche, montant à droite. */
  | {
      readonly kind: "columns";
      readonly left: string;
      readonly right: string;
      readonly bold?: boolean | undefined;
    }
  | { readonly kind: "separator"; readonly char?: "-" | "=" | undefined }
  | { readonly kind: "feed"; readonly lines: number };

export interface Ticket {
  readonly blocks: readonly TicketBlock[];
  /** Ouvrir le tiroir-caisse après l'impression (ticket client payé en espèces). */
  readonly openDrawer: boolean;
}

/** Largeur d'une ligne en police A sur papier 80 mm. */
export const LINE_WIDTH = 48;
