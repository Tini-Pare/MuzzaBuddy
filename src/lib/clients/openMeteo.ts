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

/** Clima registrado, sin el límite de ~90 días del pronóstico. Le faltan los últimos días. */
export const OPEN_METEO_ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive";

/** Pronóstico por hora de un día (sirve también para los últimos ~90 días). */
export function fetchHourlyForecast(lat: number, lon: number, date: string) {
  const key = `${lat},${lon},${date}`;
  const running = inFlight.get(key);
  if (running) return running;
  const request = fetchHourlyRange(OPEN_METEO_URL, lat, lon, date, date).finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

// El mediodía y la noche de un día se predicen a la vez y usan el mismo pronóstico:
// comparten el pedido en curso, para no gastar el límite de uso de la API.
const inFlight = new Map<string, ReturnType<typeof fetchHourlyRange>>();

/** Clima por hora de todos los días entre dos fechas, en un solo pedido. */
export function fetchHourlyRange(url: string, lat: number, lon: number, from: string, to: string) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: "temperature_2m,precipitation",
    timezone: "America/Argentina/Buenos_Aires",
    start_date: from,
    end_date: to,
  });
  return fetchJson(`${url}?${params}`, ForecastResponse);
}
