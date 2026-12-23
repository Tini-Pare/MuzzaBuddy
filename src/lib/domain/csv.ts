import { normalize } from "./names";

// Lo que comparten las importaciones de ventas y de stock. No sabe qué significan las columnas.

export const MAX_CSV_CHARS = 1_000_000;

export type CsvError = { message: string; lines: number[] };

/** Excel suele guardar el CSV en Windows-1252 y no en UTF-8: sin esto, "Jamón" llegaría roto. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Parte una fila en celdas. Lo que está entre comillas no se parte: "12,5" es una sola celda. */
function cellsOf(line: string, separator: string): string[] {
  const cells = [""];
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === separator && !quoted) cells.push("");
    else cells[cells.length - 1] += char;
  }
  return cells.map((c) => c.trim());
}

/** Las filas con las celdas en el orden de `columns`, sin las vacías, o el error si falta una columna. */
export function readTable(
  text: string,
  columns: readonly string[],
): { rows: { line: number; cells: string[] }[] } | { error: CsvError } {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
  const header = lines[0] ?? "";
  const separator = [";", "\t", ","].find((s) => header.includes(s)) ?? ",";
  const found = cellsOf(header, separator).map(normalize);
  const missing = columns.filter((c) => !found.includes(c));
  if (missing.length > 0) {
    const label = missing.length > 1 ? "faltan las columnas" : "falta la columna";
    return { error: { message: `En la primera fila ${label} ${missing.join(", ")}`, lines: [1] } };
  }
  const rows = lines.slice(1).flatMap((text, i) => {
    const all = cellsOf(text, separator);
    // La fila 1 es la de los nombres de las columnas.
    return all.some((c) => c) ? [{ line: i + 2, cells: columns.map((c) => all[found.indexOf(c)] ?? "") }] : [];
  });
  return { rows };
}

/** Junta los errores iguales: un nombre mal escrito puede estar en 300 filas. */
export function collectErrors() {
  const found = new Map<string, number[]>();
  return {
    add: (message: string, line?: number) => {
      found.set(message, [...(found.get(message) ?? []), ...(line ? [line] : [])]);
    },
    list: (): CsvError[] => [...found].map(([message, lines]) => ({ message, lines })),
  };
}
