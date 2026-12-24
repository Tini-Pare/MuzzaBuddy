import type { JSONValue, ModelMessage, ToolResultPart } from "ai";
import { CONDITIONS } from "@/lib/domain/demand";
import { farAverageNote } from "@/lib/domain/farAverage";
import type { DayForecastOutcome, ForecastOutcome } from "@/lib/forecast";
import type { ShoppingListResult } from "@/lib/shoppingList";

// Qué ve el modelo de la predicción y de la compra, los resultados que más pesan. La
// tarjeta y la base tienen todo; para redactar alcanza con lo que se puede nombrar
// (fechas, cantidades, condiciones y avisos). En la pregunta actual se suma lo que hace
// falta para explicarlo y citarlo (`current`); en las siguientes ya no viaja.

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

/** Cuánto movió cada condición, en promedio entre los sabores: { rain: "+12 %" }. */
function effects(f: Ok<ForecastOutcome>) {
  return Object.fromEntries(
    CONDITIONS.flatMap((c) => {
      const factors = f.products.flatMap((p) => p.factors[c] ?? []);
      if (factors.length === 0) return [];
      const pct = Math.round((factors.reduce((a, b) => a + b, 0) / factors.length - 1) * 100);
      return [[c, `${pct > 0 ? "+" : ""}${pct} %`]];
    }),
  );
}

function prediction(output: Ok<ForecastOutcome> | Ok<DayForecastOutcome>) {
  const { dayName, farAverage } = output;
  const warnings = [...(farAverage ? [farAverageNote(dayName, farAverage)] : []), ...output.warnings];
  if (!("shifts" in output)) return { ok: true, ...shiftForecast(output), warnings };
  return {
    ok: true,
    totalPizzas: output.totalPizzas,
    pizzasByFlavor: Object.fromEntries(output.products.map((p) => [p.product, p.predicted])),
    shifts: output.shifts.map(shiftForecast),
    warnings,
  };
}

/**
 * En una fiesta el número es el de un día común. Va dicho en cada día, con lo que sí lo mueve:
 * con el nombre de la fiesta solo, el modelo explicaba con ella cualquier suba.
 */
function shoppingDay(all: Ok<ShoppingListResult>["days"][number]) {
  const day = { ...all, prep: undefined };
  if (!day.specialDay) return day;
  const cause = day.reasons.length
    ? `Lo que lo aleja de normalPizzas es: ${day.reasons.join(" y ")}.`
    : "Si es más alto que otros días, es por el día de la semana.";
  return {
    ...day,
    specialDayNote: `totalPizzas es el de un día común: ${day.specialDay} no lo sube ni lo baja, no hay datos de cuánto cambia. ${cause}`,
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
    ...(days && { days: days.map(shoppingDay) }),
    toBuy: Object.fromEntries(buy.map((i) => [i.ingredient, `${i.toBuy} ${i.unit}`])),
    enoughStock: covered.map((i) => i.ingredient),
    prep,
    margin,
    warnings,
  };
}

type Asked = { finalQuestion?: string };

function currentPrediction(output: (Ok<ForecastOutcome> | Ok<DayForecastOutcome>) & Asked) {
  const shifts = "shifts" in output ? output.shifts : [output];
  return {
    ...prediction(output),
    effects: Object.fromEntries(shifts.map((s) => [s.shift, effects(s)])),
    notes: [...new Set(shifts.flatMap((s) => s.notes))],
    sources: output.sources,
    finalQuestion: output.finalQuestion,
  };
}

/** Va junto al resultado porque, solo en las instrucciones, el modelo a veces igual copiaba la lista entera. */
const CARD_NOTE =
  "La tarjeta ya muestra toBuy completo: no lo copies ni lo enumeres. Nombrá como mucho tres insumos, dentro de una frase.";

function currentShopping(output: Ok<ShoppingListResult> & Asked) {
  const { stockCountedAt, sources, finalQuestion } = output;
  return { ...shopping(output), cardNote: CARD_NOTE, stockCountedAt, sources, finalQuestion };
}

const COMPACT: Record<string, { past: (output: never) => object; current: (output: never) => object }> = {
  predictDemand: { past: prediction, current: currentPrediction },
  buildShoppingList: { past: shopping, current: currentShopping },
};

/** Si falló o tiene otra forma (una conversación vieja), va entero. */
function compact(toolName: string, when: "past" | "current", output: unknown): JSONValue {
  const summarize = COMPACT[toolName]?.[when];
  if (!summarize || !(output as { ok?: boolean } | null)?.ok) return output as JSONValue;
  try {
    // Por JSON se van los undefined, que el modelo no acepta.
    return JSON.parse(JSON.stringify(summarize(output as never)));
  } catch {
    return output as JSONValue;
  }
}

/** Para `toModelOutput` de una tool: lo que recibe el modelo en la pregunta actual. */
export const modelOutput =
  (toolName: "predictDemand" | "buildShoppingList") =>
  ({ output }: { output: unknown }) => ({ type: "json" as const, value: compact(toolName, "current", output) });

function compactResult(part: ToolResultPart): ToolResultPart {
  if (part.output.type !== "json") return part;
  return { ...part, output: { type: "json", value: compact(part.toolName, "past", part.output.value) } };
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
