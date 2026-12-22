import { toolTicks, type TickState, type ToolRun } from "./ticksUi";

// El dibujo no alcanza para un lector de pantalla.
const SPOKEN: Record<TickState, string> = { running: ": consultando", done: ": listo", failed: "" };

/** Qué consultó MuzzaBot: cada pastilla gira, y termina en tilde o en "!" si falló. */
export function ToolTicks({ runs, done }: { runs: ToolRun[]; done: boolean }) {
  const ticks = toolTicks(runs, done);
  if (ticks.length === 0) return null;
  return (
    // "still": al abrir una conversación vieja los tildes ya están, no se vuelven a dibujar.
    <div className={done ? "tools still" : "tools"}>
      {ticks.map(({ label, state }) => (
        <span key={label} className={`tool in ${state === "done" ? "ok" : state === "failed" ? "no" : ""}`}>
          <span className="o" aria-hidden="true">
            {state === "failed" && "!"}
            {state === "done" && (
              <svg className="i" viewBox="0 0 24 24">
                <path className="ck" pathLength="1" d="M5 13l5 5L20 7" />
              </svg>
            )}
          </span>
          <span>
            {state === "failed" ? `${label} sin respuesta` : label}
            <span className="sr">{SPOKEN[state]}</span>
          </span>
        </span>
      ))}
    </div>
  );
}
