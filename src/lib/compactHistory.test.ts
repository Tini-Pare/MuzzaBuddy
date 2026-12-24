import type { ModelMessage } from "ai";
import { describe, expect, it } from "vitest";
import { compactHistory, modelOutput } from "./compactHistory";

const user = (content: string): ModelMessage => ({ role: "user", content });
const result = (toolName: string, value: object): ModelMessage => ({
  role: "tool",
  content: [{ type: "tool-result", toolCallId: "c", toolName, output: { type: "json", value: value as never } }],
});
const valueOf = (m: ModelMessage) => {
  const part = m.role === "tool" ? m.content[0] : null;
  return part?.type === "tool-result" && part.output.type === "json" ? part.output.value : null;
};

const forecast = {
  ok: true,
  date: "2026-12-25",
  dayName: "viernes",
  shift: "noche",
  specialDay: "Navidad",
  totalPizzas: 24,
  products: [{ product: "Muzzarella", base: 20, factors: { rain: 1.2 }, predicted: 24 }],
  conditions: { rain: true, cold: false, holiday: false, bigMatch: false },
  scenario: { rain: true },
  signals: {
    weather: { ok: true, temperatureC: 22, precipitationMm: 0, source: "https://api.open-meteo.com" },
    holiday: { ok: true, isHoliday: true, name: "Navidad", source: "x" },
    matches: { ok: true, matches: [] },
  },
  sources: ["https://api.open-meteo.com"],
  warnings: ["Es Navidad"],
};

const list = {
  ok: true,
  days: [{ date: "2026-12-25", shifts: ["mediodia"], label: "viernes 25/12", totalPizzas: 24, reasons: ["lluvia"] }],
  pizzasByFlavor: { Muzzarella: 24 },
  totalPizzas: 24,
  margin: 0.1,
  buy: [{ ingredient: "Harina", unit: "kg", required: 90, withMargin: 99, stock: 0, toBuy: 100, packs: 4 }],
  covered: [{ ingredient: "Orégano" }],
  prep: { doughBalls: 27, sauceKg: 3 },
  listId: "l1",
  sources: ["x"],
  warnings: ["viernes 25/12, noche: cerrado, no lo incluí."],
};

describe("compactHistory", () => {
  it("de lo anterior deja los números, las condiciones y los avisos, sin el detalle del cálculo", () => {
    const [, day, , bought] = compactHistory([
      user("¿el viernes?"),
      result("predictDemand", forecast),
      user("¿qué compro?"),
      result("buildShoppingList", list),
      user("¿y si cerramos?"),
    ]);
    expect(valueOf(day)).toEqual({
      ok: true,
      date: "2026-12-25",
      dayName: "viernes",
      shift: "noche",
      totalPizzas: 24,
      normalPizzas: 20,
      pizzasByFlavor: { Muzzarella: 24 },
      conditions: ["rain"],
      scenario: { rain: true },
      specialDay: "Navidad",
      weather: "22 °C, 0 mm",
      holiday: "Navidad",
      warnings: ["Es Navidad"],
    });
    expect(valueOf(bought)).toMatchObject({
      days: list.days,
      toBuy: { Harina: "100 kg" },
      enoughStock: ["Orégano"],
      warnings: list.warnings,
    });
    expect(valueOf(bought)).not.toHaveProperty("listId");
  });

  it("en la pregunta actual suma cuánto movió cada condición, las fuentes y la pregunta final", () => {
    const output = { ...forecast, notes: ["Solo hay 1 turno con frío"], finalQuestion: "¿Abren en Navidad?" };
    const { value } = modelOutput("predictDemand")({ output });
    expect(value).toMatchObject({
      totalPizzas: 24,
      effects: { noche: { rain: "+20 %" } },
      notes: output.notes,
      sources: forecast.sources,
      finalQuestion: output.finalQuestion,
    });
    expect(value).not.toHaveProperty("signals");

    const far = { ...forecast, notes: [], farAverage: { low: 18, high: 31 } };
    expect(JSON.stringify(modelOutput("predictDemand")({ output: far }).value)).toContain("de 18 a 31 pizzas");
    const failed = { ok: false, reason: "sin base" };
    expect(modelOutput("predictDemand")({ output: failed }).value).toEqual(failed);
  });

  it("con la compra actual recuerda que la lista ya está en la tarjeta; en las anteriores no hace falta", () => {
    expect(modelOutput("buildShoppingList")({ output: list }).value).toMatchObject({
      toBuy: { Harina: "100 kg" },
      cardNote: expect.stringContaining("tarjeta"),
    });
    const [past] = compactHistory([result("buildShoppingList", list), user("¿y mañana?")]);
    expect(valueOf(past)).not.toHaveProperty("cardNote");
  });

  it("en una fiesta aclara que el número no cambia por ella y qué lo mueve de verdad", () => {
    const noteOf = (reasons: string[]) => {
      const days = [{ ...list.days[0], specialDay: "Navidad", reasons }];
      const { value } = modelOutput("buildShoppingList")({ output: { ...list, days } });
      return (value as { days: { specialDayNote?: string }[] }).days[0].specialDayNote;
    };
    expect(noteOf(["lluvia (mediodía)"])).toMatch(/Navidad no lo sube ni lo baja.*lluvia \(mediodía\)/);
    expect(noteOf([])).toContain("día de la semana");
    expect(JSON.stringify(modelOutput("buildShoppingList")({ output: list }).value)).not.toContain("specialDayNote");
  });

  it("no toca lo de la pregunta actual ni lo que hace falta para confirmar un guardado", () => {
    const stock = { ok: true, saved: false, understood: [{ ingredient: "Harina", quantity: 10 }] };
    const messages = [result("updateStock", stock), user("sí"), result("predictDemand", forecast)];
    expect(compactHistory(messages)).toEqual(messages);
  });

  it("si un resultado falló o tiene otra forma, va entero", () => {
    const messages = [
      result("predictDemand", { ok: false, reason: "sin base" }),
      result("predictDemand", { ok: true, total: 3 }),
      user("¿y mañana?"),
    ];
    expect(compactHistory(messages)).toEqual(messages);
  });
});
