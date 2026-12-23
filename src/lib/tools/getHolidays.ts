import { tool } from "ai";
import { z } from "zod";
import { holidayOn } from "@/lib/signals/holidays";
import { dateInput } from "./dateInput";

export const getHolidays = tool({
  description:
    "Dice si una fecha es feriado nacional en Argentina y cuál, según Nager.Date. " +
    "Los feriados cambian cuánto y qué se vende (por ejemplo, más napolitana). " +
    "Si falla, tomá el día como no feriado y avisalo.",
  inputSchema: z.object({ date: dateInput() }),
  execute: async ({ date }) => holidayOn(date),
});
