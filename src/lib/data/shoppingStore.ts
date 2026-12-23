import type { Shift } from "@/lib/domain/dates";
import type { ShoppingPlan } from "@/lib/domain/shopping";
import { DEMO_RESTAURANT_ID, getSupabase } from "@/lib/supabase";

/**
 * Guarda una lista. Si cubre varios días va una fila por fecha, cada una con su
 * predicción, para que el cierre de cualquiera de esos turnos la encuentre. Los
 * insumos son de la compra completa: quedan una sola vez, en el primer día.
 */
export async function saveShoppingList(input: {
  conversationId: string | null;
  days: { date: string; shifts: Shift[]; forecast: Record<string, unknown> }[];
  plan: ShoppingPlan;
  ingredientIds: Record<string, string>;
}): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("shopping_lists")
    .insert(
      input.days.map((d) => ({
        restaurant_id: DEMO_RESTAURANT_ID,
        conversation_id: input.conversationId,
        target_date: d.date,
        shifts: d.shifts,
        forecast: d.forecast,
      })),
    )
    .select("id, target_date");
  if (error) throw error;
  const listId = data.find((row) => row.target_date === input.days[0].date)?.id;
  if (!listId) throw new Error("la base no devolvió la lista guardada");

  const items = [...input.plan.buy, ...input.plan.covered].map((i) => ({
    shopping_list_id: listId,
    ingredient_id: input.ingredientIds[i.ingredient],
    required_qty: i.withMargin,
    stock_qty: i.stock,
    to_buy_qty: i.toBuy,
    packs: i.packs,
  }));
  if (items.length > 0) {
    const res = await supabase.from("shopping_list_items").insert(items);
    if (res.error) throw res.error;
  }
  return listId;
}

/** Última lista guardada para una fecha y turno, para el cierre del turno. */
export async function loadLatestShoppingList(targetDate: string, shift: Shift) {
  const { data, error } = await getSupabase()
    .from("shopping_lists")
    .select(
      "id, forecast, created_at, shopping_list_items(required_qty, stock_qty, to_buy_qty, ingredients(name, unit))",
    )
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .eq("target_date", targetDate)
    .contains("shifts", [shift])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}
