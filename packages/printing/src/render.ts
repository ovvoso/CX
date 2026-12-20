import { align, columns, plain, wrap } from "./layout.ts";
import { LINE_WIDTH, type Ticket } from "./ticket.ts";

/** Ligne prête à imprimer : texte déjà coupé et aligné, avec son style. */
export interface PrintLine {
  readonly text: string;
  readonly bold: boolean;
  /** Double hauteur et double largeur : la ligne compte deux fois moins de caractères. */
  readonly large: boolean;
}

/** Met le ticket en lignes de `width` caractères (48 en police A sur 80 mm). */
export function layoutTicket(ticket: Ticket, width = LINE_WIDTH): PrintLine[] {
  const lines: PrintLine[] = [];
  for (const block of ticket.blocks) {
    switch (block.kind) {
      case "text": {
        const large = block.large ?? false;
        const room = large ? Math.floor(width / 2) : width;
        for (const text of wrap(plain(block.text), room)) {
          lines.push({
            text: align(text, room, block.align ?? "left"),
            bold: block.bold ?? false,
            large,
          });
        }
        break;
      }
      case "columns":
        for (const text of columns(plain(block.left), plain(block.right), width)) {
          lines.push({ text, bold: block.bold ?? false, large: false });
        }
        break;
      case "separator":
        lines.push({ text: (block.char ?? "-").repeat(width), bold: false, large: false });
        break;
      case "feed":
        for (let i = 0; i < block.lines; i += 1) {
          lines.push({ text: "", bold: false, large: false });
        }
        break;
    }
  }
  return lines;
}

/**
 * Ticket en texte brut, tel qu'il sortira de l'imprimante (sans les styles) : sert aux tests par
 * instantanés et à l'aperçu.
 */
export function renderText(ticket: Ticket, width = LINE_WIDTH): string {
  return layoutTicket(ticket, width)
    .map((line) => line.text)
    .join("\n");
}
