import { describe, expect, it } from "vitest";
import { z } from "zod";
import { expandPeriods, ShoppingInput } from "./buildShoppingList";

describe("input de buildShoppingList", () => {
  it("pasa los períodos a días, con los dos extremos incluidos", () => {
    const days = expandPeriods([
      { from: "2026-12-23", to: "2026-12-23", shifts: ["noche"] },
      { from: "2026-12-31", to: "2027-01-01", shifts: ["mediodia", "noche"] },
    ]);
    expect(days).toEqual([
      { date: "2026-12-23", shifts: ["noche"] },
      { date: "2026-12-31", shifts: ["mediodia", "noche"] },
      { date: "2027-01-01", shifts: ["mediodia", "noche"] },
    ]);
  });

  it("lee el formato de las conversaciones viejas como un solo día", () => {
    const old = { date: "2026-12-23", shifts: ["noche"], ingredient: "harina" };
    expect(ShoppingInput.parse(old)).toEqual({
      periods: [{ from: "2026-12-23", to: "2026-12-23", shifts: ["noche"] }],
      ingredient: "harina",
    });
  });

  it("rechaza períodos sin turnos, al revés o de más de una semana en total", () => {
    const valid = (...periods: [string, string, string[]][]) =>
      ShoppingInput.safeParse({ periods: periods.map(([from, to, shifts]) => ({ from, to, shifts })) }).success;
    expect(valid(["2026-12-23", "2026-12-29", ["noche"]])).toBe(true);
    expect(valid(["2026-12-23", "2026-12-23", []])).toBe(false);
    expect(valid(["2026-12-25", "2026-12-23", ["noche"]])).toBe(false);
    expect(valid(["2026-12-23", "2026-12-27", ["noche"]], ["2026-12-29", "2026-12-31", ["noche"]])).toBe(false);
  });

  it("al modelo le muestra solo el formato nuevo", () => {
    const schema = z.toJSONSchema(ShoppingInput, { io: "input" });
    expect(schema.type).toBe("object");
    expect(Object.keys(schema.properties ?? {})).toEqual([
      "periods",
      "changes",
      "margin",
      "ingredient",
      "openConfirmed",
    ]);
  });
});
