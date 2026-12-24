import { describe, expect, it } from "vitest";
import { buildDailySummary, buildDaySummary, flavorHighlights } from "./summary";

const base = {
  date: "2026-12-18",
  shift: "noche" as const,
  predictedFrom: "lista guardada" as const,
  recipes: {
    Muzzarella: { Muzzarella: 0.35, Harina: 0.25 },
    Napolitana: { Muzzarella: 0.3, Tomate: 0.15, Harina: 0.25 },
  },
  units: { Muzzarella: "kg" as const, Harina: "kg" as const, Tomate: "kg" as const },
};

describe("buildDailySummary", () => {
  const result = buildDailySummary({
    ...base,
    predicted: { Muzzarella: 40, Napolitana: 20 },
    sold: { Muzzarella: 40, Napolitana: 30 },
  });

  it("compara vendido contra previsto por sabor y en total", () => {
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.products[0]).toEqual({ product: "Muzzarella", predicted: 40, sold: 40, diff: 0, diffPct: 0 });
    expect(result.data.products[1]).toEqual({ product: "Napolitana", predicted: 20, sold: 30, diff: 10, diffPct: 50 });
    expect(result.data.totals).toEqual({ predicted: 60, sold: 70, diffPct: 16.7 });
  });

  it("marca qué insumos faltaron", () => {
    if (!result.success) return;
    const tomate = result.data.ingredients.find((i) => i.ingredient === "Tomate");
    expect(tomate).toMatchObject({ planned: 3, used: 4.5, diff: -1.5, status: "faltante estimado" });
  });

  it("un sabor no previsto aparece con diferencia sin porcentaje", () => {
    const r = buildDailySummary({ ...base, predicted: {}, sold: { Muzzarella: 5 } });
    expect(r.success && r.data.products[0]).toMatchObject({ predicted: 0, sold: 5, diffPct: null });
  });

  it("si algo no cumple el schema no devuelve datos", () => {
    const r = buildDailySummary({ ...base, predicted: { Muzzarella: -3 }, sold: {} });
    expect(r.success).toBe(false);
  });
});

describe("buildDaySummary", () => {
  it("suma sabores e insumos de los turnos", () => {
    const noon = buildDailySummary({
      ...base,
      shift: "mediodia",
      predicted: { Napolitana: 10 },
      sold: { Napolitana: 5 },
    });
    const night = buildDailySummary({
      ...base,
      predicted: { Muzzarella: 40, Napolitana: 20 },
      sold: { Muzzarella: 40, Napolitana: 30 },
    });
    if (!noon.success || !night.success) throw new Error("los turnos no validaron");
    const day = buildDaySummary(base.date, [noon.data, night.data]);
    expect(day.success).toBe(true);
    if (!day.success) return;
    expect(day.data.totals).toEqual({ predicted: 70, sold: 75, diffPct: 7.1 });
    expect(day.data.products[1]).toEqual({ product: "Napolitana", predicted: 30, sold: 35, diff: 5, diffPct: 16.7 });
    expect(day.data.ingredients.find((i) => i.ingredient === "Tomate")).toMatchObject({
      planned: 4.5,
      used: 5.25,
      status: "faltante estimado",
    });
  });
});

describe("flavorHighlights", () => {
  const products = (predicted: Record<string, number>, sold: Record<string, number>) => {
    const r = buildDailySummary({ ...base, predicted, sold });
    if (!r.success) throw new Error("no validó");
    return r.data.products;
  };

  it("elige por porcentaje, no por cantidad de pizzas", () => {
    const { closest, farthest } = flavorHighlights(
      products(
        { Muzzarella: 37, Calabresa: 12, "Cuatro quesos": 16 },
        { Muzzarella: 31, Calabresa: 11, "Cuatro quesos": 12 },
      ),
    );
    expect(closest).toEqual([{ product: "Calabresa", sold: 11, predicted: 12, diffPct: -8.3 }]);
    expect(farthest?.map((p) => p.product)).toEqual(["Cuatro quesos"]);
  });

  it("si empatan van todos, y sin diferencias entre sabores no destaca ninguno", () => {
    const tied = flavorHighlights(products({ A: 10, B: 10, C: 10 }, { A: 10, B: 12, C: 8 }));
    expect(tied.farthest?.map((p) => p.product)).toEqual(["B", "C"]);
    expect(flavorHighlights(products({ A: 10, B: 10 }, { A: 10, B: 10 }))).toEqual({});
    // Sin previsión no hay porcentaje con qué comparar.
    expect(flavorHighlights(products({ A: 10 }, { A: 9, Nueva: 5 }))).toEqual({});
  });
});
