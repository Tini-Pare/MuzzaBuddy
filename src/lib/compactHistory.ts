import type { ModelMessage, ToolResultPart } from "ai";
import type { ForecastOutcome, DayForecastOutcome } from "@/lib/forecast";
import type { ShoppingListResult } from "@/lib/shoppingList";

// Cada pregunta vuelve a mandar toda la charla al modelo, y lo que más pesa son los
// resultados de las tools. De las respuestas anteriores alcanza con lo que se puede
// volver a nombrar (fechas, cantidades, condiciones y avisos): el detalle del cálculo
// ya lo vio la persona en la tarjeta. En la base se guarda todo.

type Ok<T> = Extract<T, { ok: true }>;

function shiftForecast(f: Ok<ForecastOutcome>) {
  const { weather, holiday, matches } = f.signals;
  return {
    date: f.date,
    dayName: f.dayName,
    shift: f.shift,
    totalPizzas: f.totalPizzas,
    normalPizzas: Math.round(f.products.reduce((a, p) => a + p.base, 0)),
    pizzasByFlavor: Object.fromEntries(f.products.map((p) => [p.product, p.predicted])),
    conditions: Object.entries(f.conditions).flatMap(([name, on]) => (on ? [name] : [])),
    scenario: f.scenario,
    ...(f.specialDay && { specialDay: f.specialDay }),
    ...(weather.ok && { weather: `${weather.temperatureC} °C, ${weather.precipitationMm} mm` }),
    ...(holiday.ok && holiday.isHoliday && { holiday: holiday.name }),
    ...(matches.ok && matches.matches.length > 0 && { matches: matches.matches.map((m) => `${m.home} vs ${m.away}`) }),
  };
}

function prediction(output: Ok<ForecastOutcome> | Ok<DayForecastOutcome>) {
  if (!("shifts" in output)) return { ok: true, ...shiftForecast(output), warnings: output.warnings };
  return {
    ok: true,
    totalPizzas: output.totalPizzas,
    pizzasByFlavor: Object.fromEntries(output.products.map((p) => [p.product, p.predicted])),
    shifts: output.shifts.map(shiftForecast),
    warnings: output.warnings,
  };
}

function shopping(output: Ok<ShoppingListResult>) {
  const { stockAnswer, days, pizzasByFlavor, totalPizzas, buy, covered, prep, margin, warnings } = output;
  return {
    ok: true,
    ...(stockAnswer && { stockAnswer }),
    totalPizzas,
    pizzasByFlavor,
    // Las listas viejas eran de un solo día y no lo traen.
    ...(days && { days: days.map((d) => ({ ...d, prep: undefined })) }),
    toBuy: Object.fromEntries(buy.map((i) => [i.ingredient, `${i.toBuy} ${i.unit}`])),
    enoughStock: covered.map((i) => i.ingredient),
    prep,
    margin,
    warnings,
  };
}

const COMPACT: Record<string, (output: never) => object> = { predictDemand: prediction, buildShoppingList: shopping };

function compactResult(part: ToolResultPart): ToolResultPart {
  const compact = COMPACT[part.toolName];
  if (!compact || part.output.type !== "json") return part;
  const output = part.output.value as { ok?: boolean } | null;
  if (!output?.ok) return part;
  try {
    // Por JSON se van los undefined, que el modelo no acepta.
    return { ...part, output: { type: "json", value: JSON.parse(JSON.stringify(compact(output as never))) } };
  } catch {
    // Una conversación vieja puede tener otra forma: va entera.
    return part;
  }
}

/**
 * Resume los resultados de las tools de las preguntas anteriores. Los de updateStock y
 * saveShiftSales van enteros: con ellos se comprueba qué vio la persona antes de confirmar.
 */
export function compactHistory(messages: ModelMessage[]): ModelMessage[] {
  const lastUser = messages.findLastIndex((m) => m.role === "user");
  return messages.map((m, i) =>
    m.role === "tool" && i < lastUser
      ? { ...m, content: m.content.map((p) => (p.type === "tool-result" ? compactResult(p) : p)) }
      : m,
  );
}
