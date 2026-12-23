import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { UIMessage } from "ai";
import { z } from "zod";
import { Chat } from "@/components/Chat";
import { ChatSkeleton } from "@/components/ChatSkeleton";
import { listConversations, loadChat, type ConversationSummary, type Feedback } from "@/lib/chatStore";
import { loadRestaurant } from "@/lib/data/restaurant";
import { readSessionToken, SESSION_COOKIE } from "@/lib/session";

type SearchParams = Promise<{ c?: string }>;

// Next 16 tiene Cache Components activado: leer searchParams fuera de <Suspense>
// bloquea el render. El shell sale primero y el historial llega después.
export default function Home({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<ChatSkeleton />}>
      <ConversationLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function ConversationLoader({ searchParams }: { searchParams: SearchParams }) {
  const { c } = await searchParams;
  // Con partialPrefetching, searchParams también se resuelve en los prefetch. io() corta ahí:
  // el uuid nuevo y las consultas a Supabase corren solo en la navegación real.
  await io();
  // El proxy ya redirige sin sesión; acá se vuelve a mirar antes de leer los datos.
  const session = readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/login");
  // Sin id, o con un id que no es uuid, arrancamos una conversación nueva.
  if (!c || !z.uuid().safeParse(c).success) redirect(`/?c=${randomUUID()}`);

  // Si Supabase no responde, el chat igual abre (vacío) y avisa.
  let initialMessages: UIMessage[] = [];
  let conversations: ConversationSummary[] = [];
  let feedback: Record<string, Feedback> = {};
  let loadError = false;
  // Aparte: si falla solo el perfil, el historial se muestra igual.
  const restaurantPromise = loadRestaurant().catch((err) => {
    console.error("[page] no se pudo leer el perfil del local", err);
    return null;
  });
  try {
    const [chat, list] = await Promise.all([loadChat(c), listConversations()]);
    initialMessages = chat.messages;
    feedback = chat.feedback;
    conversations = list;
  } catch (err) {
    console.error("[page] no se pudo cargar el historial", err);
    loadError = true;
  }

  const restaurant = await restaurantPromise;
  return <Chat key={c} id={c} initialMessages={initialMessages} conversations={conversations} loadError={loadError} initialFeedback={feedback} restaurant={restaurant} />;
}
