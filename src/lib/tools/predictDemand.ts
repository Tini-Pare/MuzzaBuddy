import { tool } from "ai";
import { z } from "zod";
import { modelOutput } from "@/lib/compactHistory";
import { forecastDay, forecastShift } from "@/lib/forecast";
import { OpenConfirmed, withOpenQuestion } from "./openQuestion";
import { dateInput } from "./dateInput";

export const predictDemand = tool({
  description:
    "Solo para UN día: predice cuántas pizzas de cada sabor se van a vender en un turno o, sin shift, en los dos turnos con el total. " +
    "Consulta sola el clima, los feriados y los partidos, y calcula con el historial de ventas del local. " +
    "No sabe de otros días ni de cierres que se hayan hablado: para el total o los sabores de varios días usá buildShoppingList, o su resultado si ya está en la charla. " +
    'Usá scenario solo si el usuario pregunta por un caso hipotético ("¿y si llueve?"); si no, dejalo vacío.',
  inputSchema: z.object({
    date: dateInput(),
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
  toModelOutput: modelOutput("predictDemand"),
});
