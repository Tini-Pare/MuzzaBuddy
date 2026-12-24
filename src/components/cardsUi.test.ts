import { describe, expect, it } from "vitest";
import {
  buyLabel,
  byShift,
  daysLabel,
  factorText,
  listText,
  packsLabel,
  periodLabel,
  reasonLines,
  shiftLabel,
  sourceLabel,
  sourceLinks,
  starProduct,
} from "./cardsUi";

describe("formato de tarjetas", () => {
  it("arma la etiqueta del turno", () => {
    expect(shiftLabel("2026-12-25", "noche")).toBe("Viernes 25/12, noche");
    expect(shiftLabel("2026-12-23", ["mediodia", "noche"])).toBe("Miércoles 23/12, mediodía y noche");
  });

  it("arma la etiqueta de varios días", () => {
    const day = (date: string, ...shifts: string[]) => ({ date: `2026-12-${date}`, shifts });
    expect(daysLabel([day("23", "noche"), day("24", "noche"), day("25", "noche")])).toBe(
      "Miércoles 23/12 al viernes 25/12, noche",
    );
    expect(daysLabel([day("23", "noche"), day("25", "noche"), day("27", "noche")])).toBe(
      "Miércoles 23/12, viernes 25/12 y domingo 27/12, noche",
    );
    expect(daysLabel([day("23", "noche"), day("24", "mediodia", "noche")])).toBe("Miércoles 23/12 y jueves 24/12");
    expect(daysLabel([day("25", "mediodia", "noche")])).toBe("Viernes 25/12, mediodía y noche");
  });

  it("muestra cada sitio consultado una sola vez", () => {
    const urls = ["23", "24", "25"].map((d) => `https://footballdata.io/api/v1/matches/date/2026-12-${d}`);
    expect(sourceLinks([...urls, "recetas y stock del local"]).map((s) => s.label)).toEqual([
      "footballdata.io",
      "recetas y stock del local",
    ]);
  });

  it("muestra un valor por turno", () => {
    expect(
      byShift(
        [
          { shift: "mediodia", n: 39 },
          { shift: "noche", n: 228 },
        ],
        (s) => s.n,
      ),
    ).toBe("mediodía 39 · noche 228");
  });

  it("pluraliza la unidad de compra", () => {
    expect(packsLabel(2, "bolsa de 25 kg")).toBe("2 bolsas de 25 kg");
    expect(packsLabel(3, "lata de 3 kg")).toBe("3 latas de 3 kg");
    expect(packsLabel(1, "paquete de 100")).toBe("1 paquete de 100");
    expect(buyLabel({ toBuy: 5.6, unit: "kg", packs: null, packLabel: null })).toBe("5,6 kg");
  });

  it("muestra factores como porcentaje", () => {
    expect(factorText(1.25)).toBe("+25 %");
    expect(factorText(0.92)).toBe("−8 %");
    expect(factorText(1)).toBe("sin cambio");
  });

  it("muestra la fuente por su dominio", () => {
    expect(sourceLabel("https://api.open-meteo.com/v1/forecast")).toEqual({
      label: "open-meteo.com",
      href: "https://api.open-meteo.com",
    });
    expect(sourceLabel("historial de ventas del local (Supabase)")).toEqual({
      label: "historial de ventas del local",
      href: null,
    });
  });

  it("une una lista con comas e y", () => {
    expect(listText(["enero"])).toBe("enero");
    expect(listText(["enero", "marzo", "diciembre"])).toBe("enero, marzo y diciembre");
  });

  it("arma el período del historial con sus filtros", () => {
    expect(periodLabel({ from: "2026-01-05", to: "2026-12-20" })).toBe("5/1 al 20/12/2026");
    expect(periodLabel({ from: "2025-12-01", to: "2026-01-31" }, "viernes", "mediodia")).toBe(
      "1/12/2025 al 31/1/2026, viernes, mediodía",
    );
    expect(periodLabel({ from: "2026-12-20", to: "2026-12-20" }, "todos", "noche")).toBe("20/12/2026, noche");
  });
});

describe("reasonLines", () => {
  const shift = {
    signals: {
      weather: { ok: true, temperatureC: 22, precipitationMm: 0 },
      holiday: { ok: true, isHoliday: false },
      matches: { ok: true, matches: [] },
    },
    conditions: { rain: false, cold: false, holiday: false, bigMatch: false },
    products: [{ factors: { rain: 1.2 } }],
  } as unknown as Parameters<typeof reasonLines>[0];

  it("sin escenario muestra los datos reales", () => {
    expect(reasonLines(shift)).toEqual([
      "Clima: 22 °C y 0 mm de lluvia",
      "No es feriado",
      "No hay partidos importantes",
    ]);
  });

  it("lo supuesto reemplaza al dato real en vez de contradecirlo", () => {
    const conditions = { ...shift.conditions, rain: true, bigMatch: true };
    expect(reasonLines({ ...shift, conditions, scenario: { rain: true, bigMatch: true } })).toEqual([
      "Clima: 22 °C",
      "No es feriado",
      "Con lluvia (supuesto): +20 % en promedio",
      "Con partido importante (supuesto)",
    ]);
    expect(reasonLines({ ...shift, scenario: { rain: false, cold: false } })).toEqual([
      "No es feriado",
      "No hay partidos importantes",
      "Sin lluvia (supuesto)",
      "Sin frío (supuesto)",
    ]);
  });
});

describe("starProduct", () => {
  const muzza = { product: "Muzzarella", base: 60, predicted: 62 };
  const pick = (...others: { product: string; base: number; predicted: number }[]) => {
    const found = starProduct([muzza, ...others]);
    return [found?.star.product, found?.label];
  };

  it("destaca la que más sube en porcentaje solo si la suba se nota", () => {
    // Fugazzeta suma más unidades (12 contra 10), pero en porcentaje sube menos.
    expect(
      pick({ product: "Napolitana", base: 30, predicted: 40 }, { product: "Fugazzeta", base: 50, predicted: 62 }),
    ).toEqual(["Napolitana", "la que más sube en porcentaje (+33 %)"]);
    expect(pick({ product: "Napolitana", base: 29, predicted: 30 })).toEqual(["Muzzarella", "la más pedida"]);
    // 2 pizzas más son el 100 %, pero siguen siendo 2 pizzas.
    expect(pick({ product: "Calabresa", base: 2, predicted: 4 })).toEqual(["Muzzarella", "la más pedida"]);
  });

  it("sin sabores no hay nada para destacar", () => {
    expect(starProduct([])).toBeNull();
  });
});
