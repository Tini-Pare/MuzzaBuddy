import type { Tool } from "ai";
import type { WrongDay } from "@/lib/domain/askedDates";
import { dayName, isoDayOfWeek } from "@/lib/domain/dates";

type Output = { ok?: boolean; date?: unknown; dayName?: unknown; warnings?: unknown } | undefined;

/**
 * El día de la semana de cada resultado lo pone el código, para que el modelo no lo calcule.
 * Y si la persona nombró mal el día de esa fecha, el aviso va en el resultado: la tarjeta lo
 * muestra aunque el modelo no lo cuente.
 */
export function withDayNames<T extends Tool>(t: T, wrongDays: WrongDay[]): T {
  const execute = t.execute;
  if (!execute) return t;
  const wrapped = async (input: unknown, options: unknown) => {
    const output = (await execute(input as never, options as never)) as Output;
    if (!output?.ok) return output;
    const asked = JSON.stringify(input);
    const notes = wrongDays.filter((w) => asked.includes(w.date)).map((w) => w.note);
    return {
      ...output,
      ...(typeof output.date === "string" && !output.dayName && { dayName: dayName(isoDayOfWeek(output.date)) }),
      ...(notes.length > 0 && { warnings: [...notes, ...(Array.isArray(output.warnings) ? output.warnings : [])] }),
    };
  };
  return { ...t, execute: wrapped } as T;
}
