import { io } from "next/cache";
import { loadIngredients } from "@/lib/data/inventory";

/** Los insumos con su stock y cuándo se contó. Se actualiza con /api/stock/import. */
export async function GET() {
  await io(); // sin esto, Next podría generar la respuesta una sola vez, al publicar
  try {
    return Response.json({ items: await loadIngredients() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[stock] no se pudo leer", err);
    return Response.json({ error: "No pude leer el stock." }, { status: 500 });
  }
}
