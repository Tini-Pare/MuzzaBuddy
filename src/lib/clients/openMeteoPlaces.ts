import { z } from "zod";
import { normalize } from "@/lib/domain/names";
import { fetchJson, type FetchFailure } from "@/lib/http";

// Buscador de lugares de Open-Meteo: pasa "Caballito" a coordenadas, sin key.
const PLACES_URL = "https://geocoding-api.open-meteo.com/v1/search";

// Sin resultados, la API no manda `results`.
const PlacesResponse = z.object({
  results: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        feature_code: z.string().optional(),
        admin1: z.string().optional(), // provincia
        admin2: z.string().optional(), // departamento, partido o comuna
      }),
    )
    .default([]),
});

/** Cómo le dicen a la ciudad: la API la conoce solo como "Buenos Aires". */
const CAPITAL = [
  "caba",
  "c a b a",
  "capital",
  "capital federal",
  "ciudad de buenos aires",
  "ciudad autonoma de buenos aires",
];

/** `address` es lo que se guarda; `detail` distingue dos lugares con el mismo nombre. */
export type Place = { id: number; address: string; detail: string; lat: number; lon: number };

const shortProvince = (name: string) =>
  name === "Ciudad Autónoma de Buenos Aires" ? "CABA" : name.replace(/^Provincia del? /, "");

/** Barrios y localidades de Argentina con ese nombre. La API busca solo por nombre: de "Palermo, CABA" se usa "Palermo". */
export async function searchPlaces(text: string): Promise<{ ok: true; places: Place[] } | FetchFailure> {
  const name = text.split(",")[0].trim();
  const params = new URLSearchParams({
    name: CAPITAL.includes(normalize(name)) ? "Buenos Aires" : name,
    count: "10",
    language: "es",
    countryCode: "AR",
  });
  const result = await fetchJson(
    `${PLACES_URL}?${params}`,
    PlacesResponse as z.ZodType<z.output<typeof PlacesResponse>>,
  );
  if (!result.ok) return result;
  const places = result.data.results
    // PPL* son lugares poblados: deja afuera aeropuertos, estaciones y ríos.
    .filter((p) => p.feature_code?.startsWith("PPL"))
    .map((p) => ({
      id: p.id,
      address: [p.name, p.admin1 && shortProvince(p.admin1)].filter(Boolean).join(", "),
      detail: p.admin2 ?? "",
      lat: p.latitude,
      lon: p.longitude,
    }));
  return { ok: true, places };
}
