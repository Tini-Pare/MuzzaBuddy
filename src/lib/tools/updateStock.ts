import { tool } from "ai";
import { z } from "zod";
import { updateStock as run } from "@/lib/stock";

export const updateStock = tool({
  description:
    "Carga el stock que cuenta el encargado (\"me quedan 12 kg de muzza y media bolsa de harina\"). " +
    "Armá un item por insumo con la cantidad como número (media = 0.5) y la unidad tal como la dijo (kg, gramos, bolsa, barra, lata, paquete, unidades). " +
    "Primero llamala con confirm: false y repetí lo que entendió; solo cuando el usuario confirme, llamala de nuevo con los mismos items y confirm: true.",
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
  execute: async ({ items, confirm }) => run(items, confirm),
});
