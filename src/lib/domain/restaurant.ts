import { z } from "zod";
import type { ShiftHours } from "./dates";

// Lo que se configura en la página "Administrador". Lo usan el formulario y el servidor.

const hour = z.number().int().min(0).max(24);

/** Qué está mal en los horarios, o null si sirven. */
export function hoursProblem(hours: ShiftHours): string | null {
  const { mediodia, noche } = hours;
  if (mediodia[0] >= mediodia[1]) return "El mediodía tiene que terminar después de empezar.";
  if (noche[0] >= noche[1]) return "La noche tiene que terminar después de empezar.";
  if (mediodia[1] > noche[0]) return "La noche no puede empezar antes de que termine el mediodía.";
  return null;
}

export const RestaurantSettings = z.object({
  address: z.string().trim().min(1).max(120),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  hours: z.object({ mediodia: z.tuple([hour, hour]), noche: z.tuple([hour, hour]) }),
});
export type RestaurantSettings = z.infer<typeof RestaurantSettings>;
