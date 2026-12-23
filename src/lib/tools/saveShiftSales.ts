import { tool } from "ai";
import { z } from "zod";
import { saveShiftSales as run } from "@/lib/closing";

export const saveShiftSales = tool({
  description:
    'Guarda lo que se vendió en un turno ya pasado ("hoy salieron 40 muzzas, 25 napo y 12 fugazzetas"). ' +
    "Un item por sabor, con el nombre como lo dijo el usuario. orders es la cantidad de pedidos si la dijo. " +
    "Primero llamala con confirm: false y repetí lo que entendió; cuando el usuario confirme, llamala de nuevo con lo mismo y confirm: true.",
  inputSchema: z.object({
    date: z.iso.date(),
    shift: z.enum(["mediodia", "noche"]),
    sales: z
      .array(z.object({ product: z.string().min(1).max(80), units: z.number().int().min(0).max(2000) }))
      .min(1)
      .max(20),
    orders: z.number().int().min(0).max(5000).optional(),
    confirm: z.boolean(),
  }),
  execute: async ({ date, shift, sales, orders, confirm }) => run(date, shift, sales, orders, confirm),
});
