import { tool } from "ai";
import { z } from "zod";
import { dailySummary, daySummary } from "@/lib/closing";
import { toPastDate } from "@/lib/domain/dates";

export const getDailySummary = tool({
  description:
    "Resumen de un turno cerrado o, sin shift, de los dos turnos de un día con el total: vendido contra previsto por sabor, diferencia en %, y qué insumos sobraron o faltaron. " +
    "Usala después de guardar las ventas o cuando pregunten cómo fue un turno o un día. " +
    "No sirve para saber si el stock alcanza para un turno que todavía no pasó: para eso está buildShoppingList.",
  inputSchema: z.object({
    date: z.iso.date(),
    shift: z
      .enum(["mediodia", "noche"])
      .optional()
      .describe("Turno. Si el usuario no lo aclaró, no lo mandes: devuelve los dos turnos y el total del día"),
  }),
  execute: async ({ date, shift }) => {
    const past = toPastDate(date);
    const summary = await (shift ? dailySummary(past.date, shift) : daySummary(past.date));
    return past.note ? { ...summary, note: past.note } : summary;
  },
});
