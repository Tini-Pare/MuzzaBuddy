import type { UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { giveFormalTitle } from "./titles";

const replaceTitle = vi.hoisted(() => vi.fn());
vi.mock("@/lib/chatStore", async (original) => ({
  ...(await original<typeof import("@/lib/chatStore")>()),
  replaceTitle,
}));

const ASK = "che cómo viene el viernes?";
const messages: UIMessage[] = [{ id: "1", role: "user", parts: [{ type: "text", text: ASK }] }];

const modelThatSays = (text: string) =>
  new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    }),
  });

beforeEach(() => {
  replaceTitle.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("giveFormalTitle", () => {
  it("reemplaza el título provisorio por el del modelo", async () => {
    await giveFormalTitle(modelThatSays('{"title":"Pronóstico del viernes"}'), "c1", messages);
    expect(replaceTitle).toHaveBeenCalledWith("c1", ASK, "Pronóstico del viernes");
  });

  it("le pasa al modelo la fecha de hoy y la de los días cercanos", async () => {
    const model = modelThatSays('{"title":"Pronóstico del viernes 25/12"}');
    await giveFormalTitle(model, "c1", messages, new Date("2026-12-24T01:00:00Z")); // acá todavía es 23
    const prompt = JSON.stringify(model.doGenerateCalls[0].prompt);
    expect(prompt).toContain("Hoy es miércoles 23/12");
    expect(prompt).toContain("viernes 25/12");
  });

  it("corrige el día si el modelo repite uno que no corresponde a la fecha", async () => {
    const ask = "cuánto vendo el sábado 27/12";
    const model = modelThatSays('{"title":"Pronóstico del sábado 27/12"}');
    const asked: UIMessage[] = [{ id: "1", role: "user", parts: [{ type: "text", text: ask }] }];
    await giveFormalTitle(model, "c1", asked, new Date("2026-12-23T15:00:00Z"));
    expect(JSON.stringify(model.doGenerateCalls[0].prompt)).toContain("cae domingo, no sábado");
    expect(replaceTitle).toHaveBeenCalledWith("c1", ask, "Pronóstico del domingo 27/12");
  });

  it("deja el provisorio si el título no pasa el schema", async () => {
    await giveFormalTitle(modelThatSays('{"title":"  "}'), "c1", messages);
    await giveFormalTitle(modelThatSays(JSON.stringify({ title: "a".repeat(61) })), "c1", messages);
    expect(replaceTitle).not.toHaveBeenCalled();
  });

  it("no lanza si falla el modelo o la base", async () => {
    const broken = new MockLanguageModelV4({ doGenerate: async () => Promise.reject(new Error("sin OpenAI")) });
    await expect(giveFormalTitle(broken, "c1", messages)).resolves.toBeUndefined();
    replaceTitle.mockRejectedValue(new Error("sin base"));
    await expect(giveFormalTitle(modelThatSays('{"title":"Hola"}'), "c1", messages)).resolves.toBeUndefined();
  });
});
