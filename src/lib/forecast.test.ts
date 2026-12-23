import { describe, expect, it, vi } from "vitest";
import { NO_CONDITIONS } from "@/lib/domain/demand";
import { forecastDay, forecastShift } from "./forecast";

const friday = (w: number) => new Date(Date.UTC(2026, 0, 2 + 7 * w)).toISOString().slice(0, 10);
const RAIN = { ...NO_CONDITIONS, rain: true };
const history = [0, 1, 2]
  .map((w) => ({ date: friday(w), shift: "noche", conditions: NO_CONDITIONS, sales: { Muzzarella: 20 } }))
  .concat([3, 4, 5].map((w) => ({ date: friday(w), shift: "noche", conditions: RAIN, sales: { Muzzarella: 30 } })));

const loadHistory = vi.fn();
vi.mock("@/lib/data/history", () => ({ loadHistory: () => loadHistory() }));
vi.mock("@/lib/data/sales", () => ({ loadProducts: async () => [{ id: "p1", name: "Muzzarella" }] }));
vi.mock("@/lib/signals/gather", () => ({
  gatherSignals: async () => ({
    conditions: { ...NO_CONDITIONS, rain: true },
    weather: { ok: true, source: "https://api.open-meteo.com/v1/forecast" },
    holiday: { ok: true },
    matches: { ok: true },
    sources: ["https://api.open-meteo.com/v1/forecast"],
    warnings: [],
  }),
}));

describe("forecastShift", () => {
  it("usa las condiciones detectadas y cita las fuentes", async () => {
    loadHistory.mockResolvedValue(history);
    const result = await forecastShift(friday(6), "noche");
    expect(result).toMatchObject({ ok: true, totalPizzas: 30, dayName: "viernes", conditions: { rain: true } });
    if (result.ok) expect(result.sources).toContain("historial de ventas del local");
  });

  it("un escenario pisa lo detectado", async () => {
    loadHistory.mockResolvedValue(history);
    expect(await forecastShift(friday(6), "noche", { rain: false })).toMatchObject({ ok: true, totalPizzas: 20 });
  });

  it("desde hoy no predice lo que salió de la carta, pero un turno pasado lo sigue comparando", async () => {
    loadHistory.mockResolvedValue(history.map((r) => ({ ...r, sales: { ...r.sales, Fugazzeta: 10 } })));
    const names = (r: Awaited<ReturnType<typeof forecastShift>>) => r.ok && r.products.map((p) => p.product);
    vi.useFakeTimers({ now: new Date(`${friday(6)}T12:00:00-03:00`) });
    expect(names(await forecastShift(friday(6), "noche"))).toEqual(["Muzzarella"]);
    vi.setSystemTime(new Date(`${friday(7)}T12:00:00-03:00`));
    expect(names(await forecastShift(friday(6), "noche"))).toEqual(expect.arrayContaining(["Muzzarella", "Fugazzeta"]));
    vi.useRealTimers();
  });

  it("para una fecha lejana aclara que es un promedio y da el rango", async () => {
    vi.useFakeTimers({ now: new Date(`${friday(6)}T12:00:00-03:00`) });
    const uneven = [10, 20, 30].map((units, w) => ({ ...history[w], sales: { Muzzarella: units } }));
    loadHistory.mockResolvedValue(uneven);
    const far = await forecastShift(friday(30), "noche", { rain: false });
    expect(far).toMatchObject({ ok: true, totalPizzas: 20, farAverage: { low: 10, high: 30 } });
    expect(far.ok && far.warnings[0]).toContain("promedio de los últimos viernes");
    expect(await forecastDay(friday(30), { rain: false })).toMatchObject({ farAverage: { low: 10, high: 30 } });

    const near = await forecastShift(friday(7), "noche", { rain: false });
    expect(near.ok && near.farAverage).toBeUndefined();
    vi.useRealTimers();
  });

  it("en una fiesta da el número de un día común, lo dice y pide confirmar si abren", async () => {
    const HOLIDAY = { ...NO_CONDITIONS, holiday: true };
    const shift = (date: string, units: number, conditions = NO_CONDITIONS) => ({
      date,
      shift: "noche",
      conditions,
      sales: { Muzzarella: units },
    });
    const december = [
      ...["2026-11-27", "2026-12-04", "2026-12-11"].map((d) => shift(d, 20)),
      ...["2026-10-30", "2026-11-06", "2026-11-13"].map((d) => shift(d, 60, HOLIDAY)),
    ].sort((a, b) => a.date.localeCompare(b.date));
    loadHistory.mockResolvedValue(december);
    const result = await forecastShift("2026-12-25", "noche", { rain: false });
    expect(result).toMatchObject({ specialDay: "Navidad", totalPizzas: 20, conditions: { holiday: false } });
    if (!result.ok) throw new Error(result.reason);
    expect(result.warnings[0]).toContain("no tiene ventas de esa fiesta");

    loadHistory.mockResolvedValue([shift("2025-12-25", 7, HOLIDAY), ...december]);
    const withPast = await forecastShift("2026-12-25", "noche", { rain: false });
    expect(withPast.ok && withPast.warnings[0]).toContain("En 2025, en el turno noche, vendieron 7 pizzas");
  });

  it("si la base falla devuelve ok: false", async () => {
    loadHistory.mockRejectedValue(new Error("sin base"));
    expect(await forecastShift(friday(6), "noche")).toEqual({
      ok: false,
      reason: "no pude leer el historial de ventas de la base",
    });
  });
});

describe("forecastDay", () => {
  const midday = history.map((r) => ({ ...r, shift: "mediodia", sales: { Muzzarella: r.sales.Muzzarella / 10 } }));

  it("devuelve los dos turnos y suma el total, sin promediar", async () => {
    loadHistory.mockResolvedValue([...history, ...midday]);
    const r = await forecastDay(friday(6));
    expect(r).toMatchObject({
      ok: true,
      dayName: "viernes",
      totalPizzas: 33,
      products: [{ product: "Muzzarella", predicted: 33 }],
      warnings: [],
    });
    if (r.ok) {
      expect(r.shifts.map((s) => [s.shift, s.totalPizzas])).toEqual([
        ["mediodia", 3],
        ["noche", 30],
      ]);
      expect(r.sources).toHaveLength(2);
    }
  });

  it("aplica el escenario a los dos turnos", async () => {
    loadHistory.mockResolvedValue([...history, ...midday]);
    expect(await forecastDay(friday(6), { rain: false })).toMatchObject({ ok: true, totalPizzas: 22 });
  });

  it("si un turno no tiene historial avisa que el total no lo incluye", async () => {
    loadHistory.mockResolvedValue(history);
    const r = await forecastDay(friday(6));
    expect(r).toMatchObject({ ok: true, totalPizzas: 30 });
    if (r.ok) expect(r.warnings[0]).toContain("no incluye el turno mediodía");
  });

  it("si fallan los dos turnos devuelve un solo motivo", async () => {
    loadHistory.mockRejectedValue(new Error("sin base"));
    expect(await forecastDay(friday(6))).toEqual({
      ok: false,
      reason: "no pude leer el historial de ventas de la base",
    });
  });
});
