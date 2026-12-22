import { fetchHolidays, NAGER_URL } from "@/lib/clients/nagerDate";
import { describeFailure } from "@/lib/http";
import { DEMO_RESTAURANT } from "@/lib/restaurant";

export type HolidayResult =
  | { ok: true; date: string; isHoliday: boolean; name: string | null; source: string }
  | { ok: false; date: string; reason: string; source: string };

/** ¿Es feriado nacional ese día? Solo cuentan los feriados de todo el país. */
export async function holidayOn(date: string): Promise<HolidayResult> {
  const year = Number(date.slice(0, 4));
  const source = `${NAGER_URL}/${year}/${DEMO_RESTAURANT.countryCode}`;
  const result = await fetchHolidays(year, DEMO_RESTAURANT.countryCode);
  if (!result.ok) return { ok: false, date, reason: describeFailure(result), source };
  const holiday = result.data.find((h) => h.date === date && h.global);
  return { ok: true, date, isHoliday: Boolean(holiday), name: holiday?.localName ?? null, source };
}
