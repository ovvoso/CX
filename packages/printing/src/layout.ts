/**
 * Coupe un texte en lignes d'au plus `width` caractères, aux espaces quand c'est possible. Le
 * retrait du début (espaces) est gardé sur chaque ligne.
 */
export function wrap(text: string, width: number): string[] {
  return text.split("\n").flatMap((paragraph) => {
    const indent = /^ */.exec(paragraph)?.[0] ?? "";
    const room = Math.max(1, width - indent.length);
    return wrapParagraph(paragraph, room).map((line) => (line === "" ? "" : indent + line));
  });
}

function wrapParagraph(paragraph: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of paragraph.split(" ").filter((w) => w !== "")) {
    let rest = word;
    while (rest.length > width) {
      if (line !== "") {
        lines.push(line);
        line = "";
      }
      lines.push(rest.slice(0, width));
      rest = rest.slice(width);
    }
    if (line === "") {
      line = rest;
    } else if (line.length + 1 + rest.length <= width) {
      line = `${line} ${rest}`;
    } else {
      lines.push(line);
      line = rest;
    }
  }
  lines.push(line);
  return lines;
}

export function align(text: string, width: number, how: "left" | "center" | "right"): string {
  const gap = Math.max(0, width - text.length);
  if (how === "right") {
    return " ".repeat(gap) + text;
  }
  if (how === "center") {
    return (" ".repeat(Math.floor(gap / 2)) + text).trimEnd();
  }
  return text;
}

/**
 * Libellé à gauche, valeur à droite. Un libellé trop long passe sur plusieurs lignes ; la valeur
 * reste sur la dernière, alignée à droite.
 */
export function columns(left: string, right: string, width: number): string[] {
  const room = width - right.length - 1;
  const lines = wrap(left, Math.max(1, room));
  const last = lines.pop() ?? "";
  return [...lines, last + " ".repeat(Math.max(1, width - last.length - right.length)) + right];
}

/** Espaces insécables et fines (montants formatés) remplacés par des espaces simples. */
export function plain(text: string): string {
  return text.replace(/[\u00a0\u202f\u2009]/g, " ");
}
