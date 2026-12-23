import { loadIngredients } from "@/lib/data/inventory";
import { denyWithoutSession } from "@/lib/session";

/** Los insumos con su stock y cuándo se contó. Se actualiza con /api/stock/import. */
export async function GET(req: Request) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  try {
    return Response.json({ items: await loadIngredients() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[stock] no se pudo leer", err);
    return Response.json({ error: "No pude leer el stock." }, { status: 500 });
  }
}
