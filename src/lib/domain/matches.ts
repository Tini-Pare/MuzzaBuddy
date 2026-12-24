import { shiftForHour, type Shift, type ShiftHours } from "./dates";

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

// Rondas con "final" en el nombre que no son la final: "Semifinal", "Quarter-finals", "Octavos de final", "1/8 de final".
const EARLIER_ROUND = /(semi|quarter|avos de|cuartos de|\d\/\d+( de)?)[\s-]*final/gi;
const isFinal = (competition: string) => has(competition.replace(EARLIER_ROUND, ""), "final");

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
  if (isFinal(m.competition)) return "alta";
  if (plays("Boca Juniors") || plays("River Plate")) return "media";
  return null;
}

export function buildMatch(
  input: { kickoffLocal: string; home: string; away: string; competition: string; source: string },
  hours: ShiftHours,
): Match | null {
  const importance = classifyMatch(input);
  if (!importance) return null;
  return { ...input, importance, shift: shiftForHour(Number(input.kickoffLocal.slice(11, 13)), hours) };
}
