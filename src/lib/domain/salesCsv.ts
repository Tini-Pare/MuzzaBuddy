import { daysBetween, SHIFT_NAMES, type Shift } from "./dates";
import { matchName, normalize, PRODUCT_ALIASES } from "./names";

// Lee el CSV de ventas: una fila por producto y turno. No guarda nada: devuelve
// los turnos entendidos y los errores con sus filas.

export const CSV_COLUMNS = ["fecha", "turno", "producto", "unidades"] as const;
export const MAX_CSV_ROWS = 8000;
export const MAX_CSV_CHARS = 1_000_000;
/** El historial usa hasta 1000 turnos, y un año son unos 730. */
export const MAX_PAST_DAYS = 366;
const MAX_UNITS = 2000;

/** Con ";" porque es lo que Excel en español abre en columnas separadas. */
export const CSV_TEMPLATE = [
  CSV_COLUMNS.join(";"),
  "18/12/2026;mediodia;Muzzarella;21",
  "18/12/2026;mediodia;Napolitana;12",
  "18/12/2026;noche;Muzzarella;85",
  "18/12/2026;noche;Napolitana;42",
].join("\r\n");

export type ImportedShift = { date: string; shift: Shift; sales: Record<string, number> };
export type CsvError = { message: string; lines: number[] };
export type ParsedCsv = { shifts: ImportedShift[]; errors: CsvError[] };

/** Acepta 2026-12-18 y 18/12/2026 (Excel cambia la primera por la segunda). Null si no existe. */
export function parseDate(text: string): string | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const local = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  const [y, m, d] = iso ? iso.slice(1) : local ? [local[3], local[2], local[1]] : [];
  if (!y) return null;
  const date = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  // Date corrige el 31/2 al 3/3: si al volver no da lo mismo, la fecha no existe.
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : null;
}

/** Excel suele guardar el CSV en Windows-1252 y no en UTF-8: sin esto, "Jamón" llegaría roto. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

const cellsOf = (line: string, separator: string) =>
  line.split(separator).map((c) =>
    c
      .trim()
      .replace(/^"(.*)"$/, "$1")
      .trim(),
  );

/** `notStarted`: los turnos de hoy que todavía no empezaron, que no pueden tener ventas. */
export function parseSalesCsv(text: string, products: string[], today: string, notStarted: Shift[] = []): ParsedCsv {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
  const header = lines[0] ?? "";
  const separator = [";", "\t", ","].find((s) => header.includes(s)) ?? ",";
  const columns = cellsOf(header, separator).map(normalize);
  const missing = CSV_COLUMNS.filter((c) => !columns.includes(c));
  if (missing.length > 0) {
    return {
      shifts: [],
      errors: [
        {
          message: `En la primera fila falta${missing.length > 1 ? "n las columnas" : " la columna"} ${missing.join(", ")}`,
          lines: [1],
        },
      ],
    };
  }

  // Los errores iguales se juntan: un producto mal escrito puede estar en 300 filas.
  const errors = new Map<string, number[]>();
  const shifts = new Map<string, ImportedShift>();
  const productNames = new Map<string, string | null>(); // cada nombre se busca una sola vez
  let rows = 0;

  lines.forEach((line, i) => {
    if (i === 0 || line.replaceAll(separator, "").trim() === "") return;
    rows++;
    const fail = (message: string) => errors.set(message, [...(errors.get(message) ?? []), i + 1]);
    const cells = cellsOf(line, separator);
    const [dateText, shiftText, productText, unitsText] = CSV_COLUMNS.map((c) => cells[columns.indexOf(c)] ?? "");

    const date = parseDate(dateText);
    if (!date) return fail("La fecha tiene que ser como 18/12/2026 o 2026-12-18");
    const age = daysBetween(date, today);
    if (age < 0) return fail("La fecha es de un turno que todavía no pasó");
    if (age > MAX_PAST_DAYS) return fail("La fecha es de hace más de un año");

    const shift = normalize(shiftText);
    if (shift !== "mediodia" && shift !== "noche") return fail("El turno tiene que ser mediodia o noche");
    if (age === 0 && notStarted.includes(shift)) return fail(`El turno ${SHIFT_NAMES[shift]} de hoy todavía no empezó`);

    if (!productText) return fail("Falta el producto");
    if (!productNames.has(productText))
      productNames.set(productText, matchName(productText, products, PRODUCT_ALIASES));
    const product = productNames.get(productText);
    if (!product)
      return fail(`No hay un producto llamado "${productText.slice(0, 60)}": revisá el nombre o agregalo en "Recetas"`);

    const units = /^\d+$/.test(unitsText) ? Number(unitsText) : NaN;
    if (!(units <= MAX_UNITS)) return fail(`Las unidades tienen que ser un número entero entre 0 y ${MAX_UNITS}`);

    const key = `${date} ${shift}`;
    const entry = shifts.get(key) ?? { date, shift, sales: {} };
    if (product in entry.sales) return fail(`${product} está repetido en el turno ${SHIFT_NAMES[shift]} del ${date}`);
    entry.sales[product] = units;
    shifts.set(key, entry);
  });

  if (rows === 0) errors.set("El archivo no tiene ventas: agregá una fila por producto y turno", []);
  if (rows > MAX_CSV_ROWS)
    errors.set(`El archivo tiene ${rows} filas y el máximo es ${MAX_CSV_ROWS}: partilo en dos`, []);
  return {
    shifts: [...shifts.values()].sort((a, b) => a.date.localeCompare(b.date) || a.shift.localeCompare(b.shift)),
    errors: [...errors].map(([message, lines]) => ({ message, lines })),
  };
}
