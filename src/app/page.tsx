import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { connection } from "next/server";
import { Chat } from "@/components/Chat";

// Next 16 tiene Cache Components activado: lo que depende de la request va
// dentro de <Suspense> para no bloquear el render del shell.
export default function Home() {
  return (
    <Suspense fallback={<p className="p-4">Cargando…</p>}>
      <NewConversation />
    </Suspense>
  );
}

async function NewConversation() {
  // Cada visita arranca una conversación nueva con su propio id.
  await connection();
  return <Chat id={randomUUID()} />;
}
