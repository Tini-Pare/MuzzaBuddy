import { tool } from "ai";
import { z } from "zod";
import { addDays, daysBetween } from "@/lib/domain/dates";
import { shoppingList, type DayShifts } from "@/lib/shoppingList";
import type { ToolContext } from "./context";

/** Cada día consulta clima, feriados y partidos: una semana por lista cuida el límite de uso de esas APIs. */
const MAX_DAYS = 7;

const Period = z
  .object({
    from: z.iso.date().describe("Primer día, formato YYYY-MM-DD"),
    to: z.iso.date().describe("Último día, incluido. Para un solo día, igual a from"),
    shifts: z.array(z.enum(["mediodia", "noche"])).min(1).max(2).describe("Turnos a cubrir en cada uno de esos días"),
  })
  .refine((p) => p.from <= p.to, "to no puede ser anterior a from");

type Period = z.infer<typeof Period>;

const lengthOf = (p: Period) => daysBetween(p.from, p.to) + 1;

/** Pasa los períodos a días sueltos: el modelo elige desde y hasta cuándo, y el código cuenta los días. */
export function expandPeriods(periods: Period[]): DayShifts[] {
  return periods.flatMap((p) => Array.from({ length: lengthOf(p) }, (_, i) => ({ date: addDays(p.from, i), shifts: p.shifts })));
}

const Input = z.object({
  periods: z
    .array(Period)
    .min(1)
    .max(MAX_DAYS)
    .refine((periods) => periods.reduce((total, p) => total + lengthOf(p), 0) <= MAX_DAYS, `una lista cubre hasta ${MAX_DAYS} días`)
    .describe(`Todo lo que cubre la compra, hasta ${MAX_DAYS} días en total. Usá un solo período si son días seguidos con los mismos turnos, y varios si hay días salteados o turnos distintos`),
  margin: z.number().min(0).max(0.5).optional().describe("Margen de seguridad, por defecto 0.1 (10 %)"),
  ingredient: z.string().min(1).max(80).optional().describe("Solo si preguntan si alcanza un insumo: el insumo como lo dijo el usuario"),
});

/** Las conversaciones viejas guardaron { date, shifts }: se leen como un solo día para poder seguirlas. */
function upgradeOldInput(input: unknown): unknown {
  if (typeof input !== "object" || input === null || "periods" in input || !("date" in input) || !("shifts" in input)) return input;
  const { date, shifts, ...rest } = input;
  return { ...rest, periods: [{ from: date, to: date, shifts }] };
}

export const ShoppingInput = z.preprocess(upgradeOldInput, Input);

export function makeBuildShoppingList(ctx: ToolContext) {
  return tool({
    description:
      "Arma UNA lista de compras y de preparación para todos los días y turnos que haga falta cubrir. Calcula sola la demanda por sabor de cada turno, " +
      "con su clima, feriados y partidos, la multiplica por las recetas, suma un margen de seguridad, resta el stock y redondea a bolsas, barras o latas. " +
      "El stock se resta una sola vez sobre el total: para varios días mandá todo junto, porque una llamada por día lo restaría de nuevo en cada una. " +
      "También dice cuántos bollos de masa y cuánta salsa dejar listos, y en days, qué se espera cada día: totalPizzas, normalPizzas (un día igual sin nada especial) y reasons (qué lo mueve). " +
      "En buy, toBuy está en la unidad de unit; packs es la cantidad de paquetes. La lista se guarda para el cierre del turno. " +
      "También sirve para saber si un insumo alcanza para turnos que todavía no pasaron: mandá ingredient y la respuesta viene en stockAnswer.",
    inputSchema: ShoppingInput,
    execute: async ({ periods, margin, ingredient }) => shoppingList(expandPeriods(periods), margin, ctx.conversationId, ingredient),
  });
}
