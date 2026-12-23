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
  /** Registros que se están guardando. El pedido los espera al final, así no demoran la respuesta. */
  pending?: Promise<void>[];
};
