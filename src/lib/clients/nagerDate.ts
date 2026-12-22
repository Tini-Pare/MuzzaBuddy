import { z } from "zod";
import { createCache } from "@/lib/cache";
import { fetchJson, type FetchResult } from "@/lib/http";

const Holiday = z.object({
  date: z.iso.date(),
  localName: z.string(),
  name: z.string(),
  global: z.boolean(),
  types: z.array(z.string()),
});
const HolidaysResponse = z.array(Holiday);
export type Holiday = z.infer<typeof Holiday>;

export const NAGER_URL = "https://date.nager.at/api/v3/PublicHolidays";

// Los feriados de un año no cambian: se guardan 12 horas por año y país.
const cache = createCache<Holiday[]>(12 * 60 * 60 * 1000);

export async function fetchHolidays(year: number, countryCode: string): Promise<FetchResult<Holiday[]>> {
  const key = `${year}-${countryCode}`;
  const cached = cache.get(key);
  if (cached) return { ok: true, data: cached };
  const result = await fetchJson(`${NAGER_URL}/${year}/${countryCode}`, HolidaysResponse);
  if (result.ok) cache.set(key, result.data);
  return result;
}

export function clearHolidayCache() {
  cache.clear();
}
