import type { RestaurantSettings } from "@/lib/domain/restaurant";
import { DEMO_RESTAURANT_ID, getSupabase } from "@/lib/supabase";

// Sin caché: en Vercel cada instancia tendría la suya y, después de cambiar los
// datos, algunas seguirían prediciendo con el horario o la ubicación de antes.

/** Ubicación y horarios del local. Lanza si falla la base. */
export async function loadRestaurant(): Promise<RestaurantSettings> {
  const { data, error } = await getSupabase()
    .from("restaurants")
    .select("address, lat, lon, mediodia_from, mediodia_to, noche_from, noche_to")
    .eq("id", DEMO_RESTAURANT_ID)
    .single();
  if (error) throw error;
  return {
    address: data.address ?? "",
    lat: data.lat,
    lon: data.lon,
    hours: { mediodia: [data.mediodia_from, data.mediodia_to], noche: [data.noche_from, data.noche_to] },
  };
}

export async function saveRestaurant({ address, lat, lon, hours }: RestaurantSettings): Promise<void> {
  const { error } = await getSupabase()
    .from("restaurants")
    .update({
      address,
      lat,
      lon,
      mediodia_from: hours.mediodia[0],
      mediodia_to: hours.mediodia[1],
      noche_from: hours.noche[0],
      noche_to: hours.noche[1],
    })
    .eq("id", DEMO_RESTAURANT_ID);
  if (error) throw error;
}
