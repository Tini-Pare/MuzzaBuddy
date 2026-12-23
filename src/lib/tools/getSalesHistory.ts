import { tool } from "ai";
import { z } from "zod";
import { loadHistory } from "@/lib/data/history";
import type { Shift } from "@/lib/domain/dates";
import {
  groupSales,
  summarizeSales,
  type GroupedSales,
  type SalesFilters,
  type SalesSummary,
} from "@/lib/domain/salesHistory";

const DAYS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"] as const;

export type SalesHistoryResult =
  ({ ok: true; source: string } & SalesSummary & Partial<GroupedSales>) | { ok: false; reason: string };

export async function salesHistory(input: {
  from?: string;
  to?: string;
  shift?: Shift;
  day?: (typeof DAYS)[number];
  groupBy?: "sabor" | "dia" | "mes";
}): Promise<SalesHistoryResult> {
  const { from, to, shift, day, groupBy } = input;
  if (from && to && from > to) return { ok: false, reason: "la fecha de inicio es posterior a la de fin" };
  const filters: SalesFilters = { from, to, shift, dayOfWeek: day ? DAYS.indexOf(day) + 1 : undefined };

  let history;
  try {
    history = await loadHistory();
  } catch {
    return { ok: false, reason: "no pude leer el historial de ventas de la base" };
  }
  const summary = summarizeSales(history, filters);
  if (!summary) return { ok: false, reason: "no hay ventas cargadas con esos filtros" };
  const grouped = groupBy === "dia" || groupBy === "mes" ? groupSales(history, groupBy, filters) : null;
  return { ok: true, ...summary, ...grouped, source: "historial de ventas del local" };
}

export const getSalesHistory = tool({
  description:
    "Ventas pasadas del local sumadas por sabor, de más a menos vendida: unidades, porcentaje y promedio por turno. " +
    "Sirve para saber qué se vende más o cuánto se vendió en un período. Sin filtros usa todo el historial. " +
    "Con groupBy también compara días de la semana (por promedio) o meses (por total); best es el más alto y ranking el orden de mayor a menor. " +
    "period dice qué fechas abarcó de verdad. Para comparar un turno con lo previsto está getDailySummary.",
  inputSchema: z.object({
    from: z.iso.date().optional().describe("Desde esta fecha inclusive, formato YYYY-MM-DD"),
    to: z.iso.date().optional().describe("Hasta esta fecha inclusive, formato YYYY-MM-DD"),
    shift: z.enum(["mediodia", "noche"]).optional().describe("Solo este turno"),
    day: z.enum(DAYS).optional().describe("Solo este día de la semana"),
    groupBy: z
      .enum(["sabor", "dia", "mes"])
      .optional()
      .describe("Qué comparar: sabores (por defecto), días de la semana o meses"),
  }),
  execute: async (input) => salesHistory(input),
});
