import { simulateReadableStream, type UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const saveMessages = vi.fn();
const pending: Promise<unknown>[] = [];
let model: MockLanguageModelV4;

vi.mock("@ai-sdk/openai", () => ({ openai: () => model }));
vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => pending.push(task()) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ OPENAI_MODEL: "prueba" }) }));
vi.mock("@/lib/chatStore", () => ({
  saveMessages: (...args: unknown[]) => saveMessages(...args),
  saveStopped: vi.fn(),
}));
vi.mock("@/lib/titles", () => ({ giveFormalTitle: async () => {} }));
vi.mock("@/lib/data/history", () => ({ loadHistory: async () => [] }));
vi.mock("@/lib/data/sales", () => ({ loadProducts: async () => [] }));
vi.mock("@/lib/data/restaurant", () => ({ loadRestaurant: async () => null }));

const question: UIMessage = { id: "u1", role: "user", parts: [{ type: "text", text: "Hola" }] };

/** Manda la pregunta, lee la respuesta entera y espera a que quede guardada. */
async function ask() {
  const body = JSON.stringify({ id: "00000000-0000-4000-8000-0000000000aa", messages: [question] });
  const res = await POST(new Request("http://localhost/api/chat", { method: "POST", body }));
  const text = await res.text();
  await Promise.all(pending);
  return text;
}

/** Los mensajes del último guardado: el que se hace al terminar la respuesta. */
const lastSaved = () => saveMessages.mock.calls.at(-1)![1] as UIMessage[];

beforeEach(() => {
  pending.length = 0;
  saveMessages.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("POST /api/chat", () => {
  it("guarda la pregunta y la respuesta", async () => {
    model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "text-start", id: "t" },
            { type: "text-delta", id: "t", delta: "Buenas" },
            { type: "text-end", id: "t" },
            {
              type: "finish",
              finishReason: { unified: "stop", raw: "stop" },
              usage: {
                inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: 1, text: 1, reasoning: 0 },
              },
            },
          ],
        }),
      }),
    });
    await ask();
    expect(lastSaved().map((m) => m.role)).toEqual(["user", "assistant"]);
  });

  it("si falla el modelo avisa y no guarda una respuesta vacía", async () => {
    model = new MockLanguageModelV4({
      doStream: async () => {
        throw new Error("OpenAI no responde");
      },
    });
    expect(await ask()).toContain('"type":"error"');
    expect(lastSaved()).toEqual([question]);
  });
});
