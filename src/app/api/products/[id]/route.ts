import { z } from "zod";
import { setProductActive } from "@/lib/data/sales";
import { RecipeChange } from "@/lib/domain/recipe";
import { updateRecipe } from "@/lib/products";
import { denyWithoutSession } from "@/lib/session";

type Context = { params: Promise<{ id: string }> };

const MenuChange = z.object({ active: z.boolean() });

/** Reemplaza la receta del producto. Mandar dos veces lo mismo da el mismo resultado. */
export async function PUT(req: Request, { params }: Context) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return Response.json({ error: "El id del producto no es válido." }, { status: 400 });
  const body = RecipeChange.safeParse(await req.json().catch(() => null));
  if (!body.success)
    return Response.json(
      { error: "Revisá la receta: hace falta al menos un insumo con su cantidad." },
      { status: 400 },
    );
  try {
    const result = await updateRecipe(id.data, body.data.recipe);
    if (!result) return Response.json({ error: "Ese producto ya no está en la carta." }, { status: 404 });
    if (!result.ok) return Response.json({ error: result.reason }, { status: 409 });
    return Response.json({ name: result.name });
  } catch (err) {
    console.error("[products] no se pudo guardar la receta", err);
    return Response.json({ error: "No pude guardar la receta. Probá de nuevo en un momento." }, { status: 500 });
  }
}

/** Saca el producto de la carta o lo vuelve a poner. No borra nada. */
export async function PATCH(req: Request, { params }: Context) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const id = z.uuid().safeParse((await params).id);
  const body = MenuChange.safeParse(await req.json().catch(() => null));
  if (!id.success || !body.success) return Response.json({ error: "El pedido no es válido." }, { status: 400 });
  try {
    const name = await setProductActive(id.data, body.data.active);
    if (!name) return Response.json({ error: "Ese producto ya no existe." }, { status: 404 });
    return Response.json({ name });
  } catch (err) {
    console.error("[products] no se pudo cambiar la carta", err);
    return Response.json({ error: "No pude cambiar la carta. Probá de nuevo en un momento." }, { status: 500 });
  }
}
