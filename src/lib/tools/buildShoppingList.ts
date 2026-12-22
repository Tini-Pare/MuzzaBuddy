import { tool } from "ai";
import { z } from "zod";
import { shoppingList } from "@/lib/shoppingList";
import type { ToolContext } from "./context";

export function makeBuildShoppingList(ctx: ToolContext) {
  return tool({
    description:
      "Arma la lista de compras y de preparación para uno o los dos turnos de una fecha. Calcula sola la demanda por sabor, " +
      "la multiplica por las recetas, suma un margen de seguridad, resta el stock y redondea a bolsas, barras o latas. " +
      "También dice cuántos bollos de masa y cuánta salsa dejar listos. La lista se guarda para el cierre del turno.",
    inputSchema: z.object({
      date: z.iso.date().describe("Fecha, formato YYYY-MM-DD"),
      shifts: z.array(z.enum(["mediodia", "noche"])).min(1).max(2).describe("Turnos a cubrir"),
      margin: z.number().min(0).max(0.5).optional().describe("Margen de seguridad, por defecto 0.1 (10 %)"),
    }),
    execute: async ({ date, shifts, margin }) => shoppingList(date, [...new Set(shifts)], margin, ctx.conversationId),
  });
}
