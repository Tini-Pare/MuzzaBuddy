import { tool } from "ai";
import { z } from "zod";
import { forecastDay, forecastShift } from "@/lib/forecast";
import { OpenConfirmed, withOpenQuestion } from "./openQuestion";

export const predictDemand = tool({
  description:
    "Solo para UN día: predice cuántas pizzas de cada sabor se van a vender en un turno o, sin shift, en los dos turnos con el total. " +
    "No sabe de otros días ni de cierres que se hayan hablado: para el total o los sabores de varios días usá buildShoppingList (pizzasByFlavor), o su resultado si ya está en la charla. Consulta sola el clima, los feriados y los partidos, " +
    "y calcula con el historial de ventas del local: base = promedio de los últimos turnos normales del mismo día y turno, " +
    "por un factor de cada condición (lluvia, frío, feriado, partido importante). " +
    'Usá scenario solo si el usuario pregunta por un caso hipotético ("¿y si llueve?"); si no, dejalo vacío.',
  inputSchema: z.object({
    date: z.iso.date().describe("Fecha, formato YYYY-MM-DD"),
    shift: z
      .enum(["mediodia", "noche"])
      .optional()
      .describe("Turno. Si el usuario no lo aclaró, no lo mandes: devuelve los dos turnos y el total del día"),
    scenario: z
      .object({
        rain: z.boolean().optional(),
        cold: z.boolean().optional(),
        holiday: z.boolean().optional(),
        bigMatch: z.boolean().optional(),
      })
      .optional()
      .describe("Condiciones forzadas para un escenario hipotético"),
    openConfirmed: OpenConfirmed,
  }),
  execute: async ({ date, shift, scenario, openConfirmed }, { messages }) =>
    withOpenQuestion(
      await (shift ? forecastShift(date, shift, scenario) : forecastDay(date, scenario)),
      openConfirmed,
      messages,
    ),
});
