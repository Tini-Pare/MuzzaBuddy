import { tool } from "ai";
import { z } from "zod";
import { dailySummary, daySummary } from "@/lib/closing";
import { toPastDate } from "@/lib/domain/dates";
import { flavorHighlights } from "@/lib/domain/summary";
import { dateInput } from "./dateInput";

/** Va junto al resultado porque, solo en las instrucciones, el modelo igual decía que "sobró" un insumo. */
const INGREDIENTS_NOTE =
  'Nadie contó estos insumos: es una cuenta con las recetas. Escribí "sobrante estimado" o "faltante estimado", nunca "sobró" ni "faltó".';

const HIGHLIGHTS_NOTE =
  "closest y farthest son los sabores que más y menos se acercaron a lo previsto, en %. Si comentás eso, usá estos y ningún otro.";

export const getDailySummary = tool({
  description:
    "Resumen de un turno cerrado o, sin shift, de los dos turnos de un día con el total: vendido contra previsto por sabor, diferencia en %, y el sobrante o faltante estimado de insumos (lo previsto menos lo vendido, según las recetas: no es stock contado). " +
    "Usala después de guardar las ventas o cuando pregunten cómo fue un turno o un día. " +
    "No sirve para saber si el stock alcanza para un turno que todavía no pasó: para eso está buildShoppingList.",
  inputSchema: z.object({
    date: dateInput(),
    shift: z
      .enum(["mediodia", "noche"])
      .optional()
      .describe("Turno. Si el usuario no lo aclaró, no lo mandes: devuelve los dos turnos y el total del día"),
  }),
  execute: async ({ date, shift }) => {
    const past = toPastDate(date);
    const summary = await (shift ? dailySummary(past.date, shift) : daySummary(past.date));
    if (!summary.ok) return past.note ? { ...summary, note: past.note } : summary;
    return {
      ...summary,
      highlights: { ...flavorHighlights(summary.products), note: HIGHLIGHTS_NOTE },
      ingredientsNote: INGREDIENTS_NOTE,
      ...(past.note && { note: past.note }),
    };
  },
});
