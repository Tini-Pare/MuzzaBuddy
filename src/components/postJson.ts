/** POST (o PUT, o PATCH) de los formularios: devuelve la respuesta o un mensaje para mostrar. Un 422 trae el detalle en el cuerpo, así que pasa como respuesta. */
export async function postJson<T>(
  url: string,
  body: unknown,
  method: "POST" | "PUT" | "PATCH" = "POST",
): Promise<{ data: T } | { error: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (data && (res.ok || res.status === 422)) return { data };
    return { error: data?.error ?? "Algo falló en el servidor. Probá de nuevo." };
  } catch {
    return { error: "No hay conexión. Revisá internet y probá de nuevo." };
  }
}
