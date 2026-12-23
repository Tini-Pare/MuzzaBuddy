// Fechas de negocio: siempre "YYYY-MM-DD" en hora de Buenos Aires.

export type Shift = "mediodia" | "noche";
export const SHIFTS: readonly Shift[] = ["mediodia", "noche"];

/** Cómo se escribe cada turno en los mensajes. */
export const SHIFT_NAMES: Record<Shift, string> = { mediodia: "mediodía", noche: "noche" };

/** Horas que cubre cada turno, [desde, hasta) en hora local. Se configuran en la página "Administrador". */
export type ShiftHours = Record<Shift, readonly [number, number]>;

export function todayInBuenosAires(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
}

/** Días de `from` a `to` (negativo si `to` es anterior). */
export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** 1 = lunes ... 7 = domingo, como `extract(isodow)` en Postgres. */
export function isoDayOfWeek(date: string): number {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return dow === 0 ? 7 : dow;
}

const DAY_NAMES = ["", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export function dayName(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek] ?? "";
}

/** Un partido o evento a esa hora cae en el turno mediodía si empieza antes de que ese turno termine. */
export function shiftForHour(hour: number, hours: ShiftHours): Shift {
  return hour < hours.mediodia[1] ? "mediodia" : "noche";
}
