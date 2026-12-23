"use client";

import { useEffect, useState } from "react";
import { sourceLinks } from "./cardsUi";
import { rememberRating } from "./chatSession";

const THUMB =
  "M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM7 11l4-8c1.7 0 3 1.3 3 3v4h5a2 2 0 0 1 2 2.3l-1.2 6a2 2 0 0 1-2 1.7H7";
const REASONS = ["El número", "Faltó un dato", "No se entiende"];

type Props = {
  messageId: string;
  text: string;
  /** false si la respuesta falló o se frenó a la mitad. */
  complete: boolean;
  sources: string[];
  initialRating: 1 | -1 | 0;
  onTrace: () => void;
};

/** Fuentes citadas, copiar, ver en el debug y calificar la respuesta. */
export function MessageFoot({ messageId, text, complete, sources, initialRating, onTrace }: Props) {
  const [rating, setRating] = useState(initialRating);
  const [asking, setAsking] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [copied, setCopied] = useState<"ok" | "error" | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      setCopied("error");
    }
  }

  async function rate(next: 1 | -1 | 0, comment: string | null = null) {
    const previous = rating;
    setRating(next);
    setAsking(next === -1 && comment === null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, rating: next, comment }),
      });
      if (!res.ok) throw new Error();
      rememberRating(messageId, next);
      setStatus(next === 0 ? null : "Gracias, lo guardé.");
    } catch {
      setRating(previous);
      setStatus("No pude guardar tu calificación.");
    }
  }

  return (
    <>
      <div className="foot">
        {complete && (
          <span className="fin">
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 13l5 5L20 7" />
            </svg>
            Respuesta completa
          </span>
        )}
        {sourceLinks(sources).map(({ label, href, source }) => {
          return href ? (
            <a key={label} className="src" href={href} target="_blank" rel="noreferrer" title={source}>
              {label}
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 16L17 7M9 7h8v8" />
              </svg>
            </a>
          ) : (
            <span key={label} className="src">
              {label}
            </span>
          );
        })}
        <span className="acts">
          <span className="copy">
            <span role="status">{copied && <span>{copied === "ok" ? "Copiado" : "No se pudo copiar"}</span>}</span>
            <button type="button" className="round" aria-label="Copiar respuesta" onClick={copy}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                {copied === "ok" ? (
                  <path d="M5 13l5 5L20 7" />
                ) : (
                  <>
                    <rect x="9" y="9" width="11" height="11" rx="3" />
                    <path d="M5 15a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h8a1 1 0 0 1 1 1" />
                  </>
                )}
              </svg>
            </button>
          </span>
          <button type="button" className="round" aria-label="Ver cómo lo resolvió" onClick={onTrace}>
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
            </svg>
          </button>
          <button
            type="button"
            className="round vote"
            aria-label="Me sirvió"
            aria-pressed={rating === 1}
            onClick={() => rate(rating === 1 ? 0 : 1)}
          >
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d={THUMB} />
            </svg>
          </button>
          <button
            type="button"
            className="round vote"
            aria-label="No me sirvió"
            aria-pressed={rating === -1}
            onClick={() => rate(rating === -1 ? 0 : -1)}
          >
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <g transform="rotate(180 12 12)">
                <path d={THUMB} />
              </g>
            </svg>
          </button>
        </span>
      </div>
      {asking && (
        <div className="why">
          <span>¿Qué falló?</span>
          {REASONS.map((r) => (
            <button key={r} type="button" className="pill" onClick={() => rate(-1, r)}>
              {r}
            </button>
          ))}
        </div>
      )}
      {status && (
        <p className="note" role="status">
          {status}
        </p>
      )}
    </>
  );
}
