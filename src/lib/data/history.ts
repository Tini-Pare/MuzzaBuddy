import { createCache } from "@/lib/cache";
import type { Shift } from "@/lib/domain/dates";
import { conditionsFrom, type HistoryRow } from "@/lib/domain/demand";
import { DEMO_RESTAURANT_ID, getSupabase } from "@/lib/supabase";

// El historial cambia solo cuando se cierra un turno, así que se guarda
// 10 minutos en memoria. saveShiftSales limpia la caché al guardar.
const cache = createCache<HistoryRow[]>(10 * 60 * 1000);

type Row = {
  shift_date: string;
  shift: Shift;
  temperature_c: number;
  precipitation_mm: number;
  is_holiday: boolean;
  is_big_match: boolean;
  shift_product_sales: { units_sold: number; products: { name: string } | null }[];
};

export function toHistoryRow(row: Row): HistoryRow {
  return {
    date: row.shift_date,
    shift: row.shift,
    conditions: conditionsFrom({
      precipitationMm: Number(row.precipitation_mm),
      temperatureC: Number(row.temperature_c),
      isHoliday: row.is_holiday,
      isBigMatch: row.is_big_match,
    }),
    sales: Object.fromEntries(
      row.shift_product_sales.flatMap((s) => (s.products ? [[s.products.name, s.units_sold]] : [])),
    ),
  };
}

export async function loadHistory(): Promise<HistoryRow[]> {
  const cached = cache.get(DEMO_RESTAURANT_ID);
  if (cached) return cached;
  const { data, error } = await getSupabase()
    .from("shift_history")
    .select(
      "shift_date, shift, temperature_c, precipitation_mm, is_holiday, is_big_match, shift_product_sales(units_sold, products(name))",
    )
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    // Supabase devuelve hasta 1000 filas (un año son ~730): se piden las más
    // nuevas, para que importar ventas viejas no deje afuera las recientes.
    .order("shift_date", { ascending: false })
    .order("shift", { ascending: false })
    .range(0, 999);
  if (error) throw error;
  const rows = (data as unknown as Row[]).map(toHistoryRow).reverse();
  cache.set(DEMO_RESTAURANT_ID, rows);
  return rows;
}

export function clearHistoryCache() {
  cache.clear();
}
