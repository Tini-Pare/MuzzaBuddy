"use client";

import { useChat } from "@ai-sdk/react";
import { isToolUIPart, getToolName, type UIMessage } from "ai";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Fragment,
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type { ConversationSummary, Feedback } from "@/lib/chatStore";
import { isStopped, markStopped, maySaved } from "@/lib/stopped";
import { AccountMenu } from "./AccountMenu";
import { DayPlanCard, DaySummaryCard, HistoryCard, PlanCard, ShoppingCard, SummaryCard } from "./cards";
import { MessagesSkeleton } from "./ChatSkeleton";
import {
  flushBought,
  forgetChat,
  getDebugOpen,
  getDraft,
  getOutbox,
  pendingChat,
  preloadChat,
  recallBought,
  recallChat,
  recallRating,
  rememberChat,
  saveBought,
  setDebugOpen,
  setDraft,
  setOutbox,
  subscribeDebug,
  takeOutbox,
  type RecentChat,
} from "./chatSession";
import {
  checkInput,
  collectSources,
  formatWhen,
  friendlyError,
  inputHint,
  isComplete,
  joinTexts,
  readBought,
  splitWords,
  statusLabel,
  stripBold,
} from "./chatUi";
import { ConversationMenu } from "./ConversationMenu";
import { DebugPanel } from "./DebugPanel";
import { Mascot } from "./Mascot";
import { LookControls } from "./LookControls";
import { MessageFoot } from "./MessageFoot";
import { ToolTicks } from "./ToolTicks";
import { useFollowEnd } from "./useFollowEnd";
import "./forms.css";

const SUGGESTIONS = [
  "¿Cómo viene el viernes a la noche?",
  "¿Qué tengo que comprar para mañana?",
  "¿Cómo nos fue anoche contra lo previsto?",
];

type ChatProps = {
  id: string;
  initialMessages: UIMessage[];
  conversations: ConversationSummary[];
  loadError: boolean;
  initialFeedback: Record<string, Feedback>;
};

export function Chat({ id, initialMessages, conversations, loadError, initialFeedback }: ChatProps) {
  const [notice, setNotice] = useState<string | null>(
    loadError
      ? "No pude cargar el historial. Podés seguir chateando, pero esta conversación puede no guardarse."
      : null,
  );
  const { messages, setMessages, sendMessage, status, error, stop, regenerate } = useChat({
    id,
    messages: initialMessages,
    // Avisos del servidor que no forman parte de la conversación (por ejemplo, que no se pudo guardar).
    onData: (part) => {
      if (part.type === "data-notice") {
        const data = part.data as { message?: unknown };
        if (typeof data?.message === "string") setNotice(data.message);
      }
    },
    // Una conversación nueva entra en la barra lateral, con su título, al terminar la primera respuesta.
    onFinish: () => {
      if (!conversations.some((c) => c.id === id)) startTransition(() => router.refresh());
    },
  });
  const [input, setInput] = useState("");
  const [triedEmpty, setTriedEmpty] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  // Fuera del componente: sigue abierto al cambiar de conversación.
  const debugOpen = useSyncExternalStore(subscribeDebug, getDebugOpen, () => false);
  // Mensaje que muestra el panel de debug; si no se eligió ninguno, el último del bot. Al preguntar de nuevo se vuelve al último.
  const [tracedId, setTracedId] = useState<string | null>(null);
  const router = useRouter();
  const [leaving, startLeaving] = useTransition();
  // Conversación que se está abriendo; null es una nueva.
  const [goingTo, setGoingTo] = useState<string | null>(null);
  // Copia guardada de la que se está abriendo: se muestra al instante mientras llega la versión actual.
  const [preview, setPreview] = useState<RecentChat | null>(null);
  // Mensaje mandado antes de que llegara la conversación: se ve enviado y sale cuando llega.
  const [queued, setQueued] = useState<string | null>(null);
  const goingToRef = useRef<string | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Se sacan de la lista apenas se confirma; si el servidor falla, vuelven a aparecer.
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<string>>(new Set());
  // Nombres recién cambiados: se ven al instante; si el servidor falla, vuelve el anterior.
  const [newTitles, setNewTitles] = useState<Readonly<Record<string, string>>>({});
  // Preguntas que se frenaron antes de que empezara la respuesta.
  const [stoppedIds, setStoppedIds] = useState<ReadonlySet<string>>(new Set());
  const newRef = useRef<HTMLAnchorElement>(null);
  const [logRef, goToEnd] = useFollowEnd();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);

  const busy = status === "submitted" || status === "streaming";
  const check = checkInput(input);
  const hint = inputHint(input, triedEmpty);
  const statusText = statusLabel(leaving && queued !== null ? "submitted" : status);
  const shownId = leaving ? goingTo : id;
  const listed = conversations.filter((c) => !deletedIds.has(c.id));
  const titleOf = (conv: ConversationSummary) => newTitles[conv.id] ?? conv.title;
  const shown = conversations.find((c) => c.id === shownId);
  const visible = leaving ? (preview?.messages ?? []) : messages;
  const traced = visible.find((m) => m.id === tracedId) ?? visible.findLast((m) => m.role === "assistant") ?? null;

  // Al abrir una conversación o mostrar un aviso se va al final.
  useEffect(() => goToEnd(), [goToEnd, notice, leaving, preview, queued]);

  // Al mandar un mensaje también, aunque se estuviera leyendo más arriba. De ahí en más la vista acompaña a la respuesta.
  useEffect(() => {
    if (status === "submitted") goToEnd();
  }, [goToEnd, status]);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  // En pantallas angostas la barra lateral tapa el chat: Escape la cierra, como a cualquier ventana.
  useEffect(() => {
    if (!navOpen) return;
    const onEscape = (e: globalThis.KeyboardEvent) => {
      // Si hay un menú o una ventana abiertos encima, Escape cierra solo eso.
      if (e.key !== "Escape" || document.querySelector("dialog[open], :popover-open")) return;
      setNavOpen(false);
      menuRef.current?.focus();
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [navOpen]);

  // El timeout evita que el doble montaje de desarrollo corte el envío recién hecho.
  useEffect(() => {
    const timer = setTimeout(() => {
      const text = takeOutbox(id);
      if (text) void sendMessage({ text });
    });
    return () => clearTimeout(timer);
  }, [id, sendMessage]);

  useEffect(() => {
    window.addEventListener("pagehide", flushBought);
    return () => window.removeEventListener("pagehide", flushBought);
  }, []);

  useEffect(() => {
    if (messages.length > 0) rememberChat(id, { messages, feedback: initialFeedback });
  }, [id, messages, initialFeedback]);

  // Si se empezó a escribir antes de que llegara esta conversación, se sigue desde ahí. Va en un
  // efecto porque Next puede volver a mostrar un Chat que tenía oculto, sin montarlo de nuevo.
  useEffect(() => {
    const draft = getDraft();
    if (!draft) return;
    setDraft("");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el borrador viene de afuera de React
    setInput(draft);
    inputRef.current?.focus();
  }, []);

  // Next deja la pantalla anterior quieta hasta que llega la conversación nueva. Con la transición
  // sabemos que está en camino y mostramos la copia guardada o, si no hay, su silueta. Al llegar, el key={c} monta un Chat limpio.
  function goTo(convId: string | null) {
    setNavOpen(false);
    setGoingTo(convId);
    goingToRef.current = convId;
    setPreview(convId ? recallChat(convId) : null);
    // Si la precarga está en camino, se muestra apenas llega.
    if (convId) {
      void pendingChat(convId)?.then((chat) => {
        if (chat && goingToRef.current === convId) setPreview(chat);
      });
    }
    // Un mensaje en espera era para otra conversación: vuelve al campo de texto en vez de mandarse acá.
    setDraft(getOutbox()?.text ?? "");
    setOutbox(null);
    setQueued(null);
    // El id nuevo se crea acá para no pasar por la redirección de "/", que dibuja la pantalla dos veces.
    // randomUUID solo existe en https y localhost; si no está, "/" lo crea en el servidor.
    const next = convId ?? crypto.randomUUID?.();
    startLeaving(() => router.push(next ? `/?c=${next}` : "/"));
  }

  // Un momento quieto sobre el chat, para no pedir todos los que se cruzan al mover el mouse.
  function preloadSoon(convId: string) {
    clearTimeout(hoverTimer.current);
    if (convId !== id) hoverTimer.current = setTimeout(() => preloadChat(convId), 100);
  }

  async function removeConversation(convId: string) {
    setDeletedIds((ids) => new Set(ids).add(convId));
    // El botón que tenía el foco desaparece con la conversación.
    newRef.current?.focus();
    try {
      const res = await fetch(`/api/conversations/${convId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      forgetChat(convId);
      return true;
    } catch {
      setDeletedIds((ids) => new Set([...ids].filter((x) => x !== convId)));
      setNavOpen(false);
      setNotice("No pude eliminar la conversación. Probá de nuevo.");
      return false;
    }
  }

  async function onRename(convId: string, previous: string, title: string) {
    setNewTitles((titles) => ({ ...titles, [convId]: title }));
    try {
      const res = await fetch(`/api/conversations/${convId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error();
      // Al llegar la lista nueva ya no hace falta el nombre provisorio.
      startTransition(() => {
        router.refresh();
        setNewTitles((titles) => Object.fromEntries(Object.entries(titles).filter(([key]) => key !== convId)));
      });
    } catch {
      setNewTitles((titles) => ({ ...titles, [convId]: previous }));
      setNavOpen(false);
      setNotice("No pude cambiar el nombre de la conversación. Probá de nuevo.");
    }
  }

  function onDelete(convId: string) {
    if (convId !== id) {
      void removeConversation(convId).then((ok) => {
        if (ok) router.refresh();
      });
      return;
    }
    // Era la abierta: se ve la silueta de una nueva mientras se borra. Recién se navega
    // cuando el servidor confirma, así si falla se vuelve a la conversación con el aviso.
    setNavOpen(false);
    setGoingTo(null);
    goingToRef.current = null;
    setPreview(null);
    setDraft("");
    setOutbox(null);
    setQueued(null);
    startLeaving(async () => {
      if (!(await removeConversation(convId))) {
        // Se vuelve a esta conversación: lo que se mandó a la nueva queda en el campo de texto.
        const unsent = getOutbox()?.text;
        setOutbox(null);
        if (unsent) setInput(unsent);
        return;
      }
      const next = crypto.randomUUID?.();
      // Después de un await hay que volver a marcar la transición. replace: "atrás" no vuelve a la borrada.
      startTransition(() => router.replace(next ? `/?c=${next}` : "/"));
    });
  }

  function send(text: string) {
    if (leaving) {
      // Sin nada en pantalla todavía, o con un mensaje ya en espera, no se puede mandar.
      if (queued !== null || (goingTo !== null && !preview)) return;
    } else if (busy) return;
    const result = checkInput(text);
    if (!result.ok) {
      setTriedEmpty(result.reason === "empty");
      return;
    }
    setTriedEmpty(false);
    if (leaving) {
      setOutbox({ to: goingTo, text: result.text });
      setQueued(result.text);
      setDraft("");
    } else {
      setTracedId(null);
      sendMessage({ text: result.text });
    }
    setInput("");
    inputRef.current?.focus();
  }

  async function onStop() {
    inputRef.current?.focus();
    const asked = messages.findLast((m) => m.role === "user");
    // Corta el pedido; el servidor se entera y deja de llamar al modelo.
    await stop();
    if (asked) setStoppedIds((ids) => new Set(ids).add(asked.id));
    setMessages((all) => all.map((m, i) => (i === all.length - 1 && m.role === "assistant" ? markStopped(m) : m)));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(input);
    }
  }

  const renderMessage = (m: UIMessage, done: boolean, rating: 1 | -1 | 0, failed = false) =>
    m.role === "user" ? (
      <UserMessage key={m.id} message={m} />
    ) : (
      <BotMessage
        key={m.id}
        conversationId={shownId ?? id}
        message={m}
        done={done}
        failed={failed}
        rating={rating}
        onTrace={() => {
          setTracedId(m.id);
          setDebugOpen(true);
        }}
      />
    );

  return (
    <div id="app" className={[navOpen && "nav", debugOpen && "dbg"].filter(Boolean).join(" ") || undefined}>
      <nav aria-label="Conversaciones">
        <div className="logo">
          <Mascot />
          MuzzaBot
        </div>
        {/* "/" sin ?c= arranca una conversación nueva. */}
        <Link
          ref={newRef}
          className="new"
          href="/"
          prefetch={false}
          onNavigate={(e) => {
            e.preventDefault();
            goTo(null);
          }}
        >
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Nueva conversación
        </Link>
        <ul id="convs">
          {listed.length === 0 && <li className="empty">Todavía no hay conversaciones guardadas.</li>}
          {listed.map((conv) => (
            <li key={conv.id} className={conv.id === shownId ? "on" : undefined}>
              <Link
                className="go"
                onMouseEnter={() => preloadSoon(conv.id)}
                onMouseLeave={() => clearTimeout(hoverTimer.current)}
                onFocus={() => preloadSoon(conv.id)}
                onBlur={() => clearTimeout(hoverTimer.current)}
                href={`/?c=${conv.id}`}
                aria-current={conv.id === id ? "page" : undefined}
                onNavigate={(e) => {
                  e.preventDefault();
                  if (conv.id !== id) goTo(conv.id);
                }}
              >
                <b>{titleOf(conv)}</b>
                <small>{formatWhen(conv.updatedAt)}</small>
              </Link>
              <ConversationMenu
                title={titleOf(conv)}
                disabled={leaving || (conv.id === id && busy)}
                onDelete={() => onDelete(conv.id)}
                onRename={(title) => void onRename(conv.id, titleOf(conv), title)}
              />
            </li>
          ))}
        </ul>
        {/* Con ?c= la página sabe a qué conversación volver. Lo escrito sin mandar se guarda para la vuelta. */}
        <AccountMenu
          settingsHref={`/administrador?c=${id}`}
          onSettings={() => {
            setDraft(input);
            setNavOpen(false);
          }}
        />
      </nav>

      <main>
        <header>
          <button
            className="round"
            id="menu"
            ref={menuRef}
            type="button"
            aria-label="Abrir conversaciones"
            onClick={() => setNavOpen(true)}
          >
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 8h16M4 16h10" />
            </svg>
          </button>
          <h1>{shown ? titleOf(shown) : "Nueva conversación"}</h1>
          {/* El estado se ve en los ticks, la mascota y cada respuesta; esto lo anuncia a los lectores de pantalla. */}
          <p className="sr" role="status">
            {statusText}
          </p>
          <LookControls />
          <button
            className="pill"
            id="dbg"
            type="button"
            aria-label="Panel de debug"
            aria-pressed={debugOpen}
            onClick={() => setDebugOpen(!debugOpen)}
          >
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
            </svg>
            <span>Debug</span>
          </button>
        </header>

        <div id="log" ref={logRef} aria-busy={leaving}>
          {leaving ? (
            <div id="in">
              {goingTo !== null && (
                <p className="sr" role="status">
                  Cargando la conversación
                </p>
              )}
              {preview ? (
                preview.messages.map((m) => renderMessage(m, true, recallRating(m.id, preview.feedback)))
              ) : goingTo === null ? (
                queued === null && <Welcome onAsk={send} />
              ) : (
                <MessagesSkeleton />
              )}
              {queued !== null && (
                <>
                  <div className="u">{queued}</div>
                  <Thinking />
                </>
              )}
            </div>
          ) : (
            <div id="in" aria-live="polite">
              {messages.length === 0 && <Welcome onAsk={send} />}

              {/* Mientras se escribe la respuesta no hay pie: todavía no se guardó. */}
              {messages.map((m, i) => (
                <Fragment key={m.id}>
                  {renderMessage(
                    m,
                    !(busy && i === messages.length - 1),
                    initialFeedback[m.id]?.rating ?? 0,
                    Boolean(error) && i === messages.length - 1,
                  )}
                  {stoppedIds.has(m.id) && messages[i + 1]?.role !== "assistant" && <StoppedNote />}
                </Fragment>
              ))}

              {/* Apenas llega el id de la respuesta ya hay un mensaje del bot (vacío) y los puntos los
                  muestra él, aunque el estado siga en "submitted". Si no, saldrían dos mascotas. */}
              {status === "submitted" && messages.at(-1)?.role !== "assistant" && <Thinking />}

              {notice && (
                <p className="notice" role="status">
                  {notice}
                </p>
              )}

              {error && (
                <div className="err" role="alert">
                  <p>{friendlyError(error)}</p>
                  <button
                    type="button"
                    className="pill"
                    onClick={() => {
                      setTracedId(null);
                      void regenerate();
                    }}
                    disabled={busy}
                  >
                    Reintentar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <form id="f" noValidate onSubmit={onSubmit} className={busy ? "busy" : undefined}>
          <div className="box">
            <div className="comp">
              <label className="sr" htmlFor="q">
                Tu mensaje
              </label>
              <textarea
                id="q"
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (leaving) setDraft(e.target.value);
                  setTriedEmpty(false);
                }}
                onKeyDown={onKeyDown}
                placeholder="Preguntá por un turno"
                aria-describedby="hint"
                aria-invalid={hint.bad}
              />
              {/* Las key separan los dos botones: si React reusara el mismo, el clic en "Frenar" terminaría enviando el formulario. */}
              {busy ? (
                <button key="stop" id="send" type="button" aria-label="Frenar la respuesta" onClick={onStop}>
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 19V5M6 11l6-6 6 6" />
                  </svg>
                  <b />
                </button>
              ) : (
                <button
                  key="send"
                  id="send"
                  type="submit"
                  aria-label="Enviar"
                  disabled={!check.ok && check.reason === "too_long"}
                >
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 19V5M6 11l6-6 6 6" />
                  </svg>
                  <b />
                </button>
              )}
            </div>
            <p id="hint" className={hint.bad ? "bad" : undefined}>
              {hint.text}
            </p>
          </div>
        </form>
      </main>
      <DebugPanel message={traced} onClose={() => setDebugOpen(false)} />
      <div
        id="scrim"
        onClick={() => {
          setNavOpen(false);
          setDebugOpen(false);
        }}
      />
    </div>
  );
}

function UserMessage({ message }: { message: UIMessage }) {
  const text = message.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
  return <div className="u">{text}</div>;
}

function Welcome({ onAsk }: { onAsk: (question: string) => void }) {
  return (
    <div className="hi">
      <Mascot />
      <h2>¿Qué turno armamos?</h2>
      <p>Te digo qué pizzas preparar y cuánto comprar, según el día, el clima, los feriados y los partidos.</p>
      <div className="ask">
        {SUGGESTIONS.map((q) => (
          <button key={q} type="button" onClick={() => onAsk(q)}>
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

function Thinking() {
  return (
    <article className="b" aria-label="MuzzaBot está pensando">
      <Mascot mood="think" />
      <div>
        <Dots />
      </div>
    </article>
  );
}

function Dots() {
  return (
    <div className="dots" aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}

/** La respuesta se frenó con el botón. */
function StoppedNote({ maybeSaved = false }: { maybeSaved?: boolean }) {
  return (
    <p className="fin stopped">
      <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="6" y="6" width="12" height="12" rx="2" />
      </svg>
      Respuesta detenida
      {maybeSaved && ". Puede que los datos ya se hayan guardado: si los volvés a cargar, no se duplican."}
    </p>
  );
}

type BotMessageProps = {
  conversationId: string;
  message: UIMessage;
  done: boolean;
  failed: boolean;
  rating: 1 | -1 | 0;
  onTrace: () => void;
};

function BotMessage({ conversationId, message, done, failed, rating, onTrace }: BotMessageProps) {
  // Solo se anima lo que se escribe en vivo: una conversación guardada aparece entera.
  const [live] = useState(!done);
  const stopped = isStopped(message);
  // Lo que no llegó a consultarse porque se frenó no es una falla: no se muestra.
  const tools = message.parts.filter(isToolUIPart).filter((p) => !stopped || p.state === "output-available");
  const text = stripBold(joinTexts(message.parts.map((p) => (p.type === "text" ? p.text : ""))));
  const outputs = tools.flatMap((p) => (p.state === "output-available" ? [p.output] : []));
  const thinking = !done && !text && tools.length === 0;
  return (
    <article className="b" aria-label={thinking ? "MuzzaBot está pensando" : "MuzzaBot"}>
      {/* Piensa hasta el final: entre el último tick y el texto no hay otra señal de carga. */}
      <Mascot mood={done ? "" : "think"} />
      <div>
        {thinking && <Dots />}
        <ToolTicks
          runs={tools.map((part) => ({ name: getToolName(part), state: part.state, output: part.output }))}
          done={done}
        />
        {text && (
          <p className="say" style={{ whiteSpace: "pre-wrap" }}>
            {/* Cada palabra nueva se monta una sola vez, y ahí corre su animación (.w). */}
            {live
              ? splitWords(text).map((word, i) => (
                  <span key={i} className="w">
                    {word}
                  </span>
                ))
              : text}
          </p>
        )}
        {tools.map((part) => (
          <ToolCard
            key={part.toolCallId}
            name={getToolName(part)}
            part={part}
            conversationId={conversationId}
            message={message}
            done={done}
          />
        ))}
        {stopped && <StoppedNote maybeSaved={maySaved(message)} />}
        {done && (!stopped || text || tools.length > 0) && (
          <MessageFoot
            messageId={message.id}
            text={text}
            complete={!failed && isComplete(message.metadata, text)}
            sources={collectSources(outputs)}
            initialRating={rating}
            onTrace={onTrace}
          />
        )}
      </div>
    </article>
  );
}

/** Las tools que devuelven datos estructurados se muestran como tarjeta, no como texto. */
type ToolCardProps = {
  name: string;
  part: { toolCallId: string; state: string; output?: unknown };
  conversationId: string;
  message: UIMessage;
  done: boolean;
};

function ToolCard({ name, part, conversationId, message, done }: ToolCardProps) {
  const { toolCallId } = part;
  const onBought = useCallback(
    (bought: string[]) => saveBought({ conversationId, messageId: message.id, toolCallId, bought }),
    [conversationId, message.id, toolCallId],
  );
  if (part.state !== "output-available") return null;
  const output = part.output as { ok?: boolean } | undefined;
  if (!output?.ok) return null;
  // Sin turno, estas dos tools devuelven el día completo (con `shifts`).
  const wholeDay = "shifts" in output;
  if (name === "predictDemand" && wholeDay)
    return <DayPlanCard data={output as Parameters<typeof DayPlanCard>[0]["data"]} />;
  if (name === "predictDemand") return <PlanCard data={output as Parameters<typeof PlanCard>[0]["data"]} />;
  if (name === "buildShoppingList")
    return (
      <ShoppingCard
        data={output as Parameters<typeof ShoppingCard>[0]["data"]}
        bought={recallBought(toolCallId) ?? readBought(message.metadata, toolCallId)}
        ready={done}
        onBought={onBought}
      />
    );
  if (name === "getSalesHistory") return <HistoryCard data={output as Parameters<typeof HistoryCard>[0]["data"]} />;
  if (name === "getDailySummary" && wholeDay)
    return <DaySummaryCard data={output as Parameters<typeof DaySummaryCard>[0]["data"]} />;
  if (name === "getDailySummary") return <SummaryCard data={output as Parameters<typeof SummaryCard>[0]["data"]} />;
  return null;
}
