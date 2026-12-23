import { tool } from "ai";
import { z } from "zod";
import { matchesOn } from "@/lib/signals/matches";
import { dateInput } from "./dateInput";

export const getMatches = tool({
  description:
    "Partidos de fútbol que mueven la demanda en una fecha (Selección, Boca, River y finales), con su turno e importancia. " +
    "Los datos vienen de footballdata.io. bigMatch dice si hay un partido de importancia alta en cada turno.",
  inputSchema: z.object({ date: dateInput() }),
  execute: async ({ date }) => matchesOn(date),
});
