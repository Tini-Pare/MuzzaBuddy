import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import { isStopped, markStopped, maySaved } from "./stopped";

const message = (part?: object) =>
  ({ id: "m", role: "assistant", parts: part ? [part] : [], metadata: { a: 1 } }) as unknown as UIMessage;

describe("respuesta detenida", () => {
  it("se marca sin perder lo que ya tenía", () => {
    expect(isStopped(message())).toBe(false);
    expect(markStopped(message()).metadata).toEqual({ a: 1, stopped: true });
    expect(isStopped(markStopped(message()))).toBe(true);
  });

  it("avisa que pudo guardarse solo si se frenó durante un guardado confirmado", () => {
    const saving = { type: "tool-updateStock", toolCallId: "t", state: "input-available", input: { confirm: true } };
    expect(maySaved(message(saving))).toBe(true);
    expect(maySaved(message({ ...saving, input: { confirm: false } }))).toBe(false);
    expect(maySaved(message({ ...saving, type: "tool-predictDemand" }))).toBe(false);
  });
});
