import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Shift } from "./domain/dates";
import { shoppingList } from "./shoppingList";

// El 25/12 es feriado y se vende el triple; el 24 llueve solo a la noche.
const forecast = (date: string, shift: string) => {
  const normal = shift === "noche" ? 40 : 20;
  const holiday = date === "2026-12-25";
  const muzza = holiday ? normal * 3 : normal;
  return {
    ok: true,
    date,
    shift,
    totalPizzas: muzza,
    products: [{ product: "Muzzarella", base: normal, predicted: muzza }],
    conditions: { rain: date === "2026-12-24" && shift === "noche", cold: false, holiday, bigMatch: false },
    signals: { holiday: { ok: true, isHoliday: holiday, name: holiday ? "Navidad" : null } },
    warnings: ["Sin clima: x."],
    notes: [],
    sources: ["https://api.open-meteo.com/v1/forecast"],
  };
};
const forecastShift = vi.fn(async (date: string, shift: string, scenario: object) => ({
  ...forecast(date, shift),
  scenario,
}));
vi.mock("@/lib/forecast", () => ({
  forecastShift: (date: string, shift: string, scenario = {}) => forecastShift(date, shift, scenario),
}));
vi.mock("@/lib/data/inventory", () => ({
  loadIngredients: async () => [
    { id: "h", name: "Harina", unit: "kg", packSize: 25, packLabel: "bolsa de 25 kg", stock: 10, stockCountedAt: null },
  ],
  loadRecipes: async () => ({ Muzzarella: { Harina: 0.25 } }),
}));
vi.mock("@/lib/data/restaurant", () => ({
  loadRestaurant: async () => ({ hours: { mediodia: [11, 16], noche: [19, 24] } }),
}));
const save = vi.fn();
vi.mock("@/lib/data/shoppingStore", () => ({ saveShoppingList: (...a: unknown[]) => save(...a) }));

const threeDays = (shifts: Shift[]) => ["2026-12-23", "2026-12-24", "2026-12-25"].map((date) => ({ date, shifts }));

describe("shoppingList", () => {
  // Son las 9 de la mañana del 23/12: no terminó ningún turno.
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-23T12:00:00Z") }));
  afterEach(() => vi.useRealTimers());

  it("deja afuera los turnos de hoy que ya terminaron y lo avisa", async () => {
    save.mockResolvedValue("lista-1");
    vi.setSystemTime(new Date("2026-12-23T19:50:00Z")); // 16:50
    const result = await shoppingList(threeDays(["mediodia", "noche"]));
    if (!result.ok) throw new Error(result.reason);
    expect(result.days[0]).toMatchObject({ date: "2026-12-23", shifts: ["noche"], totalPizzas: 40 });
    expect(result.warnings[0]).toBe("El turno mediodía de hoy ya terminó: no lo incluí.");
    expect(await shoppingList([{ date: "2026-12-23", shifts: ["mediodia"] }])).toEqual({
      ok: false,
      reason: "los turnos pedidos ya terminaron",
    });
  });

  it("suma los dos turnos, arma la lista y la guarda", async () => {
    save.mockResolvedValue("lista-1");
    const result = await shoppingList([{ date: "2026-12-25", shifts: ["mediodia", "noche"] }], 0.1, "conv");
    expect(result).toMatchObject({
      ok: true,
      listId: "lista-1",
      totalPizzas: 180,
      pizzasByFlavor: { Muzzarella: 180 },
      buy: [{ ingredient: "Harina", withMargin: 49.5, packs: 2 }],
    });
    if (!result.ok) return;
    expect(result.warnings).toContain("Sin clima: x.");
    expect(result.warnings.at(-1)).toContain("Nadie cargó el stock");
    expect(save.mock.calls[0][0]).toMatchObject({
      conversationId: "conv",
      days: [{ date: "2026-12-25", shifts: ["mediodia", "noche"] }],
      ingredientIds: { Harina: "h" },
    });
  });

  it("para varios días arma una sola lista: descuenta el stock una vez y redondea sobre el total", async () => {
    save.mockResolvedValue("lista-1");
    const result = await shoppingList(threeDays(["mediodia", "noche"]));
    if (!result.ok) throw new Error(result.reason);
    // 60 + 60 + 180 = 300 pizzas × 0,25 × 1,1 = 82,5 kg − 10 = 72,5 → 3 bolsas.
    // Día por día serían 1 + 1 + 2 = 4 bolsas, con el stock restado tres veces.
    expect(result.totalPizzas).toBe(300);
    expect(result.buy).toEqual([
      expect.objectContaining({ ingredient: "Harina", withMargin: 82.5, stock: 10, packs: 3, toBuy: 75 }),
    ]);
  });

  it("predice cada día con sus condiciones y dice cuáles son", async () => {
    save.mockResolvedValue("lista-1");
    const result = await shoppingList(threeDays(["mediodia", "noche"]));
    if (!result.ok) throw new Error(result.reason);
    expect(result.days).toMatchObject([
      { label: "miércoles 23/12", totalPizzas: 60, normalPizzas: 60, reasons: [], prep: { doughBalls: 66 } },
      { label: "jueves 24/12", pizzasByFlavor: { Muzzarella: 60 }, totalPizzas: 60, reasons: ["lluvia (noche)"] },
      {
        label: "viernes 25/12",
        totalPizzas: 180,
        normalPizzas: 60,
        reasons: ["feriado (Navidad)"],
        prep: { doughBalls: 198 },
      },
    ]);
    expect(result.warnings).toContain("viernes 25/12: Sin clima: x.");
  });

  it("guarda la predicción de cada fecha, para poder cerrar cualquiera de esos turnos", async () => {
    save.mockClear().mockResolvedValue("lista-1");
    await shoppingList(threeDays(["noche"]));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].days).toMatchObject([
      { date: "2026-12-23", forecast: { noche: { totalPizzas: 40 } } },
      { date: "2026-12-24", forecast: { noche: { totalPizzas: 40 } } },
      { date: "2026-12-25", forecast: { noche: { totalPizzas: 120 } } },
    ]);
  });

  it("si no puede guardar, igual devuelve la lista y avisa", async () => {
    save.mockRejectedValue(new Error("db"));
    const result = await shoppingList([{ date: "2026-12-25", shifts: ["noche"] }]);
    expect(result).toMatchObject({ ok: true, listId: null });
    if (result.ok) expect(result.warnings.join(" ")).toContain("No pude guardar la lista");
  });

  it("saca los turnos en que cierran y lo dice", async () => {
    save.mockClear().mockResolvedValue("lista-1");
    const result = await shoppingList(threeDays(["mediodia", "noche"]), 0.1, null, undefined, [
      { date: "2026-12-25", shift: "noche", closed: true },
    ]);
    if (!result.ok) throw new Error(result.reason);
    // 300 pizzas menos las 120 de la noche del 25.
    expect(result.totalPizzas).toBe(180);
    expect(result.days[2]).toMatchObject({ date: "2026-12-25", shifts: ["mediodia"], totalPizzas: 60 });
    expect(result.warnings).toContain("viernes 25/12, noche: cerrado, no lo incluí.");
    expect(save.mock.calls[0][0].days[2].shifts).toEqual(["mediodia"]);
  });

  it("con condiciones supuestas predice con ellas y no guarda la lista", async () => {
    save.mockClear();
    forecastShift.mockClear();
    const result = await shoppingList(threeDays(["noche"]), 0.1, null, undefined, [
      { date: "2026-12-24", rain: false },
    ]);
    expect(forecastShift.mock.calls.map((c) => c[2])).toEqual([{}, { rain: false }, {}]);
    expect(result).toMatchObject({ ok: true, listId: null });
    if (result.ok) expect(result.warnings).toContain("jueves 24/12: supuse sin lluvia.");
    expect(save).not.toHaveBeenCalled();
  });

  it("avisa si un cambio no toca la lista o si no queda ningún turno abierto", async () => {
    save.mockResolvedValue("lista-1");
    const day = [{ date: "2026-12-24", shifts: ["noche" as const] }];
    const other = await shoppingList(day, 0.1, null, undefined, [{ date: "2026-12-25", closed: true }]);
    if (!other.ok) throw new Error(other.reason);
    expect(other.warnings).toContain("El cambio para el viernes 25/12 no afecta a los turnos de esta lista.");
    expect(await shoppingList(day, 0.1, null, undefined, [{ date: "2026-12-24", closed: true }])).toMatchObject({
      ok: false,
      reason: expect.stringContaining("cerrado"),
    });
  });

  it("acepta días salteados con turnos distintos y no cuenta dos veces una fecha repetida", async () => {
    save.mockResolvedValue("lista-1");
    const result = await shoppingList([
      { date: "2026-12-26", shifts: ["mediodia"] },
      { date: "2026-12-23", shifts: ["noche"] },
      { date: "2026-12-23", shifts: ["noche"] },
    ]);
    if (!result.ok) throw new Error(result.reason);
    expect(result.days).toMatchObject([
      { date: "2026-12-23", shifts: ["noche"], totalPizzas: 40 },
      { date: "2026-12-26", shifts: ["mediodia"], totalPizzas: 20 },
    ]);
    expect(result.totalPizzas).toBe(60);
  });
});
