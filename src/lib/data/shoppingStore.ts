import type { Shift } from "@/lib/domain/dates";
import type { ShoppingPlan } from "@/lib/domain/shopping";
import { DEMO_RESTAURANT_ID, getSupabase } from "@/lib/supabase";

export async function saveShoppingList(input: {
  conversationId: string | null;
  targetDate: string;
  shifts: Shift[];
  forecast: Record<string, unknown>;
  plan: ShoppingPlan;
  ingredientIds: Record<string, string>;
}): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("shopping_lists")
    .insert({
      restaurant_id: DEMO_RESTAURANT_ID,
      conversation_id: input.conversationId,
      target_date: input.targetDate,
      shifts: input.shifts,
      forecast: input.forecast,
    })
    .select("id")
    .single();
  if (error) throw error;

  const items = [...input.plan.buy, ...input.plan.covered].map((i) => ({
    shopping_list_id: data.id,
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
  return data.id;
}

/** Última lista guardada para una fecha y turno, para el cierre del turno. */
export async function loadLatestShoppingList(targetDate: string, shift: Shift) {
  const { data, error } = await getSupabase()
    .from("shopping_lists")
    .select("id, forecast, created_at, shopping_list_items(required_qty, stock_qty, to_buy_qty, ingredients(name, unit))")
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .eq("target_date", targetDate)
    .contains("shifts", [shift])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}
