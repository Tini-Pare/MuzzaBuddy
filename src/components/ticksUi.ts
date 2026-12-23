// Pastillas con tilde de cada respuesta (Clima, Feriados, Partidos, Demanda...),
// sin React, para poder testearlas.

export type TickState = "running" | "done" | "failed";
export type Tick = { label: string; state: TickState };
export type ToolRun = { name: string; state: string; output?: unknown };

const TOOL_LABELS: Record<string, string> = {
  getForecast: "Clima",
  getHolidays: "Feriados",
  getMatches: "Partidos",
  predictDemand: "Demanda",
  buildShoppingList: "Compras",
  getStock: "Stock",
  updateStock: "Stock",
  saveShiftSales: "Ventas",
  getDailySummary: "Resumen",
  getSalesHistory: "Historial",
};

// predictDemand consulta estas tres fuentes por su cuenta y devuelve cómo le fue con cada una.
const SIGNALS = [
  { key: "weather", label: "Clima" },
  { key: "holiday", label: "Feriados" },
  { key: "matches", label: "Partidos" },
] as const;

type Signals = Partial<Record<(typeof SIGNALS)[number]["key"], { ok?: boolean }>>;
// Si se predijo el día completo, las fuentes vienen adentro de cada turno.
type Result = { ok?: boolean; signals?: Signals; shifts?: { signals?: Signals }[] } | null | undefined;

function runState(run: ToolRun, messageDone: boolean): TickState {
  if (run.state === "output-available") return (run.output as Result)?.ok === false ? "failed" : "done";
  // Si la respuesta ya cerró y la tool no terminó (se frenó o se cortó), no va a terminar.
  return run.state === "output-error" || messageDone ? "failed" : "running";
}

function ticksOf(run: ToolRun, messageDone: boolean): Tick[] {
  const state = runState(run, messageDone);
  const own = { label: TOOL_LABELS[run.name] ?? run.name, state };
  if (run.name !== "predictDemand") return [own];
  if (state === "running") return [...SIGNALS.map(({ label }) => ({ label, state })), own];
  const result = run.output as Result;
  const consulted = (result?.shifts ?? [result]).flatMap((r) => (r?.signals ? [r.signals] : []));
  // Si la predicción falló entera no sabemos qué pasó con cada fuente: no se inventa un estado.
  return [
    ...SIGNALS.flatMap(({ key, label }): Tick[] => {
      const found = consulted.flatMap((s) => s[key] ?? []);
      return found.length ? [{ label, state: found.some((s) => s.ok === false) ? "failed" : "done" }] : [];
    }),
    own,
  ];
}

const PRIORITY: Record<TickState, number> = { done: 0, failed: 1, running: 2 };

/**
 * Una pastilla por dato, en el orden en que se pidieron. Si un dato se consultó más de
 * una vez queda una sola: gira mientras falte alguna consulta y avisa si alguna falló.
 */
export function toolTicks(runs: ToolRun[], messageDone: boolean): Tick[] {
  const byLabel = new Map<string, TickState>();
  for (const { label, state } of runs.flatMap((r) => ticksOf(r, messageDone))) {
    const previous = byLabel.get(label);
    if (previous === undefined || PRIORITY[state] > PRIORITY[previous]) byLabel.set(label, state);
  }
  return [...byLabel].map(([label, state]) => ({ label, state }));
}
