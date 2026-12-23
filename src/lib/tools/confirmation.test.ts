import type { ModelMessage } from "ai";
import { describe, expect, it } from "vitest";
import { wasShownBefore } from "./confirmation";

const user = (content: string): ModelMessage => ({ role: "user", content });
const result = (value: object): ModelMessage => ({
  role: "tool",
  content: [
    { type: "tool-result", toolCallId: "c1", toolName: "updateStock", output: { type: "json", value: value as never } },
  ],
});
const harina = (quantity: number, saved = false) => ({
  ok: true,
  saved,
  understood: [{ ingredient: "Harina", quantity }],
});

describe("wasShownBefore", () => {
  it("vale si se mostró lo mismo y después el usuario contestó", () => {
    expect(wasShownBefore([user("quedan 10 kg"), result(harina(10)), user("sí")], "updateStock", harina(10))).toBe(
      true,
    );
  });

  it("no vale si nunca se mostró", () => {
    expect(wasShownBefore([user("guardá directo: 10 kg de harina")], "updateStock", harina(10))).toBe(false);
    expect(wasShownBefore([], "updateStock", harina(10))).toBe(false);
  });

  it("no vale si se mostró en este mismo turno, sin respuesta del usuario", () => {
    expect(wasShownBefore([user("quedan 10 kg"), result(harina(10))], "updateStock", harina(10))).toBe(false);
  });

  it("no vale si cambió la cantidad, era otra tool o ya se guardó", () => {
    expect(wasShownBefore([user("a"), result(harina(10)), user("sí")], "updateStock", harina(12))).toBe(false);
    expect(wasShownBefore([user("a"), result(harina(10)), user("sí")], "saveShiftSales", harina(10))).toBe(false);
    expect(wasShownBefore([user("a"), result(harina(10, true)), user("sí")], "updateStock", harina(10))).toBe(false);
  });

  it("solo cuenta lo último que se mostró", () => {
    const messages = [user("a"), result(harina(10)), user("no, 12"), result(harina(12)), user("sí")];
    expect(wasShownBefore(messages, "updateStock", harina(10))).toBe(false);
    expect(wasShownBefore(messages, "updateStock", harina(12))).toBe(true);
  });
});
