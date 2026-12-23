import type { Shift } from "@/lib/domain/dates";
import { DEMO_RESTAURANT_ID, getSupabase } from "@/lib/supabase";

export type Product = { id: string; name: string };

/** Todos los productos, también los que salieron de la carta: sus ventas pasadas siguen contando. */
export async function loadAllProducts(): Promise<(Product & { active: boolean })[]> {
  const { data, error } = await getSupabase()
    .from("products")
    .select("id, name, active")
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .order("name");
  if (error) throw error;
  return data ?? [];
}

/** Los productos que están en la carta. */
export async function loadProducts(): Promise<Product[]> {
  return (await loadAllProducts()).filter((p) => p.active);
}

/** Pone o saca un producto de la carta, sin tocar su receta ni sus ventas. Devuelve su nombre, o null si no existe. */
export async function setProductActive(id: string, active: boolean): Promise<string | null> {
  const { data, error } = await getSupabase()
    .from("products")
    .update({ active })
    .eq("id", id)
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .select("name")
    .maybeSingle();
  if (error) throw error;
  return data?.name ?? null;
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

function shiftRow(record: ShiftRecord) {
  return {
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
    // Reemplazar un turno también cuenta como cargarlo: sin esto quedaría la fecha de la primera vez.
    created_at: new Date().toISOString(),
  };
}

/** Guarda (o reemplaza) el turno y sus ventas por sabor. */
export async function saveShift(record: ShiftRecord): Promise<void> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("shift_history")
    .upsert(shiftRow(record), { onConflict: "restaurant_id,shift_date,shift" })
    .select("id")
    .single();
  if (error) throw error;

  const rows = record.sales.map((s) => ({ shift_history_id: data.id, product_id: s.productId, units_sold: s.units }));
  const res = await supabase.from("shift_product_sales").upsert(rows, { onConflict: "shift_history_id,product_id" });
  if (res.error) throw res.error;
}

export type StoredShift = { id: string; date: string; shift: Shift; isBigMatch: boolean; productIds: string[] };

/** Los turnos ya cargados entre dos fechas. Hasta un año, para no pasar las 1000 filas que devuelve Supabase. */
export async function loadStoredShifts(from: string, to: string): Promise<StoredShift[]> {
  const { data, error } = await getSupabase()
    .from("shift_history")
    .select("id, shift_date, shift, is_big_match, shift_product_sales(product_id)")
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .gte("shift_date", from)
    .lte("shift_date", to);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    date: r.shift_date,
    shift: r.shift,
    isBigMatch: r.is_big_match,
    productIds: r.shift_product_sales.map((s) => s.product_id),
  }));
}

/**
 * Guarda muchos turnos en dos pasos: los turnos y después sus ventas. Si falla
 * el segundo, borra los turnos nuevos (los que no están en `storedIds`): uno sin
 * ventas contaría como un día en que no se vendió nada.
 */
export async function saveShifts(records: ShiftRecord[], storedIds: Set<string>): Promise<void> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("shift_history")
    .upsert(records.map(shiftRow), { onConflict: "restaurant_id,shift_date,shift" })
    .select("id, shift_date, shift");
  if (error) throw error;

  const ids = new Map(data.map((r) => [`${r.shift_date} ${r.shift}`, r.id as string]));
  const rows = records.flatMap((r) =>
    r.sales.map((s) => ({
      shift_history_id: ids.get(`${r.date} ${r.shift}`),
      product_id: s.productId,
      units_sold: s.units,
    })),
  );
  const res = await supabase.from("shift_product_sales").upsert(rows, { onConflict: "shift_history_id,product_id" });
  if (res.error) {
    const created = [...ids.values()].filter((id) => !storedIds.has(id));
    // De a 100, porque los ids viajan en la URL.
    for (let i = 0; i < created.length; i += 100) {
      await supabase
        .from("shift_history")
        .delete()
        .in("id", created.slice(i, i + 100));
    }
    throw res.error;
  }
}

export type LastSales = {
  /** El turno más nuevo que tiene ventas. */
  date: string;
  shift: Shift;
  /** Cuándo se cargó o reemplazó un turno por última vez, sea cual sea. */
  loadedAt: string;
};

/** Hasta dónde llegan las ventas y cuándo se cargaron, o null si no hay ninguna. */
export async function loadLastSales(): Promise<LastSales | null> {
  const shifts = () =>
    getSupabase()
      .from("shift_history")
      .select("shift_date, shift, created_at")
      .eq("restaurant_id", DEMO_RESTAURANT_ID)
      .limit(1);
  const [newest, latest] = await Promise.all([
    // "noche" va después de "mediodia" también en orden alfabético.
    shifts().order("shift_date", { ascending: false }).order("shift", { ascending: false }).maybeSingle(),
    shifts().order("created_at", { ascending: false }).maybeSingle(),
  ]);
  if (newest.error) throw newest.error;
  if (latest.error) throw latest.error;
  if (!newest.data || !latest.data) return null;
  return { date: newest.data.shift_date, shift: newest.data.shift, loadedAt: latest.data.created_at };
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
