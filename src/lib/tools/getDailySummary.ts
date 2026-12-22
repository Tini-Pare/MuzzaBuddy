import { tool } from "ai";
import { z } from "zod";
import { dailySummary } from "@/lib/closing";

export const getDailySummary = tool({
  description:
    "Resumen de un turno cerrado: vendido contra previsto por sabor, diferencia en %, y qué insumos sobraron o faltaron. " +
    "Usala después de guardar las ventas o cuando pregunten cómo fue un turno.",
  inputSchema: z.object({ date: z.iso.date(), shift: z.enum(["mediodia", "noche"]) }),
  execute: async ({ date, shift }) => dailySummary(date, shift),
});
