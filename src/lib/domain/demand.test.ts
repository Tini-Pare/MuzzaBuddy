import { describe, expect, it } from "vitest";
import { evaluate, seedHistory } from "../../../scripts/evaluate-demand";
import { NO_CONDITIONS, conditionsFrom, predictDemand, type HistoryRow } from "./demand";

// Viernes de noche consecutivos a partir del 2026-01-02.
function friday(week: number) {
  const d = new Date(Date.UTC(2026, 0, 2 + 7 * week));
  return d.toISOString().slice(0, 10);
}
const row = (week: number, muzza: number, napo: number, conditions = NO_CONDITIONS): HistoryRow => ({
  date: friday(week),
  shift: "noche",
  conditions,
  sales: { Muzzarella: muzza, Napolitana: napo },
});
const RAIN = { ...NO_CONDITIONS, rain: true };

describe("predictDemand", () => {
  it("la base es el promedio de los turnos normales del mismo día y turno", () => {
    const history = [row(0, 10, 4), row(1, 20, 6), row(2, 30, 8)];
    const forecast = predictDemand(history, { date: friday(3), shift: "noche", conditions: NO_CONDITIONS })!;
    expect(forecast.products).toEqual([
      { product: "Muzzarella", base: 20, factors: {}, predicted: 20 },
      { product: "Napolitana", base: 6, factors: {}, predicted: 6 },
    ]);
    expect(forecast.totalPizzas).toBe(26);
  });

  it("aplica el factor de lluvia cuando hay 3 o más turnos con lluvia", () => {
    const history = [
      row(0, 20, 10),
      row(1, 20, 10),
      row(2, 20, 10),
      row(3, 30, 10, RAIN),
      row(4, 30, 10, RAIN),
      row(5, 30, 10, RAIN),
    ];
    const forecast = predictDemand(history, { date: friday(6), shift: "noche", conditions: RAIN })!;
    expect(forecast.products[0]).toMatchObject({ base: 20, factors: { rain: 1.5 }, predicted: 30 });
    expect(forecast.products[1]).toMatchObject({ factors: { rain: 1 }, predicted: 10 });
    expect(forecast.notes).toEqual([]);
  });

  it("con menos de 3 turnos con la condición no ajusta y lo avisa", () => {
    const history = [row(0, 20, 10), row(1, 20, 10), row(2, 20, 10), row(3, 30, 10, RAIN)];
    const forecast = predictDemand(history, { date: friday(4), shift: "noche", conditions: RAIN })!;
    expect(forecast.products[0]).toMatchObject({ factors: {}, predicted: 20 });
    expect(forecast.notes[0]).toContain("Solo hay 1 turno con lluvia");
  });

  it("dice entre qué valores se movieron los turnos del promedio, con los mismos ajustes", () => {
    const normal = [row(0, 10, 4), row(1, 20, 6), row(2, 30, 8)];
    const target = { date: friday(6), shift: "noche" as const };
    expect(predictDemand(normal, { ...target, conditions: NO_CONDITIONS })!.range).toEqual({ low: 14, high: 38 });

    // Con lluvia se vende el doble de muzzarella: el rango también se corre.
    const rainy = [3, 4, 5].map((w) => row(w, 40, 6, RAIN));
    expect(predictDemand([...normal, ...rainy], { ...target, conditions: RAIN })!.range).toEqual({ low: 24, high: 68 });
  });

  it("no usa datos del mismo día ni posteriores", () => {
    const history = [row(0, 10, 0), row(1, 10, 0), row(2, 1000, 0)];
    const forecast = predictDemand(history, { date: friday(2), shift: "noche", conditions: NO_CONDITIONS })!;
    expect(forecast.products[0].predicted).toBe(10);
  });

  it("una fiesta no cuenta para la base ni para el factor de feriado", () => {
    const HOLIDAY = { ...NO_CONDITIONS, holiday: true };
    // La semana 51 es el viernes 25/12/2026.
    const history = [row(45, 20, 0), row(46, 20, 0), row(47, 20, 0)].concat(
      [48, 49, 50].map((w) => row(w, 30, 0, HOLIDAY)),
      row(51, 1000, 0, HOLIDAY),
    );
    const forecast = predictDemand(history, { date: friday(53), shift: "noche", conditions: HOLIDAY })!;
    expect(forecast.products[0]).toMatchObject({ base: 20, factors: { holiday: 1.5 }, predicted: 30 });
    expect(forecast.factorSamples.holiday).toBe(3);
  });

  it("a un sabor nuevo lo promedia solo desde que se vende, y lo avisa", () => {
    const history = [0, 1, 2, 3, 4].map((w) => row(w, 20, 10));
    history[4].sales["Rúcula"] = 12;
    const forecast = predictDemand(history, { date: friday(5), shift: "noche", conditions: NO_CONDITIONS })!;
    expect(forecast.products.map((p) => [p.product, p.predicted])).toEqual([
      ["Muzzarella", 20],
      ["Napolitana", 10],
      ["Rúcula", 12],
    ]);
    expect(forecast.notes).toEqual(["Rúcula es nuevo: su número sale de 1 turno."]);
    // Antes de su primera venta no existía: no aparece.
    expect(
      predictDemand(history, { date: friday(4), shift: "noche", conditions: NO_CONDITIONS })!.products,
    ).toHaveLength(2);
  });

  it("si el sabor nuevo no se vendió nunca ese día y turno, no inventa un número", () => {
    const history = [0, 1, 2].map((w) => row(w, 20, 10));
    history.push({ date: "2026-01-17", shift: "noche", conditions: NO_CONDITIONS, sales: { Rúcula: 12 } }); // sábado
    const forecast = predictDemand(history, { date: friday(3), shift: "noche", conditions: NO_CONDITIONS })!;
    expect(forecast.products[2]).toMatchObject({ product: "Rúcula", predicted: 0 });
    expect(forecast.notes[0]).toContain("no lo pude estimar");
  });

  it("no ajusta un sabor nuevo por una condición que casi no vivió", () => {
    const history = [
      row(0, 20, 10),
      row(1, 20, 10),
      row(2, 20, 10),
      row(3, 30, 10, RAIN),
      row(4, 30, 10, RAIN),
      row(5, 20, 10),
      row(6, 30, 10, RAIN),
    ];
    history[5].sales["Rúcula"] = 10;
    history[6].sales["Rúcula"] = 40;
    const forecast = predictDemand(history, { date: friday(7), shift: "noche", conditions: RAIN })!;
    expect(forecast.products[0].factors).toEqual({ rain: 1.5 });
    expect(forecast.products[2]).toMatchObject({ product: "Rúcula", factors: { rain: 1 }, predicted: 10 });
  });

  it("devuelve null si no hay historial para ese día y turno", () => {
    expect(
      predictDemand([row(0, 10, 4)], { date: friday(1), shift: "mediodia", conditions: NO_CONDITIONS }),
    ).toBeNull();
  });
});

describe("conditionsFrom", () => {
  it("traduce clima, feriado y partido a condiciones", () => {
    expect(conditionsFrom({ precipitationMm: 2, temperatureC: 10, isHoliday: false, isBigMatch: true })).toEqual({
      rain: true,
      cold: true,
      holiday: false,
      bigMatch: true,
    });
    expect(conditionsFrom({ precipitationMm: null, temperatureC: null, isHoliday: true, isBigMatch: false })).toEqual({
      rain: false,
      cold: false,
      holiday: true,
      bigMatch: false,
    });
  });
});

describe("con el historial del seed", () => {
  const history = seedHistory();

  it("detecta que los feriados se vende más napolitana", () => {
    const forecast = predictDemand(history, {
      date: "2026-12-08",
      shift: "noche",
      conditions: { ...NO_CONDITIONS, holiday: true },
    })!;
    const napo = forecast.products.find((p) => p.product === "Napolitana")!;
    const muzza = forecast.products.find((p) => p.product === "Muzzarella")!;
    expect(napo.factors.holiday).toBeGreaterThan(muzza.factors.holiday!);
  });

  it("se equivoca menos que el promedio simple", () => {
    const result = evaluate(history, "2026-10-12");
    expect(result.total.model).toBeLessThan(result.total.simple);
    expect(result.special.model).toBeLessThan(result.special.simple);
  });
});
