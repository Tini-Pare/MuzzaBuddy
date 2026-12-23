import type { WrongDay } from "@/lib/domain/askedDates";

/** Lo que una tool tardó y cómo terminó, para el panel de debug y los logs. */
export type ToolRun = {
  toolCallId: string;
  toolName: string;
  status: "ok" | "error";
  latencyMs: number;
};

/** Datos del pedido que algunas tools necesitan y que no deciden el modelo ni el usuario. */
export type ToolContext = {
  conversationId: string | null;
  /** Se llena a medida que corren las tools. */
  runs?: ToolRun[];
  /** Fechas del mensaje con el día de la semana equivocado. */
  wrongDays?: WrongDay[];
  /** Tools en curso y sus registros. El pedido las espera al final: no demoran la respuesta y, si se frena, un guardado empezado termina. */
  pending?: Promise<void>[];
};
