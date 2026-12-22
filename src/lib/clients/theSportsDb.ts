import { z } from "zod";
import { createCache } from "@/lib/cache";
import { fetchJson, type FetchResult } from "@/lib/http";

// TheSportsDB con la clave pública de prueba ("123"): no pide registro, pero
// devuelve poco. Por eso se consultan los próximos partidos de cada equipo que
// mueve la demanda en vez de todos los partidos del día.
export const THESPORTSDB_URL = "https://www.thesportsdb.com/api/v1/json/123";

/** Equipos que siguen los clientes del local. */
export const FOLLOWED_TEAMS = [
  { id: "134509", name: "Argentina" },
  { id: "135156", name: "Boca Juniors" },
  { id: "135171", name: "River Plate" },
] as const;

const Event = z.object({
  idEvent: z.string(),
  strTimestamp: z.string().nullable(), // UTC, sin zona: "2027-02-17T21:00:00"
  strHomeTeam: z.string(),
  strAwayTeam: z.string(),
  strLeague: z.string(),
  strEvent: z.string(),
});
const EventsResponse = z.object({ events: z.array(Event).nullable() });
export type SportsEvent = z.infer<typeof Event>;

const cache = createCache<SportsEvent[]>(60 * 60 * 1000);

export async function fetchNextEvents(teamId: string): Promise<FetchResult<SportsEvent[]>> {
  const cached = cache.get(teamId);
  if (cached) return { ok: true, data: cached };
  const result = await fetchJson(`${THESPORTSDB_URL}/eventsnext.php?id=${teamId}`, EventsResponse);
  if (!result.ok) return result;
  const events = result.data.events ?? [];
  cache.set(teamId, events);
  return { ok: true, data: events };
}

export function clearSportsCache() {
  cache.clear();
}
