import { z } from "zod";
import { fetchJson } from "@/lib/http";

const ForecastResponse = z.object({
  hourly: z.object({
    time: z.array(z.string()),
    temperature_2m: z.array(z.number()),
    precipitation: z.array(z.number()),
  }),
});

export const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";

export function fetchHourlyForecast(lat: number, lon: number, date: string) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: "temperature_2m,precipitation",
    timezone: "America/Argentina/Buenos_Aires",
    start_date: date,
    end_date: date,
  });
  return fetchJson(`${OPEN_METEO_URL}?${params}`, ForecastResponse);
}
