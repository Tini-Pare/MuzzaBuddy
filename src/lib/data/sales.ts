import type { Shift } from "@/lib/domain/dates";
import { DEMO_RESTAURANT_ID, getSupabase } from "@/lib/supabase";

export type Product = { id: string; name: string };

export async function loadProducts(): Promise<Product[]> {
  const { data, error } = await getSupabase()
    .from("products")
    .select("id, name")
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .eq("active", true)
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export type ShiftRecord = {
  date: string;
  shift: Shift;
  ordersCount: number;
  temperatureC: number;
  precipitationMm: number;
  isHoliday: boolean;
  holidayName: string | null;
  isBigMatch: boolean;
  weatherSource: "simulated" | "open-meteo";
  sales: { productId: string; units: number }[];
};

/** Guarda (o reemplaza) el turno y sus ventas por sabor. */
export async function saveShift(record: ShiftRecord): Promise<void> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("shift_history")
    .upsert(
      {
        restaurant_id: DEMO_RESTAURANT_ID,
        shift_date: record.date,
        shift: record.shift,
        orders_count: record.ordersCount,
        temperature_c: record.temperatureC,
        precipitation_mm: record.precipitationMm,
        is_holiday: record.isHoliday,
        holiday_name: record.isHoliday ? record.holidayName : null,
        is_big_match: record.isBigMatch,
        weather_source: record.weatherSource,
      },
      { onConflict: "restaurant_id,shift_date,shift" },
    )
    .select("id")
    .single();
  if (error) throw error;

  const rows = record.sales.map((s) => ({ shift_history_id: data.id, product_id: s.productId, units_sold: s.units }));
  const res = await supabase.from("shift_product_sales").upsert(rows, { onConflict: "shift_history_id,product_id" });
  if (res.error) throw res.error;
}

/** Ventas por sabor de un turno ya cerrado, o null si no se cargó. */
export async function loadShiftSales(date: string, shift: Shift): Promise<Record<string, number> | null> {
  const { data, error } = await getSupabase()
    .from("shift_history")
    .select("id, shift_product_sales(units_sold, products(name))")
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .eq("shift_date", date)
    .eq("shift", shift)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const sales = data.shift_product_sales as unknown as { units_sold: number; products: { name: string } | null }[];
  return Object.fromEntries(sales.flatMap((s) => (s.products ? [[s.products.name, s.units_sold]] : [])));
}
