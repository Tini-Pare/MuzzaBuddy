import { shiftForHour, type Shift } from "./dates";

export type Importance = "alta" | "media";

export type Match = {
  kickoffLocal: string; // "YYYY-MM-DDTHH:mm" en hora de Buenos Aires
  home: string;
  away: string;
  competition: string;
  importance: Importance;
  shift: Shift;
  source: string;
};

const has = (text: string, word: string) => text.toLowerCase().includes(word.toLowerCase());

/**
 * Regla de negocio, no del modelo: un partido es de importancia alta si juega
 * la Selección, si es un Superclásico o si es una final. Cualquier otro partido
 * de Boca o River es de importancia media. Solo los de importancia alta cuentan
 * como "partido importante" para la predicción.
 */
export function classifyMatch(m: { home: string; away: string; competition: string }): Importance | null {
  const teams = [m.home, m.away];
  const plays = (team: string) => teams.some((t) => has(t, team));
  if (plays("Argentina")) return "alta";
  if (plays("Boca Juniors") && plays("River Plate")) return "alta";
  if (has(m.competition, "final")) return "alta";
  if (plays("Boca Juniors") || plays("River Plate")) return "media";
  return null;
}

/** Pasa un timestamp UTC ("2026-12-20T22:30:00") a hora de Buenos Aires (UTC-3, sin horario de verano). */
export function utcToBuenosAires(timestampUtc: string): string {
  const ms = Date.parse(`${timestampUtc.slice(0, 19)}Z`) - 3 * 60 * 60 * 1000;
  return new Date(ms).toISOString().slice(0, 16);
}

export function buildMatch(input: { kickoffLocal: string; home: string; away: string; competition: string; source: string }): Match | null {
  const importance = classifyMatch(input);
  if (!importance) return null;
  return { ...input, importance, shift: shiftForHour(Number(input.kickoffLocal.slice(11, 13))) };
}

/** Une partidos de varias fuentes sin repetir el mismo partido. */
export function dedupeMatches(matches: Match[]): Match[] {
  const seen = new Map<string, Match>();
  for (const m of matches) {
    const key = `${m.kickoffLocal.slice(0, 10)}|${[m.home, m.away].sort().join("|").toLowerCase()}`;
    if (!seen.has(key)) seen.set(key, m);
  }
  return [...seen.values()].sort((a, b) => a.kickoffLocal.localeCompare(b.kickoffLocal));
}
