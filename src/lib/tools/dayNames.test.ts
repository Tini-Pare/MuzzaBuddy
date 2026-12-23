import { tool } from "ai";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { withDayNames } from "./dayNames";

const wrong = [{ date: "2027-08-15", note: "El 15/8/2027 cae domingo, no sábado." }];
const run = (output: object, date = "2027-08-15") => {
  const t = tool({ description: "x", inputSchema: z.object({ date: z.string() }), execute: async () => output });
  return withDayNames(t, wrong).execute!({ date }, { toolCallId: "c", messages: [] } as never);
};

describe("withDayNames", () => {
  it("agrega el día de la semana y el aviso de la fecha pedida", async () => {
    expect(await run({ ok: true, date: "2027-08-15", warnings: ["Sin clima"] })).toEqual({
      ok: true,
      date: "2027-08-15",
      dayName: "domingo",
      warnings: [wrong[0].note, "Sin clima"],
    });
  });

  it("no avisa en otra fecha ni toca un resultado que falló", async () => {
    expect(await run({ ok: true, date: "2026-12-25" }, "2026-12-25")).toEqual({
      ok: true,
      date: "2026-12-25",
      dayName: "viernes",
    });
    expect(await run({ ok: false, reason: "x" })).toEqual({ ok: false, reason: "x" });
  });
});
