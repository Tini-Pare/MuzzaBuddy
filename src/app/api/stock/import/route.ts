import { z } from "zod";
import { MAX_CSV_CHARS } from "@/lib/domain/csv";
import { denyWithoutSession } from "@/lib/session";
import { importStock } from "@/lib/stock";

const BodySchema = z.object({
  csv: z.string().min(1).max(MAX_CSV_CHARS),
  confirm: z.boolean(),
});

/** Con confirm: false devuelve la vista previa; con confirm: true guarda. */
export async function POST(req: Request) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "El archivo está vacío o pesa más de 1 MB." }, { status: 400 });
  try {
    const result = await importStock(body.data.csv, body.data.confirm);
    return Response.json(result, { status: result.ok ? 200 : 422 });
  } catch (err) {
    console.error("[stock/import] no se pudo importar", err);
    return Response.json(
      { error: "No pude leer o guardar el stock. Podés volver a subir el mismo archivo." },
      { status: 500 },
    );
  }
}
