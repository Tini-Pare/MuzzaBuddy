import { buildMatch, utcToBuenosAires, type Match } from "@/lib/domain/matches";
import { DEMO_RESTAURANT } from "@/lib/restaurant";
import { getSupabase } from "@/lib/supabase";

/** Partidos cargados a mano en la tabla football_matches para un día (hora de Buenos Aires). */
export async function loadStoredMatches(date: string): Promise<Match[]> {
  // El día local va de 00:00 a 24:00 en UTC-3.
  const from = `${date}T03:00:00Z`;
  const to = new Date(Date.parse(from) + 86_400_000).toISOString();
  const { data, error } = await getSupabase()
    .from("football_matches")
    .select("kickoff_at, home_team, away_team, competition, importance")
    .gte("kickoff_at", from)
    .lt("kickoff_at", to);
  if (error) throw error;
  return (data ?? []).flatMap((row) => {
    const match = buildMatch({
      kickoffLocal: utcToBuenosAires(new Date(row.kickoff_at).toISOString()),
      home: row.home_team,
      away: row.away_team,
      competition: row.competition,
      source: `tabla football_matches de ${DEMO_RESTAURANT.name}`,
    });
    // Si el encargado lo cargó a mano, respetamos la importancia que eligió.
    return match ? [{ ...match, importance: row.importance }] : [];
  });
}
