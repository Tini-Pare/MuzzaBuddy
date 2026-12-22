import { z } from "zod";
import { deleteConversation } from "@/lib/chatStore";

type Context = { params: Promise<{ id: string }> };

// Borrar dos veces da el mismo resultado: si la conversación ya no está, también responde ok.
export async function DELETE(_req: Request, { params }: Context) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return Response.json({ error: "El id de la conversación no es válido." }, { status: 400 });
  try {
    await deleteConversation(id.data);
  } catch (err) {
    console.error("[conversations] no se pudo eliminar", err);
    return Response.json({ error: "No pude eliminar la conversación." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
