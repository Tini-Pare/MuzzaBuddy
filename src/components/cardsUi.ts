import { dayLabel, daysBetween } from "@/lib/domain/dates";
import { CONDITION_LABELS, CONDITIONS } from "@/lib/domain/demand";
import type { ForecastOutcome } from "@/lib/forecast";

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

/** Una suba menor a esto (pizzas y proporción) es ruido: 30 contra 29 no dice nada. */
const MIN_RISE = 3;
const MIN_RISE_RATIO = 0.1;

type Flavor = { product: string; base: number; predicted: number };

/** El sabor a destacar: el que más sube en proporción a un turno normal; si ninguno sube de verdad, el más pedido. */
export function starProduct<T extends Flavor>(products: T[]): { star: T; label: string } | null {
  if (products.length === 0) return null;
  const rising = products.filter((p) => {
    const extra = p.predicted - p.base;
    return p.base > 0 && extra >= MIN_RISE && extra >= p.base * MIN_RISE_RATIO;
  });
  if (rising.length === 0)
    return { star: products.reduce((a, b) => (b.predicted > a.predicted ? b : a)), label: "la más pedida" };
  const star = rising.reduce((a, b) => (b.predicted / b.base > a.predicted / a.base ? b : a));
  // Se aclara que es en porcentaje: en unidades puede subir más otro sabor.
  return { star, label: `la que más sube en porcentaje (${factorText(star.predicted / star.base)})` };
}

/** Un factor como porcentaje: 1,25 es "+25 %" y 0,92 es "−8 %". */
export function factorText(f: number): string {
  const pct = Math.round((f - 1) * 100);
  return pct === 0 ? "sin cambio" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)} %`;
}

type ShiftForecast = Pick<Extract<ForecastOutcome, { ok: true }>, "signals" | "conditions" | "products"> & {
  /** Las conversaciones viejas no lo traen. */
  scenario?: Extract<ForecastOutcome, { ok: true }>["scenario"];
};

/**
 * Qué se tuvo en cuenta en un turno y cuánto movió cada condición. En un escenario ("¿y si
 * llueve?"), lo supuesto reemplaza al dato real: mostrar los dos ("0 mm" y "con lluvia") confunde.
 */
export function reasonLines({ signals, conditions, products, scenario = {} }: ShiftForecast): string[] {
  const { weather, holiday, matches } = signals;
  const real = (c: (typeof CONDITIONS)[number]) => scenario[c] === undefined;
  const lines: string[] = [];

  if (weather.ok) {
    const parts = [
      ...(real("cold") ? [`${formatNumber(weather.temperatureC)} °C`] : []),
      ...(real("rain") ? [`${formatNumber(weather.precipitationMm)} mm de lluvia`] : []),
    ];
    if (parts.length) lines.push(`Clima: ${parts.join(" y ")}`);
  } else if (real("cold") || real("rain")) lines.push(`Clima: sin datos (${weather.reason})`);

  if (real("holiday")) {
    if (!holiday.ok) lines.push(`Feriados: sin datos (${holiday.reason})`);
    else lines.push(holiday.isHoliday ? `Feriado: ${holiday.name}` : "No es feriado");
  }

  if (real("bigMatch")) {
    if (!matches.ok) lines.push(`Partidos: sin datos (${matches.reason})`);
    else if (matches.matches.length === 0) lines.push("No hay partidos importantes");
    else
      for (const m of matches.matches)
        lines.push(
          `Partido: ${m.home} vs ${m.away}, ${m.kickoffLocal.slice(11)} h (${m.competition}, importancia ${m.importance})`,
        );
  }

  for (const c of CONDITIONS) {
    const name = real(c) ? CONDITION_TEXT[c] : `${conditions[c] ? "Con" : "Sin"} ${CONDITION_LABELS[c]} (supuesto)`;
    const factors = conditions[c] ? products.flatMap((p) => p.factors[c] ?? []) : [];
    if (factors.length > 0)
      lines.push(`${name}: ${factorText(factors.reduce((a, b) => a + b, 0) / factors.length)} en promedio`);
    else if (!real(c)) lines.push(name);
  }
  return lines;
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
