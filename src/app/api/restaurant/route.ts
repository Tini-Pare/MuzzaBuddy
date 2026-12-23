import { saveRestaurant } from "@/lib/data/restaurant";
import { hoursProblem, RestaurantSettings } from "@/lib/domain/restaurant";
import { denyWithoutSession } from "@/lib/session";

/** Guarda la ubicación y los horarios del local. */
export async function POST(req: Request) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const body = RestaurantSettings.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Revisá los horarios y la ubicación." }, { status: 400 });
  const problem = hoursProblem(body.data.hours);
  if (problem) return Response.json({ error: problem }, { status: 400 });
  try {
    await saveRestaurant(body.data);
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[restaurant] no se pudo guardar", err);
    return Response.json({ error: "No pude guardar los cambios. Probá de nuevo en un momento." }, { status: 500 });
  }
}
