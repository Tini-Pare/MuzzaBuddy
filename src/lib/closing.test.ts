import { beforeEach, describe, expect, it, vi } from "vitest";
import { NO_CONDITIONS } from "@/lib/domain/demand";
import { dailySummary, daySummary, resolveSales, saveShiftSales } from "./closing";

const products = [
  { id: "p1", name: "Muzzarella" },
  { id: "p2", name: "Napolitana" },
];
const saveShift = vi.fn();
const loadShiftSales = vi.fn();
const loadLatestShoppingList = vi.fn();
vi.mock("@/lib/data/sales", () => ({
  loadAllProducts: async () => products,
  saveShift: (...a: unknown[]) => saveShift(...a),
  loadShiftSales: (...a: unknown[]) => loadShiftSales(...a),
}));
vi.mock("@/lib/data/restaurant", () => ({
  loadRestaurant: async () => ({ hours: { mediodia: [11, 16], noche: [19, 24] } }),
}));
vi.mock("@/lib/data/shoppingStore", () => ({
  loadLatestShoppingList: (...a: unknown[]) => loadLatestShoppingList(...a),
}));
vi.mock("@/lib/data/inventory", () => ({
  loadRecipes: async () => ({ Muzzarella: { Harina: 0.25 }, Napolitana: { Harina: 0.25 } }),
  loadIngredients: async () => [{ name: "Harina", unit: "kg" }],
}));
vi.mock("@/lib/data/history", () => ({ clearHistoryCache: vi.fn() }));
vi.mock("@/lib/forecast", () => ({ forecastShift: vi.fn() }));
vi.mock("@/lib/signals/gather", () => ({
  gatherSignals: async () => ({
    conditions: { ...NO_CONDITIONS, holiday: true },
    weather: { ok: false, reason: "timeout" },
    holiday: { ok: true, isHoliday: true, name: "Navidad" },
    matches: { ok: true },
    warnings: ["Sin clima: timeout."],
  }),
}));

beforeEach(() => {
  saveShift.mockReset();
  loadShiftSales.mockReset().mockResolvedValue(null);
});

describe("resolveSales", () => {
  it("suma el mismo sabor dicho dos veces y separa lo que no reconoce", () => {
    const { lines, notRecognized } = resolveSales(
      [
        { product: "muzzas", units: 20 },
        { product: "napo", units: 10 },
        { product: "muzza", units: 5 },
        { product: "empanadas", units: 3 },
      ],
      products,
    );
    expect(lines.map((l) => [l.product, l.units])).toEqual([
      ["Muzzarella", 25],
      ["Napolitana", 10],
    ]);
    expect(notRecognized).toHaveLength(1);
  });
});

describe("saveShiftSales", () => {
  it("sin confirmar no guarda y estima los pedidos", async () => {
    const r = await saveShiftSales(
      "2026-12-20",
      "noche",
      [{ product: "muzzas", units: 34 }],
      undefined,
      false,
      new Date("2026-12-21T15:00:00Z"),
    );
    expect(r).toMatchObject({ ok: true, saved: false, totalPizzas: 34, ordersCount: 20, ordersEstimated: true });
    expect(saveShift).not.toHaveBeenCalled();
  });

  it("no acepta turnos futuros", async () => {
    expect(
      await saveShiftSales(
        "2026-12-30",
        "noche",
        [{ product: "muzza", units: 1 }],
        1,
        true,
        new Date("2026-12-21T15:00:00Z"),
      ),
    ).toMatchObject({ ok: false });
  });

  it("no acepta la noche de hoy antes de que empiece, pero sí el mediodía", async () => {
    const now = new Date("2026-12-21T20:00:00Z"); // 17 h en Buenos Aires
    const sales = [{ product: "muzza", units: 1 }];
    expect(await saveShiftSales("2026-12-21", "noche", sales, 1, false, now)).toMatchObject({ ok: false });
    expect(await saveShiftSales("2026-12-21", "mediodia", sales, 1, false, now)).toMatchObject({ ok: true });
  });

  it("si el turno ya tenía ventas avisa, y al corregir deja en 0 los sabores que ya no están", async () => {
    loadShiftSales.mockResolvedValue({ Muzzarella: 40, Napolitana: 25 });
    const now = new Date("2026-12-21T15:00:00Z");
    const preview = await saveShiftSales("2026-12-20", "noche", [{ product: "muzza", units: 30 }], 20, false, now);
    expect(preview).toMatchObject({
      warnings: ["Ese turno ya tenía 65 pizzas cargadas: si se confirma, estas ventas las reemplazan."],
    });
    await saveShiftSales("2026-12-20", "noche", [{ product: "muzza", units: 30 }], 20, true, now);
    expect(saveShift.mock.calls[0][0].sales).toEqual([
      { productId: "p1", units: 30 },
      { productId: "p2", units: 0 },
    ]);
  });

  it("confirmado guarda con feriado y clima simulado si Open-Meteo falla", async () => {
    const r = await saveShiftSales(
      "2026-12-20",
      "noche",
      [{ product: "muzzas", units: 34 }],
      25,
      true,
      new Date("2026-12-21T15:00:00Z"),
    );
    expect(r).toMatchObject({ ok: true, saved: true });
    expect(saveShift.mock.calls[0][0]).toMatchObject({
      ordersCount: 25,
      isHoliday: true,
      holidayName: "Navidad",
      weatherSource: "simulated",
      temperatureC: 18,
      sales: [{ productId: "p1", units: 34 }],
    });
  });
});

describe("dailySummary", () => {
  it("compara con la lista guardada", async () => {
    loadShiftSales.mockResolvedValue({ Muzzarella: 30, Napolitana: 10 });
    loadLatestShoppingList.mockResolvedValue({
      id: "l1",
      forecast: {
        noche: {
          products: [
            { product: "Muzzarella", predicted: 30 },
            { product: "Napolitana", predicted: 20 },
          ],
        },
      },
    });
    const r = await dailySummary("2026-12-20", "noche");
    expect(r).toMatchObject({
      ok: true,
      predictedFrom: "lista guardada",
      listId: "l1",
      totals: { predicted: 50, sold: 40, diffPct: -20 },
    });
  });

  it("avisa si no se cargaron las ventas", async () => {
    loadShiftSales.mockResolvedValue(null);
    expect(await dailySummary("2026-12-20", "noche")).toEqual({
      ok: false,
      reason: "todavía no se cargaron las ventas de ese turno",
    });
  });
});

describe("daySummary", () => {
  const predicted = (n: number) => ({ products: [{ product: "Muzzarella", predicted: n }] });
  beforeEach(() =>
    loadLatestShoppingList.mockResolvedValue({ id: "l1", forecast: { mediodia: predicted(10), noche: predicted(30) } }),
  );

  it("suma los dos turnos y recalcula la diferencia sobre el total", async () => {
    loadShiftSales.mockImplementation(async (_date, shift) => ({ Muzzarella: shift === "noche" ? 30 : 20 }));
    const r = await daySummary("2026-12-20");
    expect(r).toMatchObject({ ok: true, totals: { predicted: 40, sold: 50, diffPct: 25 }, warnings: [] });
    if (r.ok)
      expect(r.shifts.map((s) => [s.shift, s.totals.sold])).toEqual([
        ["mediodia", 20],
        ["noche", 30],
      ]);
  });

  it("si falta cargar un turno muestra el otro y avisa", async () => {
    loadShiftSales.mockImplementation(async (_date, shift) => (shift === "noche" ? null : { Muzzarella: 20 }));
    const r = await daySummary("2026-12-20");
    expect(r).toMatchObject({ ok: true, totals: { sold: 20 } });
    if (r.ok)
      expect(r.warnings).toEqual([
        "El total no incluye el turno noche: todavía no se cargaron las ventas de ese turno.",
      ]);
  });

  it("sin ventas de ningún turno devuelve ok: false", async () => {
    loadShiftSales.mockResolvedValue(null);
    expect(await daySummary("2026-12-20")).toEqual({
      ok: false,
      reason: "todavía no se cargaron las ventas de ese turno",
    });
  });
});
