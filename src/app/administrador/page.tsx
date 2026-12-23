import type { Metadata } from "next";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AdminPanel } from "@/components/AdminPanel";
import { loadRestaurant } from "@/lib/data/restaurant";
import { readSessionToken, SESSION_COOKIE } from "@/lib/session";

export const metadata: Metadata = { title: "Administrador | MuzzaBot" };

type SearchParams = Promise<{ c?: string }>;

export default function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminLoader({ searchParams }: { searchParams: SearchParams }) {
  const { c } = await searchParams;
  await io(); // lo que sigue corre solo en la navegación real, no en un prefetch
  const session = readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/login");
  const settings = await loadRestaurant().catch((err) => {
    console.error("[administrador] no se pudo leer el local", err);
    return null;
  });
  // La conversación de la que se vino, para que "Volver" lleve ahí.
  const backTo = c && z.uuid().safeParse(c).success ? `/?c=${c}` : "/";
  return <AdminPanel username={session.username} settings={settings} backTo={backTo} />;
}

function AdminSkeleton() {
  return (
    <main className="admin" aria-busy="true">
      <div className="admin-in">
        <h1>Administrador</h1>
        <p className="sr" role="status">
          Cargando los datos del local
        </p>
      </div>
    </main>
  );
}
