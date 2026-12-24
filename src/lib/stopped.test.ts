import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import { closeStopped, isStopped, markStopped, maySaved } from "./stopped";

const message = (part?: object) =>
  ({ id: "m", role: "assistant", parts: part ? [part] : [], metadata: { a: 1 } }) as unknown as UIMessage;

const user: UIMessage = { id: "u", role: "user", parts: [{ type: "text", text: "hola" }] };

describe("respuesta detenida", () => {
  it("se marca sin perder lo que ya tenía", () => {
    expect(isStopped(message())).toBe(false);
    const [question, answer] = markStopped([user, message({ type: "text", text: "Son 30" })]);
    expect(answer.metadata).toEqual({ a: 1, stopped: true });
    expect(isStopped(question)).toBe(false);
  });

  it("si la respuesta no llegó a empezar, la descarta y marca la pregunta", () => {
    for (const all of [[user], [user, message()], [user, message({ type: "step-start" })]]) {
      expect(markStopped(all)).toEqual([{ ...user, metadata: { stopped: true } }]);
    }
  });

  it("para el modelo cierra la pregunta frenada, salvo que sea la que hay que contestar", () => {
    const stopped = { ...user, metadata: { stopped: true } };
    const next: UIMessage = { ...user, id: "u2" };
    const closed = closeStopped([stopped, next]);
    expect(closed.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(closed[0]).toBe(stopped);
    expect(closed[1].parts).toEqual([{ type: "text", text: expect.stringContaining("frenó") }]);
    expect(closeStopped([next, stopped])).toEqual([next, stopped]);
    const partial = { ...message({ type: "text", text: "Son 30" }), metadata: { stopped: true } };
    expect(closeStopped([user, partial, next])).toEqual([user, partial, next]);
  });

  it("avisa que pudo guardarse solo si se frenó durante un guardado confirmado", () => {
    const saving = { type: "tool-updateStock", toolCallId: "t", state: "input-available", input: { confirm: true } };
    expect(maySaved(message(saving))).toBe(true);
    expect(maySaved(message({ ...saving, input: { confirm: false } }))).toBe(false);
    expect(maySaved(message({ ...saving, type: "tool-predictDemand" }))).toBe(false);
  });
});
