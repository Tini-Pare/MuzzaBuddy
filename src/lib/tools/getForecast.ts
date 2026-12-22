import { tool } from "ai";
import { z } from "zod";
import { fetchHourlyForecast, OPEN_METEO_URL } from "@/lib/clients/openMeteo";

// Coordenadas del local demo (Palermo), las mismas del seed. En HU-06 salen de la tabla restaurants.
const LOCATION = { lat: -34.5885, lon: -58.4306 };

const SHIFT_HOURS = { mediodia: [11, 15], noche: [19, 23] } as const;

export const getForecast = tool({
  description:
    "Pronóstico del clima para un turno del local: temperatura promedio y lluvia total. " +
    "Usala cuando el usuario pregunte por la demanda o la planificación de un día concreto. " +
    "No sirve para fechas a más de 16 días.",
  inputSchema: z.object({
    date: z.iso.date().describe("Fecha del turno, formato YYYY-MM-DD"),
    shift: z.enum(["mediodia", "noche"]),
  }),
  execute: async ({ date, shift }) => {
    const result = await fetchHourlyForecast(LOCATION.lat, LOCATION.lon, date);
    if (!result.ok) {
      // No tiramos error: devolvemos el motivo para que el modelo se lo explique al usuario.
      return { ok: false as const, reason: result.reason, source: OPEN_METEO_URL };
    }

    const [from, to] = SHIFT_HOURS[shift];
    const { time, temperature_2m, precipitation } = result.data.hourly;
    const idx = time
      .map((t, i) => ({ hour: Number(t.slice(11, 13)), i }))
      .filter(({ hour }) => hour >= from && hour < to)
      .map(({ i }) => i);

    const avgTemp = idx.reduce((s, i) => s + temperature_2m[i], 0) / idx.length;
    const rainMm = idx.reduce((s, i) => s + precipitation[i], 0);

    return {
      ok: true as const,
      date,
      shift,
      temperatureC: Math.round(avgTemp * 10) / 10,
      precipitationMm: Math.round(rainMm * 10) / 10,
      source: OPEN_METEO_URL,
    };
  },
});
