import { tool } from "ai";
import { z } from "zod";
import { saveShiftSales as run } from "@/lib/closing";
import { toPastDate } from "@/lib/domain/dates";
import { NOT_SAVED_YET, wasShownBefore } from "./confirmation";
import { dateInput } from "./dateInput";

export const saveShiftSales = tool({
  description:
    'Guarda lo que se vendió en un turno ya pasado ("hoy salieron 40 muzzas, 25 napo y 12 fugazzetas"). ' +
    "Un item por sabor, con el nombre como lo dijo el usuario. orders es la cantidad de pedidos si la dijo. " +
    "Primero llamala con confirm: false, sin preguntar antes, y repetí lo que entendió; cuando el usuario confirme, llamala de nuevo con lo mismo y confirm: true.",
  inputSchema: z.object({
    date: dateInput(),
    shift: z
      .enum(["mediodia", "noche"])
      .optional()
      .describe("Solo si el usuario dijo el turno. Si no lo dijo, omitilo: no lo supongas por la hora"),
    sales: z
      .array(z.object({ product: z.string().min(1).max(80), units: z.number().int().min(0).max(2000) }))
      .min(1)
      .max(20),
    orders: z.number().int().min(0).max(5000).optional(),
    confirm: z.boolean().describe("false para mostrar lo que entendiste, true para guardar"),
  }),
  execute: async ({ date: asked, shift, sales, orders, confirm }, { messages, abortSignal }) => {
    if (!shift) return { ok: false as const, reason: "falta saber el turno: preguntá si fue al mediodía o a la noche" };
    const { date, note } = toPastDate(asked);
    const preview = await run(date, shift, sales, orders, false);
    if (note && preview.ok) preview.warnings.push(note);
    // Lo decide el código: sin haberlo mostrado antes, confirm: true no guarda. Tampoco si se frenó la respuesta.
    if (!confirm || !preview.ok) return preview;
    return !abortSignal?.aborted && wasShownBefore(messages, "saveShiftSales", preview)
      ? run(date, shift, sales, orders, true)
      : { ...preview, nextStep: NOT_SAVED_YET };
  },
});
