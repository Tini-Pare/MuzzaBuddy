import { tool } from "ai";
import { z } from "zod";
import { matchesOn } from "@/lib/signals/matches";

export const getMatches = tool({
  description:
    "Partidos de fútbol que mueven la demanda en una fecha (Selección, Boca, River y finales), con su turno e importancia. " +
    "Junta TheSportsDB y los partidos cargados a mano. bigMatch dice si hay un partido de importancia alta en cada turno.",
  inputSchema: z.object({ date: z.iso.date().describe("Fecha, formato YYYY-MM-DD") }),
  execute: async ({ date }) => matchesOn(date),
});
