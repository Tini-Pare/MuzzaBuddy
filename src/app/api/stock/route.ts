import { z } from "zod";
import { loadIngredients } from "@/lib/data/inventory";
import { denyWithoutSession } from "@/lib/session";
import { saveStockCounts } from "@/lib/stock";

const StockChange = z.object({
  counts: z
    .array(z.object({ id: z.uuid(), quantity: z.number().min(0).max(10_000) }))
    .min(1)
    .max(200),
});

/** Los insumos con su stock y cuándo se contó. */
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

/** Guarda la cantidad contada de cada insumo que viene; los demás quedan como estaban. */
export async function PUT(req: Request) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const body = StockChange.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Revisá las cantidades: van de 0 a 10.000." }, { status: 400 });
  try {
    const problem = await saveStockCounts(body.data.counts);
    if (problem) return Response.json({ error: problem }, { status: 409 });
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[stock] no se pudo guardar", err);
    return Response.json({ error: "No pude guardar el stock. Probá de nuevo en un momento." }, { status: 500 });
  }
}
