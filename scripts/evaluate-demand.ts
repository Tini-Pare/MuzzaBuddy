// Mide el error de la predicción contra el promedio simple usando el historial
// del seed. Para cada turno de las últimas 10 semanas predice con lo que había
// antes de esa fecha y compara con lo que se vendió.
//   npx tsx scripts/evaluate-demand.ts
import { conditionsFrom, predictDemand, simpleAverage, type HistoryRow } from "../src/lib/domain/demand";
import { generateShiftHistory, PRODUCTS } from "./generate-seed";

export function seedHistory(): HistoryRow[] {
  const names = Object.fromEntries(PRODUCTS.map((p) => [p.key, p.name]));
  return generateShiftHistory().map((r) => ({
    date: r.shiftDate,
    shift: r.shift,
    conditions: conditionsFrom(r),
    sales: Object.fromEntries(Object.entries(r.sales).map(([k, v]) => [names[k], v])),
  }));
}

export function evaluate(history: HistoryRow[], from: string) {
  const totals = { model: 0, simple: 0, n: 0 };
  const special = { model: 0, simple: 0, n: 0 };
  const flavor = { model: 0, simple: 0, n: 0 };
  for (const row of history.filter((r) => r.date >= from)) {
    const forecast = predictDemand(history, row);
    const avg = simpleAverage(history, row.date, row.shift);
    if (!forecast || !avg) continue;
    const real = Object.values(row.sales).reduce((a, b) => a + b, 0);
    const simpleTotal = Math.round(Object.values(avg).reduce((a, b) => a + b, 0));
    const errModel = Math.abs(forecast.totalPizzas - real);
    const errSimple = Math.abs(simpleTotal - real);
    totals.model += errModel;
    totals.simple += errSimple;
    totals.n++;
    if (Object.values(row.conditions).some(Boolean)) {
      special.model += errModel;
      special.simple += errSimple;
      special.n++;
    }
    for (const p of forecast.products) {
      flavor.model += Math.abs(p.predicted - (row.sales[p.product] ?? 0));
      flavor.simple += Math.abs(Math.round(avg[p.product]) - (row.sales[p.product] ?? 0));
      flavor.n++;
    }
  }
  const mae = (x: { model: number; simple: number; n: number }) => ({
    model: Math.round((x.model / x.n) * 10) / 10,
    simple: Math.round((x.simple / x.n) * 10) / 10,
    n: x.n,
  });
  return { total: mae(totals), special: mae(special), perFlavor: mae(flavor) };
}

if (process.argv[1]?.endsWith("evaluate-demand.ts")) {
  const result = evaluate(seedHistory(), "2026-10-12");
  console.log("MAE (pizzas por turno). model = MuzzaBot, simple = promedio del mismo día y turno");
  console.log("Total del turno:        ", result.total);
  console.log("Turnos con alguna señal:", result.special);
  console.log("Por sabor:              ", result.perFlavor);
}
