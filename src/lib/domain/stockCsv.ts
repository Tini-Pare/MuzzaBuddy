import { collectErrors, readTable, type CsvError } from "./csv";
import { INGREDIENT_ALIASES, matchName } from "./names";
import { parseAmount, toBaseUnit, type IngredientUnitInfo } from "./units";

// Lee el CSV del conteo de stock: una fila por insumo. No guarda nada.

export const STOCK_COLUMNS = ["insumo", "cantidad", "unidad"] as const;
/** Más que esto de un insumo no entra en una pizzería: si aparece, se confundió la unidad. */
const MAX_STOCK = 10_000;

type StockItem = IngredientUnitInfo & { id: string; name: string };
/** Cantidad contada de un insumo, ya en la unidad en que se guarda. */
export type StockCount = { id: string; quantity: number };

/** La planilla trae todos los insumos con la cantidad vacía: se completan los que se contaron. */
export const stockTemplate = (items: Pick<StockItem, "name" | "unit">[]): string =>
  [STOCK_COLUMNS.join(";"), ...items.map((i) => `${i.name};;${i.unit}`)].join("\r\n");

/** Las filas sin cantidad se saltean: son insumos que no se contaron. */
export function parseStockCsv(text: string, items: StockItem[]): { counts: StockCount[]; errors: CsvError[] } {
  const table = readTable(text, STOCK_COLUMNS);
  if ("error" in table) return { counts: [], errors: [table.error] };

  const errors = collectErrors();
  const names = items.map((i) => i.name);
  const counts = new Map<string, StockCount>();
  for (const { line, cells } of table.rows) {
    const [nameText, quantityText, unitText] = cells;
    if (!quantityText) continue;
    const name = matchName(nameText, names, INGREDIENT_ALIASES);
    const item = items.find((i) => i.name === name);
    if (!item) {
      errors.add(`No hay un insumo llamado "${nameText.slice(0, 60)}": usá los nombres de la planilla`, line);
      continue;
    }
    const amount = parseAmount(quantityText);
    if (amount === null) {
      errors.add("La cantidad tiene que ser un número, como 12 o 12,5", line);
      continue;
    }
    if (!unitText) {
      errors.add(`Falta la unidad de ${item.name}`, line);
      continue;
    }
    const converted = toBaseUnit(amount, unitText, item);
    if (!converted.ok) errors.add(`${item.name}: ${converted.reason}`, line);
    else if (converted.quantity > MAX_STOCK)
      errors.add(`La cantidad de ${item.name} es demasiado grande: revisá la unidad`, line);
    else if (counts.has(item.id)) errors.add(`${item.name} está repetido`, line);
    else counts.set(item.id, { id: item.id, quantity: converted.quantity });
  }
  if (counts.size === 0 && errors.list().length === 0)
    errors.add("El archivo no tiene cantidades: completá las de los insumos que contaste");
  return { counts: [...counts.values()], errors: errors.list() };
}
