"use client";

import { useChat } from "@ai-sdk/react";
import { isToolUIPart, getToolName, type UIMessage } from "ai";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ConversationSummary } from "@/lib/chatStore";
import { Mascot } from "./Mascot";
import { checkInput, friendlyError, inputHint, statusLabel, toolLabel } from "./chatUi";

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
};

export function Chat({ id, initialMessages, conversations, loadError }: ChatProps) {
  const [notice, setNotice] = useState<string | null>(
    loadError ? "No pude cargar el historial. Podés seguir chateando, pero esta conversación puede no guardarse." : null,
  );
  const { messages, sendMessage, status, error, stop, regenerate } = useChat({
    id,
    messages: initialMessages,
    // Avisos del servidor que no forman parte de la conversación (por ejemplo, que no se pudo guardar).
    onData: (part) => {
      if (part.type === "data-notice") {
        const data = part.data as { message?: unknown };
        if (typeof data?.message === "string") setNotice(data.message);
      }
    },
  });
  const [input, setInput] = useState("");
  const [triedEmpty, setTriedEmpty] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const busy = status === "submitted" || status === "streaming";
  const check = checkInput(input);
  const hint = inputHint(input, triedEmpty);
  const st = statusLabel(status);

  // Seguir el final de la conversación mientras llega la respuesta.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, status]);

  function send(text: string) {
    if (busy) return;
    const result = checkInput(text);
    if (!result.ok) {
      setTriedEmpty(result.reason === "empty");
      return;
    }
    setTriedEmpty(false);
    sendMessage({ text: result.text });
    setInput("");
    inputRef.current?.focus();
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

  return (
    <div id="app" className={navOpen ? "nav" : undefined}>
      <nav aria-label="Conversaciones">
        <div className="logo">
          <Mascot />
          MuzzaBot
        </div>
        {/* "/" sin ?c= arranca una conversación nueva. */}
        <Link className="new" href="/" prefetch={false}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Nueva conversación
        </Link>
        <ul id="convs">
          {conversations.length === 0 && <li className="empty">Todavía no hay conversaciones guardadas.</li>}
          {conversations.map((conv) => (
            <li key={conv.id} className={conv.id === id ? "on" : undefined}>
              <Link className="go" href={`/?c=${conv.id}`} aria-current={conv.id === id ? "page" : undefined}>
                <b>{conv.title}</b>
                <small>{formatWhen(conv.updatedAt)}</small>
              </Link>
            </li>
          ))}
        </ul>
        <p className="local">
          <b>Pomodoro &amp; Basilico</b>
          <br />
          <span>Palermo, CABA. Datos de ventas simulados.</span>
        </p>
      </nav>

      <main>
        <header>
          <button className="round" id="menu" type="button" aria-label="Abrir conversaciones" onClick={() => setNavOpen(true)}>
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 8h16M4 16h10" />
            </svg>
          </button>
          <h1>{conversations.find((c) => c.id === id)?.title ?? "Nueva conversación"}</h1>
          <div className="pill" id="st" role="status" data-s={st.state}>
            <i />
            <span>{st.text}</span>
          </div>
        </header>

        <div id="log" ref={logRef}>
          <div id="in" aria-live="polite">
            {messages.length === 0 && (
              <div className="hi">
                <Mascot />
                <h2>¿Qué turno armamos?</h2>
                <p>Te digo qué pizzas preparar y cuánto comprar, según el día, el clima, los feriados y los partidos.</p>
                <div className="ask">
                  {SUGGESTIONS.map((q) => (
                    <button key={q} type="button" onClick={() => send(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (m.role === "user" ? <UserMessage key={m.id} message={m} /> : <BotMessage key={m.id} message={m} />))}

            {status === "submitted" && (
              <article className="b" aria-label="MuzzaBot está pensando">
                <Mascot mood="think" />
                <div>
                  <div className="dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              </article>
            )}

            {notice && (
              <p className="notice" role="status">
                {notice}
              </p>
            )}

            {error && (
              <div className="err" role="alert">
                <p>{friendlyError(error)}</p>
                <button type="button" className="pill" onClick={() => regenerate()} disabled={busy}>
                  Reintentar
                </button>
              </div>
            )}
          </div>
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
                  setTriedEmpty(false);
                }}
                onKeyDown={onKeyDown}
                placeholder="Preguntá por un turno"
                aria-describedby="hint"
                aria-invalid={hint.bad}
              />
              {busy ? (
                <button id="send" type="button" aria-label="Frenar la respuesta" onClick={() => stop()}>
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 19V5M6 11l6-6 6 6" />
                  </svg>
                  <b />
                </button>
              ) : (
                <button id="send" type="submit" aria-label="Enviar" disabled={!check.ok && check.reason === "too_long"}>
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
      <div id="scrim" onClick={() => setNavOpen(false)} />
    </div>
  );
}

const whenFormat = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

function formatWhen(iso: string) {
  return whenFormat.format(new Date(iso));
}

function UserMessage({ message }: { message: UIMessage }) {
  const text = message.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
  return <div className="u">{text}</div>;
}

function BotMessage({ message }: { message: UIMessage }) {
  const tools = message.parts.filter(isToolUIPart);
  const text = message.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
  return (
    <article className="b" aria-label="MuzzaBot">
      <Mascot />
      <div>
        {tools.length > 0 && (
          <div className="tools">
            {tools.map((part) => {
              const name = getToolName(part);
              const failed =
                part.state === "output-error" ||
                (part.state === "output-available" && (part.output as { ok?: boolean } | undefined)?.ok === false);
              const done = part.state === "output-available" || part.state === "output-error";
              const state = failed ? "failed" : done ? "done" : "running";
              return (
                <span key={part.toolCallId} className={`tool ${failed ? "no" : done ? "ok" : ""}`}>
                  <span className="o">
                    {failed ? "!" : done ? (
                      <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M5 13l5 5L20 7" />
                      </svg>
                    ) : null}
                  </span>
                  {toolLabel(name, state)}
                </span>
              );
            })}
          </div>
        )}
        {text && <p className="say" style={{ whiteSpace: "pre-wrap" }}>{text}</p>}
      </div>
    </article>
  );
}
