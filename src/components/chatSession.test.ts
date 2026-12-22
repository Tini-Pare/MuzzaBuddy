import { describe, expect, it, vi } from "vitest";
import {
  forgetChat,
  getDebugOpen,
  pendingChat,
  preloadChat,
  recallChat,
  recallRating,
  rememberChat,
  rememberRating,
  setDebugOpen,
  setOutbox,
  subscribeDebug,
  takeOutbox,
} from "./chatSession";

const chat = () => ({ messages: [], feedback: {} });

describe("conversaciones recientes", () => {
  it("guarda las últimas 10 y saca la que hace más que no se usa", () => {
    for (let i = 0; i < 10; i++) rememberChat(`c${i}`, chat());
    rememberChat("c0", chat()); // c0 se volvió a usar: la más vieja pasa a ser c1
    rememberChat("c10", chat());
    expect(recallChat("c0")).not.toBeNull();
    expect(recallChat("c1")).toBeNull();
    expect(recallChat("c10")).not.toBeNull();
  });

  it("olvida una conversación eliminada", () => {
    rememberChat("x", chat());
    forgetChat("x");
    expect(recallChat("x")).toBeNull();
  });
});

describe("precarga", () => {
  const message = { id: "m1", role: "user", parts: [] };

  it("pide una sola vez y guarda el resultado", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => Response.json({ messages: [message], feedback: {} }));
    vi.stubGlobal("fetch", fetchMock);
    preloadChat("p1");
    preloadChat("p1");
    await pendingChat("p1");
    preloadChat("p1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(recallChat("p1")?.messages).toEqual([message]);
    vi.unstubAllGlobals();
  });

  it("si falla no guarda nada y se puede volver a intentar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sin red")));
    preloadChat("p2");
    expect(await pendingChat("p2")).toBeNull();
    expect(recallChat("p2")).toBeNull();
    expect(pendingChat("p2")).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("mensaje en espera", () => {
  it("lo toma una sola vez, y solo la conversación a la que iba", () => {
    setOutbox({ to: "a", text: "hola" });
    expect(takeOutbox("b")).toBeNull();
    expect(takeOutbox("a")).toBe("hola");
    expect(takeOutbox("a")).toBeNull();
  });
});

describe("calificaciones", () => {
  it("la de esta sesión le gana a la del servidor, también si se sacó", () => {
    const feedback = { m: { rating: 1 as const, comment: null } };
    expect(recallRating("m", feedback)).toBe(1);
    rememberRating("m", 0);
    expect(recallRating("m", feedback)).toBe(0);
    expect(recallRating("otro", feedback)).toBe(0);
  });
});

describe("panel de debug", () => {
  it("avisa los cambios hasta que se desuscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeDebug(listener);
    setDebugOpen(true);
    expect(getDebugOpen()).toBe(true);
    unsubscribe();
    setDebugOpen(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
