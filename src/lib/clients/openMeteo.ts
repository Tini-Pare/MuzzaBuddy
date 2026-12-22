import { z } from "zod";
import { fetchJson } from "@/lib/http";

// Open-Meteo puede devolver null en horas sin dato.
const ForecastResponse = z.object({
  hourly: z.object({
    time: z.array(z.string()),
    temperature_2m: z.array(z.number().nullable()),
    precipitation: z.array(z.number().nullable()),
  }),
});

export const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";

/** Pronóstico por hora de un día (sirve también para los últimos ~90 días). */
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
