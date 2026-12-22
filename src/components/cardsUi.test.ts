import { describe, expect, it } from "vitest";
import { buyLabel, byShift, factorText, packsLabel, shiftLabel, sourceLabel } from "./cardsUi";

describe("formato de tarjetas", () => {
  it("arma la etiqueta del turno", () => {
    expect(shiftLabel("2026-12-25", "noche")).toBe("Viernes 25/12, noche");
    expect(shiftLabel("2026-12-23", ["mediodia", "noche"])).toBe("Miércoles 23/12, mediodía y noche");
  });

  it("muestra un valor por turno", () => {
    expect(byShift([{ shift: "mediodia", n: 39 }, { shift: "noche", n: 228 }], (s) => s.n)).toBe("mediodía 39 · noche 228");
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
    expect(sourceLabel("https://api.open-meteo.com/v1/forecast")).toEqual({ label: "open-meteo.com", href: "https://api.open-meteo.com" });
    expect(sourceLabel("historial de ventas del local (Supabase)")).toEqual({ label: "historial de ventas del local (Supabase)", href: null });
  });
});
