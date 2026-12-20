import { layoutTicket, type Ticket } from "@cx/printing";

/** Échappe le texte avant de le mettre dans la page imprimée. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** Page HTML d'un ticket : papier 80 mm, police à chasse fixe, 48 caractères par ligne. */
export function ticketHtml(ticket: Ticket): string {
  const lines = layoutTicket(ticket)
    .map((line) => {
      const style = [line.bold ? "font-weight:700" : "", line.large ? "font-size:2em" : ""]
        .filter(Boolean)
        .join(";");
      const text = escapeHtml(line.text) || "&nbsp;";
      return style === "" ? `<div>${text}</div>` : `<div style="${style}">${text}</div>`;
    })
    .join("");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Ticket</title><style>
@page { size: 80mm auto; margin: 0 }
body { margin: 0; padding: 2mm; width: 76mm; font: 9.5pt/1.25 ui-monospace, Consolas, monospace; white-space: pre; }
</style></head><body>${lines}</body></html>`;
}

/**
 * Impression par le navigateur (PWA de secours, ou imprimante installée sans ESC/POS) : le
 * ticket est mis dans un cadre caché puis confié à la fenêtre d'impression du système. On ne
 * peut pas savoir si le papier est sorti.
 */
export function printInBrowser(ticket: Ticket): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
    frame.srcdoc = ticketHtml(ticket);
    frame.addEventListener("load", () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        resolve();
      } catch (error) {
        reject(error);
      } finally {
        setTimeout(() => frame.remove(), 60_000);
      }
    });
    document.body.append(frame);
  });
}
