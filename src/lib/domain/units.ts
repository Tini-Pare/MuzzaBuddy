import { normalize } from "./names";

export type BaseUnit = "kg" | "l" | "unidad";

export type IngredientUnitInfo = { unit: BaseUnit; packSize: number | null; packLabel: string | null };

export type Conversion = { ok: true; quantity: number } | { ok: false; reason: string };

const WEIGHT: Record<string, number> = {
  kg: 1,
  kilo: 1,
  kilos: 1,
  kilogramo: 1,
  kilogramos: 1,
  g: 0.001,
  gr: 0.001,
  grs: 0.001,
  gramo: 0.001,
  gramos: 0.001,
};
const VOLUME: Record<string, number> = { l: 1, lt: 1, litro: 1, litros: 1, ml: 0.001, cc: 0.001 };
const UNITS = ["unidad", "unidades", "u", "un", "caja", "cajas"];
const PACKS = [
  "bolsa",
  "bolsas",
  "barra",
  "barras",
  "horma",
  "hormas",
  "lata",
  "latas",
  "paquete",
  "paquetes",
  "pack",
  "packs",
  "cajon",
  "cajones",
  "bulto",
  "bultos",
];

const round3 = (x: number) => Math.round(x * 1000) / 1000;

/** Un número como se escribe acá: "1.000" es mil, "12,5" es doce y medio. "12.5" también vale. Null si no es un número. */
export function parseAmount(text: string): number | null {
  const clean = text.trim();
  const thousands = /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(clean);
  const value = (thousands ? clean.replaceAll(".", "") : clean).replace(",", ".");
  return /^\d+(\.\d+)?$/.test(value) ? Number(value) : null;
}

/** Al revés, para mostrarlo en un campo: 12.5 → "12,5". */
export const formatAmount = (value: number): string => String(round3(value)).replace(".", ",");

/**
 * Pasa una cantidad a la unidad en que se guarda el insumo. "media bolsa de
 * harina" llega como { quantity: 0.5, unit: "bolsa" } y da 12,5 kg porque la
 * bolsa es de 25 kg.
 */
export function toBaseUnit(quantity: number, unitInput: string, info: IngredientUnitInfo): Conversion {
  const unit = normalize(unitInput);
  if (!Number.isFinite(quantity) || quantity < 0)
    return { ok: false, reason: "la cantidad tiene que ser un número positivo" };

  if (PACKS.includes(unit)) {
    if (!info.packSize)
      return {
        ok: false,
        reason: "ese insumo no se compra por bolsa, barra ni lata; decime la cantidad en kg o unidades",
      };
    return { ok: true, quantity: round3(quantity * info.packSize) };
  }
  if (info.unit === "kg" && unit in WEIGHT) return { ok: true, quantity: round3(quantity * WEIGHT[unit]) };
  if (info.unit === "l" && unit in VOLUME) return { ok: true, quantity: round3(quantity * VOLUME[unit]) };
  if (info.unit === "unidad" && (UNITS.includes(unit) || unit === "")) return { ok: true, quantity: round3(quantity) };
  return { ok: false, reason: `no sé pasar "${unitInput}" a ${info.unit}` };
}
