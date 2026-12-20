import { layoutTicket } from "./render.ts";
import { LINE_WIDTH, type Ticket } from "./ticket.ts";

/*
 * Traduction en commandes ESC/POS, comprises par les imprimantes thermiques courantes (Epson,
 * Xprinter, Rongta…). Le texte est envoyé dans la page de codes PC850, qui contient les lettres
 * accentuées du français.
 */

const ESC = 0x1b;
const GS = 0x1d;

/** Lettres hors ASCII de PC850 utiles en français (et quelques signes). */
const PC850: Readonly<Record<string, number>> = {
  Ç: 0x80,
  ü: 0x81,
  é: 0x82,
  â: 0x83,
  ä: 0x84,
  à: 0x85,
  ç: 0x87,
  ê: 0x88,
  ë: 0x89,
  è: 0x8a,
  ï: 0x8b,
  î: 0x8c,
  Ä: 0x8e,
  É: 0x90,
  ô: 0x93,
  ö: 0x94,
  û: 0x96,
  ù: 0x97,
  Ö: 0x99,
  Ü: 0x9a,
  "£": 0x9c,
  "×": 0x9e,
  "«": 0xae,
  "»": 0xaf,
  Á: 0xb5,
  Â: 0xb6,
  À: 0xb7,
  Ê: 0xd2,
  Ë: 0xd3,
  È: 0xd4,
  Í: 0xd6,
  Î: 0xd7,
  Ï: 0xd8,
  Ó: 0xe0,
  Ô: 0xe2,
  Ò: 0xe3,
  Ú: 0xe9,
  Û: 0xea,
  Ù: 0xeb,
  "°": 0xf8,
  "·": 0xfa,
};

/** Remplacements des signes typographiques absents de PC850. */
const FALLBACK: Readonly<Record<string, string>> = {
  "’": "'",
  "‘": "'",
  "“": '"',
  "”": '"',
  "–": "-",
  "—": "-",
  "…": "...",
  Œ: "OE",
  œ: "oe",
};

/** Texte en octets PC850 ; un caractère inconnu devient « ? ». */
export function encodePc850(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0x3f;
    if (code >= 0x20 && code < 0x7f) {
      bytes.push(code);
    } else if (PC850[char] !== undefined) {
      bytes.push(PC850[char]);
    } else if (FALLBACK[char] !== undefined) {
      bytes.push(...encodePc850(FALLBACK[char]));
    } else {
      const base = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      bytes.push(base.length === 1 && base !== char ? (base.codePointAt(0) ?? 0x3f) : 0x3f);
    }
  }
  return bytes;
}

export const ESCPOS = {
  /** Remise à zéro de l'imprimante. */
  init: [ESC, 0x40],
  /** Page de codes PC850 (Multilingual Latin I). */
  codePage: [ESC, 0x74, 2],
  bold: (on: boolean) => [ESC, 0x45, on ? 1 : 0],
  /** Double largeur et double hauteur. */
  large: (on: boolean) => [GS, 0x21, on ? 0x11 : 0x00],
  /** Avance de papier puis coupe partielle. */
  cut: [GS, 0x56, 0x42, 3],
  /** Impulsion sur la broche 2 du tiroir-caisse (env. 100 ms). */
  openDrawer: [ESC, 0x70, 0, 50, 250],
} as const;

/** Ticket complet en octets ESC/POS : texte, styles, coupe, et tiroir si demandé. */
export function encodeEscPos(ticket: Ticket, width = LINE_WIDTH): Uint8Array {
  const bytes: number[] = [...ESCPOS.init, ...ESCPOS.codePage];
  let bold = false;
  let large = false;
  for (const line of layoutTicket(ticket, width)) {
    if (line.bold !== bold) {
      bytes.push(...ESCPOS.bold(line.bold));
      bold = line.bold;
    }
    if (line.large !== large) {
      bytes.push(...ESCPOS.large(line.large));
      large = line.large;
    }
    bytes.push(...encodePc850(line.text), 0x0a);
  }
  if (bold) {
    bytes.push(...ESCPOS.bold(false));
  }
  if (large) {
    bytes.push(...ESCPOS.large(false));
  }
  bytes.push(...ESCPOS.cut);
  if (ticket.openDrawer) {
    bytes.push(...ESCPOS.openDrawer);
  }
  return Uint8Array.from(bytes);
}
