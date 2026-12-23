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

const hourInBuenosAires = (now: Date) =>
  Number(now.toLocaleTimeString("en-GB", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit" }).slice(0, 2));

/** ¿Ese turno todavía no empezó? */
export function notStarted(date: string, shift: Shift, hours: ShiftHours, now = new Date()): boolean {
  const today = todayInBuenosAires(now);
  return date > today || (date === today && hourInBuenosAires(now) < hours[shift][0]);
}

/** ¿Ese turno ya terminó? Solo se fija en los de hoy. */
export function finishedToday(date: string, shift: Shift, hours: ShiftHours, now = new Date()): boolean {
  return date === todayInBuenosAires(now) && hourInBuenosAires(now) >= hours[shift][1];
}

/** Días de `from` a `to` (negativo si `to` es anterior). */
export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** La fecha que cae `days` días después: ("2026-12-30", 2) → "2027-01-01". */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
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

/** "2026-12-25" → "viernes 25/12". */
export function dayLabel(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  return `${dayName(isoDayOfWeek(date))} ${day}/${month}`;
}

/**
 * Para las tools que miran turnos cerrados. "¿Cómo nos fue el domingo?" es el último domingo, pero el
 * modelo a veces manda el próximo: si la fecha es futura, devuelve el mismo día de la semana que ya
 * pasó y una nota para que la respuesta lo aclare.
 */
export function toPastDate(date: string, now = new Date()): { date: string; note?: string } {
  const ahead = daysBetween(todayInBuenosAires(now), date);
  if (ahead <= 0) return { date };
  const last = addDays(date, -7 * Math.ceil(ahead / 7));
  return {
    date: last,
    note: `El ${dayLabel(date)} todavía no pasó: esto es del ${dayLabel(last)}. Decí esa fecha en la respuesta.`,
  };
}

/** Un partido o evento a esa hora cae en el turno mediodía si empieza antes de que ese turno termine. */
export function shiftForHour(hour: number, hours: ShiftHours): Shift {
  return hour < hours.mediodia[1] ? "mediodia" : "noche";
}

/** "sábado" → "sábados"; "jueves" no cambia. */
export function pluralDay(name: string): string {
  return name.endsWith("s") ? name : `${name}s`;
}
