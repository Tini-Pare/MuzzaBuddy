import { tool } from "ai";
import { z } from "zod";
import { updateStock as run } from "@/lib/stock";
import { NOT_SAVED_YET, wasShownBefore } from "./confirmation";

export const updateStock = tool({
  description:
    'Carga el stock que cuenta el encargado ("me quedan 12 kg de muzza y media bolsa de harina"). ' +
    "Armá un item por insumo con la cantidad como número (media = 0.5) y la unidad tal como la dijo (kg, gramos, bolsa, barra, lata, paquete, unidades). " +
    "Primero llamala con confirm: false, sin preguntar antes, y repetí lo que entendió; cuando el usuario confirme, llamala de nuevo con los mismos items y confirm: true.",
  inputSchema: z.object({
    items: z
      .array(
        z.object({
          ingredient: z.string().min(1).max(80).describe("Insumo como lo dijo el usuario"),
          quantity: z.number().min(0).max(10000),
          unit: z.string().max(30),
        }),
      )
      .min(1)
      .max(20),
    confirm: z.boolean().describe("false para mostrar lo que entendiste, true para guardar"),
  }),
  execute: async ({ items, confirm }, { messages, abortSignal }) => {
    const preview = await run(items, false);
    // Lo decide el código: sin haberlo mostrado antes, confirm: true no guarda. Tampoco si se frenó la respuesta.
    if (!confirm || !preview.ok) return preview;
    return !abortSignal?.aborted && wasShownBefore(messages, "updateStock", preview)
      ? run(items, true)
      : { ...preview, nextStep: NOT_SAVED_YET };
  },
});
