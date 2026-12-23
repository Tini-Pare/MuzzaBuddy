import { dayLabel, daysBetween } from "@/lib/domain/dates";

// Formato de las tarjetas, sin React, para poder testearlo.

const nf = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

export function formatNumber(n: number): string {
  return nf.format(n);
}

export function shiftName(shift: string): string {
  return shift === "mediodia" ? "mediodía" : shift;
}

/** Un valor por turno en una línea: "mediodía 39 · noche 228". */
export function byShift<T extends { shift: string }>(shifts: T[], value: (s: T) => number | string): string {
  return shifts.map((s) => `${shiftName(s.shift)} ${value(s)}`).join(" · ");
}

/** "2026-12-25", "noche" → "Viernes 25/12, noche". */
export function shiftLabel(date: string, shift?: string | string[]): string {
  const label = capitalize(dayLabel(date));
  const shifts = (Array.isArray(shift) ? shift : shift ? [shift] : []).map(shiftName);
  return shifts.length ? `${label}, ${shifts.join(" y ")}` : label;
}

type DayShifts = { date: string; shifts: string[] };

/** Los turnos si son los mismos todos los días; si cambian, null y se muestran en cada día. */
export function commonShifts(days: DayShifts[]): string[] | null {
  return days.every((d) => d.shifts.join() === days[0].shifts.join()) ? days[0].shifts : null;
}

/** "Miércoles 23/12 al viernes 25/12, noche" si son días seguidos; si no, los nombra uno por uno. */
export function daysLabel(days: DayShifts[]): string {
  const dates = days.map((d) => d.date);
  const last = dates[dates.length - 1];
  const inARow = days.length > 2 && daysBetween(dates[0], last) === days.length - 1;
  const label = capitalize(inARow ? `${dayLabel(dates[0])} al ${dayLabel(last)}` : listText(dates.map(dayLabel)));
  const shifts = commonShifts(days);
  return shifts ? `${label}, ${shifts.map(shiftName).join(" y ")}` : label;
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** ["enero", "marzo", "abril"] → "enero, marzo y abril". */
export function listText(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

/** Período y filtros de una consulta al historial: "5/1 al 20/12/2026, viernes, noche". */
export function periodLabel(period: { from: string; to: string }, dayName = "todos", shift = "todos"): string {
  const [from, to] = [period.from, period.to].map((date) => {
    const [year, month, day] = date.split("-").map(Number);
    return { year, text: `${day}/${month}` };
  });
  const end = `${to.text}/${to.year}`;
  const start = from.year === to.year ? from.text : `${from.text}/${from.year}`;
  const dates = period.from === period.to ? end : `${start} al ${end}`;
  return [dates, dayName, shift === "mediodia" ? "mediodía" : shift].filter((part) => part !== "todos").join(", ");
}

export function formatQty(qty: number, unit: string): string {
  return unit === "unidad" ? `${formatNumber(Math.ceil(qty - 1e-9))} u.` : `${formatNumber(qty)} ${unit}`;
}

/** "bolsa de 25 kg" con 2 packs → "2 bolsas de 25 kg". */
export function packsLabel(packs: number, packLabel: string): string {
  if (packs === 1) return `1 ${packLabel}`;
  const [noun, ...rest] = packLabel.split(" ");
  const plural = /[aeiou]$/.test(noun) ? `${noun}s` : `${noun}es`;
  return [String(packs), plural, ...rest].join(" ");
}

export function buyLabel(item: {
  toBuy: number;
  unit: string;
  packs: number | null;
  packLabel: string | null;
}): string {
  return item.packs && item.packLabel ? packsLabel(item.packs, item.packLabel) : formatQty(item.toBuy, item.unit);
}

export const CONDITION_TEXT: Record<string, string> = {
  rain: "Lluvia",
  cold: "Frío",
  holiday: "Feriado",
  bigMatch: "Partido importante",
};

/** "×1,25" o "−8 %" para mostrar un factor. */
export function factorText(f: number): string {
  const pct = Math.round((f - 1) * 100);
  return pct === 0 ? "sin cambio" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)} %`;
}

/** Nombre corto para mostrar una fuente: el dominio, o el texto tal cual. */
export function sourceLabel(source: string): { label: string; href: string | null } {
  try {
    const url = new URL(source);
    return { label: url.hostname.replace(/^(www|api)\./, ""), href: `${url.protocol}//${url.hostname}` };
  } catch {
    // Los mensajes guardados antes traían el nombre de la base entre paréntesis.
    return { label: source.replace(/ \(Supabase\)$/, ""), href: null };
  }
}

/** Fuentes para mostrar, una por sitio: la misma API consultada para tres fechas son tres URL, pero una sola fuente. */
export function sourceLinks(sources: string[]): { label: string; href: string | null; source: string }[] {
  const byLabel = new Map(sources.map((source) => [sourceLabel(source).label, { ...sourceLabel(source), source }]));
  return [...byLabel.values()];
}
