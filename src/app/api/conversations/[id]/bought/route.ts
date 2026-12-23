import { z } from "zod";
import { saveBought } from "@/lib/chatStore";
import { denyWithoutSession } from "@/lib/session";

const BodySchema = z.object({
  messageId: z.string().min(1).max(100),
  toolCallId: z.string().min(1).max(200),
  // Todo lo marcado, no solo el último cambio: repetir el pedido da el mismo resultado.
  bought: z.array(z.string().min(1).max(80)).max(100),
});

/** Guarda qué insumos de una lista de compras ya se marcaron como comprados. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const id = z.uuid().safeParse((await params).id);
  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!id.success || !body.success) {
    return Response.json({ error: "La solicitud no tiene el formato esperado." }, { status: 400 });
  }
  const { messageId, toolCallId, bought } = body.data;
  try {
    const found = await saveBought(id.data, messageId, toolCallId, bought);
    if (!found) return Response.json({ error: "Esa lista ya no existe." }, { status: 404 });
  } catch (err) {
    console.error("[bought] no se pudo guardar", err);
    return Response.json({ error: "No pude guardar lo que marcaste." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
