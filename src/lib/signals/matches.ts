import { fetchMatchesOn, footballDataKey, FOOTBALLDATA_URL } from "@/lib/clients/footballData";
import type { Shift } from "@/lib/domain/dates";
import { buildMatch, type Match } from "@/lib/domain/matches";
import { describeFailure } from "@/lib/http";

export type MatchesResult =
  | { ok: true; date: string; matches: Match[]; bigMatch: Record<Shift, boolean>; source: string }
  | { ok: false; date: string; reason: string; source: string };

/** Pasa segundos Unix (UTC) a "YYYY-MM-DDTHH:mm" en hora de Buenos Aires (UTC-3). */
export function unixToBuenosAires(seconds: number): string {
  return new Date((seconds - 3 * 3600) * 1000).toISOString().slice(0, 16);
}

/** Partidos de un día según footballdata.io, filtrados por la regla de importancia. */
export async function matchesOn(date: string): Promise<MatchesResult> {
  const source = `${FOOTBALLDATA_URL}/matches/date/${date}`;
  const key = footballDataKey();
  if (!key) return { ok: false, date, reason: "falta configurar FOOTBALLDATA_API_KEY", source };

  const result = await fetchMatchesOn(date, key);
  if (!result.ok) {
    const reason =
      result.reason === "http_error" && (result.status === 401 || result.status === 403)
        ? "footballdata.io rechazó la clave"
        : describeFailure(result);
    return { ok: false, date, reason, source };
  }

  const matches = result.data.flatMap((m) => {
    // Sin hora no se puede saber el turno: se asume la noche, que es cuando se juegan la mayoría.
    const kickoffLocal = m.date_unix ? unixToBuenosAires(m.date_unix) : `${m.match_date}T21:00`;
    if (kickoffLocal.slice(0, 10) !== date) return [];
    const match = buildMatch({
      kickoffLocal,
      home: m.home_team.team_name,
      away: m.away_team.team_name,
      competition: m.league.competition_name || m.league.name,
      source: FOOTBALLDATA_URL,
    });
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
