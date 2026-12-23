import { describe, expect, it } from "vitest";
import { NO_CONDITIONS, type HistoryRow } from "./demand";
import { groupSales, summarizeSales } from "./salesHistory";

const row = (date: string, shift: HistoryRow["shift"], sales: Record<string, number>): HistoryRow => ({
  date,
  shift,
  conditions: NO_CONDITIONS,
  sales,
});
// 2026-11-06 y 13 son viernes; 2026-12-01 es martes.
const history = [
  row("2026-11-06", "noche", { Muzzarella: 30, Napolitana: 40 }),
  row("2026-11-13", "mediodia", { Muzzarella: 10, Napolitana: 5 }),
  row("2026-12-01", "noche", { Muzzarella: 15 }),
];

describe("summarizeSales", () => {
  it("suma por sabor, de más a menos vendido, con porcentajes y promedios", () => {
    expect(summarizeSales(history)).toEqual({
      period: { from: "2026-11-06", to: "2026-12-01" },
      shift: "todos",
      dayName: "todos",
      shiftsCount: 3,
      totalPizzas: 100,
      averagePerShift: 33.3,
      products: [
        { product: "Muzzarella", units: 55, sharePercent: 55, averagePerShift: 18.3 },
        { product: "Napolitana", units: 45, sharePercent: 45, averagePerShift: 15 },
      ],
    });
  });

  it("filtra por fechas, incluidas las de los extremos", () => {
    expect(summarizeSales(history, { from: "2026-11-06", to: "2026-11-13" })).toMatchObject({
      shiftsCount: 2,
      totalPizzas: 85,
    });
  });

  it("filtra por turno y día de la semana", () => {
    const fridayNight = summarizeSales(history, { shift: "noche", dayOfWeek: 5 });
    expect(fridayNight).toMatchObject({ shiftsCount: 1, dayName: "viernes", shift: "noche" });
    expect(fridayNight?.products[0].product).toBe("Napolitana");
  });

  it("devuelve null si no hay turnos y no divide por cero si no hubo ventas", () => {
    expect(summarizeSales(history, { from: "2027-01-01" })).toBeNull();
    expect(summarizeSales([row("2026-11-06", "noche", { Muzzarella: 0 })])?.products[0].sharePercent).toBe(0);
  });
});

describe("groupSales", () => {
  it("por día compara promedios, no totales", () => {
    // Dos lunes flojos suman más que un viernes fuerte, pero el viernes vende más.
    const rows = [
      row("2026-11-02", "noche", { Muzzarella: 60 }),
      row("2026-11-09", "noche", { Muzzarella: 60 }),
      row("2026-11-06", "mediodia", { Muzzarella: 20 }),
      row("2026-11-06", "noche", { Muzzarella: 80 }),
    ];
    const result = groupSales(rows, "dia");
    expect(result?.groups).toEqual([
      { label: "lunes", units: 120, days: 2, averagePerDay: 60, incomplete: false },
      { label: "viernes", units: 100, days: 1, averagePerDay: 100, incomplete: false },
    ]);
    expect(result?.best.label).toBe("viernes");
    expect(result?.ranking).toEqual(["viernes", "lunes"]);
  });

  it("por mes va en orden de calendario y marca los incompletos", () => {
    const november = Array.from({ length: 30 }, (_, i) =>
      row(`2026-11-${String(i + 1).padStart(2, "0")}`, "noche", { Muzzarella: 1 }),
    );
    const result = groupSales([row("2026-12-01", "noche", { Muzzarella: 50 }), ...november], "mes");
    expect(result?.groups.map((g) => [g.label, g.units, g.incomplete])).toEqual([
      ["noviembre", 30, false],
      ["diciembre", 50, true],
    ]);
    expect(result?.best.label).toBe("diciembre");
  });

  it("con un día de la semana, el mes está completo si están todos esos días", () => {
    const fridays = ["06", "13", "20", "27"].map((d) => row(`2026-11-${d}`, "noche", { Muzzarella: 1 }));
    expect(groupSales(fridays, "mes", { dayOfWeek: 5 })?.groups[0].incomplete).toBe(false);
  });

  it("agrega el año si hay más de uno y devuelve null sin turnos", () => {
    const rows = [row("2025-12-01", "noche", { Muzzarella: 1 }), row("2026-01-01", "noche", { Muzzarella: 1 })];
    expect(groupSales(rows, "mes")?.groups.map((g) => g.label)).toEqual(["diciembre 2025", "enero 2026"]);
    expect(groupSales([], "mes")).toBeNull();
  });
});
