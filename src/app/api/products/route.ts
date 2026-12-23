import { io } from "next/cache";
import { NewProduct } from "@/lib/domain/recipe";
import { createProduct, loadMenu } from "@/lib/products";

/** Los productos de la carta con sus recetas, y los insumos para armarlas. */
export async function GET() {
  await io(); // sin esto, Next podría generar la respuesta una sola vez, al publicar
  try {
    return Response.json(await loadMenu(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[products] no se pudo leer la carta", err);
    return Response.json({ error: "No pude leer los productos y los insumos." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = NewProduct.safeParse(await req.json().catch(() => null));
  if (!body.success)
    return Response.json(
      { error: "Revisá el nombre y la receta: hace falta al menos un insumo con su cantidad." },
      { status: 400 },
    );
  try {
    const result = await createProduct(body.data);
    if (!result.ok) return Response.json({ error: result.reason }, { status: 409 });
    return Response.json({ name: result.name }, { status: 201 });
  } catch (err) {
    console.error("[products] no se pudo guardar", err);
    return Response.json({ error: "No pude guardar el producto. Probá de nuevo en un momento." }, { status: 500 });
  }
}
