import { FOLLOWED_TEAMS, fetchNextEvents, THESPORTSDB_URL } from "@/lib/clients/theSportsDb";
import { loadStoredMatches } from "@/lib/data/matchStore";
import type { Shift } from "@/lib/domain/dates";
import { buildMatch, dedupeMatches, utcToBuenosAires, type Match } from "@/lib/domain/matches";
import { describeFailure } from "@/lib/http";

export type MatchesResult =
  | {
      ok: true;
      date: string;
      matches: Match[];
      bigMatch: Record<Shift, boolean>;
      warnings: string[];
      sources: string[];
    }
  | { ok: false; date: string; reason: string; sources: string[] };

/**
 * Partidos de un día juntando dos fuentes:
 *   - TheSportsDB: próximos partidos de la Selección, Boca y River.
 *   - La tabla football_matches, donde el encargado carga lo que la API no trae.
 * Si una fuente falla se sigue con la otra y se avisa.
 */
export async function matchesOn(date: string): Promise<MatchesResult> {
  const warnings: string[] = [];
  const sources: string[] = [];
  const found: Match[] = [];

  const [apiResults, stored] = await Promise.all([
    Promise.all(FOLLOWED_TEAMS.map(async (team) => ({ team, result: await fetchNextEvents(team.id) }))),
    loadStoredMatches(date).then(
      (matches) => ({ ok: true as const, matches }),
      () => ({ ok: false as const }),
    ),
  ]);

  let apiOk = 0;
  for (const { team, result } of apiResults) {
    if (!result.ok) {
      warnings.push(`No pude consultar los partidos de ${team.name} en TheSportsDB: ${describeFailure(result)}.`);
      continue;
    }
    apiOk++;
    for (const e of result.data) {
      if (!e.strTimestamp) continue;
      const kickoffLocal = utcToBuenosAires(e.strTimestamp);
      if (kickoffLocal.slice(0, 10) !== date) continue;
      const match = buildMatch({ kickoffLocal, home: e.strHomeTeam, away: e.strAwayTeam, competition: e.strLeague, source: THESPORTSDB_URL });
      if (match) found.push(match);
    }
  }
  if (apiOk > 0) sources.push(THESPORTSDB_URL);

  if (stored.ok) {
    found.push(...stored.matches);
    sources.push("tabla football_matches");
  } else {
    warnings.push("No pude leer los partidos cargados a mano en la base.");
  }

  if (apiOk === 0 && !stored.ok) {
    return { ok: false, date, reason: "no pude consultar ninguna fuente de partidos", sources: [THESPORTSDB_URL] };
  }

  const matches = dedupeMatches(found);
  const bigMatch = {
    mediodia: matches.some((m) => m.shift === "mediodia" && m.importance === "alta"),
    noche: matches.some((m) => m.shift === "noche" && m.importance === "alta"),
  };
  // TheSportsDB gratis solo trae los próximos partidos de cada equipo.
  if (matches.length === 0) warnings.push("TheSportsDB gratis solo trae los próximos 5 partidos de cada equipo; si falta uno, cargalo a mano.");
  return { ok: true, date, matches, bigMatch, warnings, sources };
}
