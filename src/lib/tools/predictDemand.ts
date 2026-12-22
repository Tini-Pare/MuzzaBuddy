import { tool } from "ai";
import { z } from "zod";
import { forecastShift } from "@/lib/forecast";

export const predictDemand = tool({
  description:
    "Predice cuántas pizzas de cada sabor se van a vender en un turno. Consulta sola el clima, los feriados y los partidos, " +
    "y calcula con el historial de ventas del local: base = promedio de los últimos turnos normales del mismo día y turno, " +
    "por un factor de cada condición (lluvia, frío, feriado, partido importante). " +
    "Usá scenario solo si el usuario pregunta por un caso hipotético (\"¿y si llueve?\"); si no, dejalo vacío.",
  inputSchema: z.object({
    date: z.iso.date().describe("Fecha del turno, formato YYYY-MM-DD"),
    shift: z.enum(["mediodia", "noche"]),
    scenario: z
      .object({
        rain: z.boolean().optional(),
        cold: z.boolean().optional(),
        holiday: z.boolean().optional(),
        bigMatch: z.boolean().optional(),
      })
      .optional()
      .describe("Condiciones forzadas para un escenario hipotético"),
  }),
  execute: async ({ date, shift, scenario }) => forecastShift(date, shift, scenario),
});
