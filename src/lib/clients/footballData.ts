import { z } from "zod";
import { createCache } from "@/lib/cache";
import { fetchJson, type FetchResult } from "@/lib/http";

// footballdata.io: pide una clave (header Authorization: Bearer) y el plan
// gratis da 1.000 consultas por mes. Se consulta un día completo por vez y se
// guarda en caché una hora, así una conversación no gasta de más.
export const FOOTBALLDATA_URL = "https://footballdata.io/api/v1";

const Team = z.object({ team_name: z.string() });
const Match = z.object({
  match_id: z.union([z.number(), z.string()]),
  match_date: z.string(), // "YYYY-MM-DD HH:mm:ss", en UTC
  date_unix: z.number().nullable().optional(), // segundos desde 1970, en UTC
  status: z.string().optional(),
  league: z.object({ name: z.string(), competition_name: z.string().nullable().optional() }),
  home_team: Team,
  away_team: Team,
});
const MatchesResponse = z.object({ data: z.object({ matches: z.array(Match) }) });
export type FootballMatch = z.infer<typeof Match>;

const cache = createCache<FootballMatch[]>(60 * 60 * 1000);

export function footballDataKey(): string | undefined {
  return process.env.FOOTBALLDATA_API_KEY || undefined;
}

/** Partidos de un día en UTC, que es como los agrupa la API (no es el día de Buenos Aires). */
export async function fetchMatchesOn(date: string, apiKey: string): Promise<FetchResult<FootballMatch[]>> {
  const cached = cache.get(date);
  if (cached) return { ok: true, data: cached };
  const result = await fetchJson(`${FOOTBALLDATA_URL}/matches/date/${date}?limit=100`, MatchesResponse, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!result.ok) return result;
  cache.set(date, result.data.data.matches);
  return { ok: true, data: result.data.data.matches };
}

export function clearFootballCache() {
  cache.clear();
}
