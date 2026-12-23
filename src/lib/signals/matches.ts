import { fetchMatchesOn, footballDataKey, FOOTBALLDATA_URL } from "@/lib/clients/footballData";
import { loadRestaurant } from "@/lib/data/restaurant";
import type { Shift, ShiftHours } from "@/lib/domain/dates";
import { buildMatch, type Match } from "@/lib/domain/matches";
import { describeFailure, type FetchFailure } from "@/lib/http";

export type MatchesResult =
  | { ok: true; date: string; matches: Match[]; bigMatch: Record<Shift, boolean>; source: string }
  | { ok: false; date: string; reason: string; source: string };

/** Pasa segundos Unix (UTC) a "YYYY-MM-DDTHH:mm" en hora de Buenos Aires (UTC-3). */
export function unixToBuenosAires(seconds: number): string {
  return new Date((seconds - 3 * 3600) * 1000).toISOString().slice(0, 16);
}

function failureReason(failure: FetchFailure): string {
  const rejected = failure.reason === "http_error" && (failure.status === 401 || failure.status === 403);
  return rejected ? "footballdata.io rechazó la clave" : describeFailure(failure);
}

/** El día siguiente a una fecha "YYYY-MM-DD". */
function nextDay(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 24 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Partidos de un día según footballdata.io, filtrados por la regla de importancia. */
export async function matchesOn(date: string): Promise<MatchesResult> {
  const source = `${FOOTBALLDATA_URL}/matches/date/${date}`;
  const key = footballDataKey();
  if (!key) return { ok: false, date, reason: "falta configurar FOOTBALLDATA_API_KEY", source };

  let hours: ShiftHours;
  try {
    ({ hours } = await loadRestaurant());
  } catch {
    return { ok: false, date, reason: "no pude leer los horarios del local", source };
  }

  // La API agrupa por día UTC: lo que se juega acá desde las 21:00 figura en el día siguiente.
  const [sameDay, following] = await Promise.all([fetchMatchesOn(date, key), fetchMatchesOn(nextDay(date), key)]);
  // Con un solo día faltarían partidos sin que se note, así que si falla uno se avisa.
  if (!sameDay.ok) return { ok: false, date, reason: failureReason(sameDay), source };
  if (!following.ok) return { ok: false, date, reason: failureReason(following), source };

  const matches = [...sameDay.data, ...following.data].flatMap((m) => {
    // Sin hora no se puede saber el turno: se asume la noche, que es cuando se juegan la mayoría.
    const kickoffLocal = m.date_unix ? unixToBuenosAires(m.date_unix) : `${m.match_date.slice(0, 10)}T21:00`;
    if (kickoffLocal.slice(0, 10) !== date) return [];
    const match = buildMatch(
      {
        kickoffLocal,
        home: m.home_team.team_name,
        away: m.away_team.team_name,
        competition: m.league.competition_name || m.league.name,
        source: FOOTBALLDATA_URL,
      },
      hours,
    );
    return match ? [match] : [];
  });
  matches.sort((a, b) => a.kickoffLocal.localeCompare(b.kickoffLocal));

  return {
    ok: true,
    date,
    matches,
    bigMatch: {
      mediodia: matches.some((m) => m.shift === "mediodia" && m.importance === "alta"),
      noche: matches.some((m) => m.shift === "noche" && m.importance === "alta"),
    },
    source,
  };
}
