import { pluralDay } from "./dates";

/**
 * Para una fecha sin pronóstico del tiempo todavía, el número es solo el promedio de los últimos turnos
 * de ese día. Se muestra entre qué valores se movieron, para que no parezca más exacto de lo que es.
 */
export type FarAverage = { low: number; high: number };

/** El aviso de una fecha lejana en palabras, para el modelo y para la lista de compras. */
export function farAverageNote(dayName: string, { low, high }: FarAverage): string {
  return `Falta mucho para esa fecha: el número es el promedio de los últimos ${pluralDay(dayName)} y puede ir de ${low} a ${high} pizzas.`;
}

/** Suma los rangos de varios turnos; undefined si ninguno es de una fecha lejana. */
export function sumFarAverages(shifts: { farAverage?: FarAverage }[]): FarAverage | undefined {
  const ranges = shifts.flatMap((s) => s.farAverage ?? []);
  if (ranges.length === 0) return undefined;
  return { low: ranges.reduce((a, r) => a + r.low, 0), high: ranges.reduce((a, r) => a + r.high, 0) };
}
