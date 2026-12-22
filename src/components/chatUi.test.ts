import { describe, expect, it } from "vitest";
import { checkInput, collectSources, friendlyError, inputHint, readMetadata, statusLabel, stripBold, toolLabel } from "./chatUi";

describe("checkInput", () => {
  it("rechaza un mensaje vacío o solo con espacios", () => {
    expect(checkInput("   \n ")).toEqual({ ok: false, reason: "empty" });
  });

  it("rechaza más de 1000 caracteres y dice por cuánto", () => {
    expect(checkInput("a".repeat(1003))).toEqual({ ok: false, reason: "too_long", excess: 3 });
  });

  it("acepta 1000 caracteres justos y recorta espacios", () => {
    expect(checkInput(`  ${"a".repeat(1000)}  `)).toEqual({ ok: true, text: "a".repeat(1000) });
  });
});

describe("inputHint", () => {
  it("explica el límite cuando se pasa", () => {
    expect(inputHint("a".repeat(1200), false)).toMatchObject({ bad: true });
  });

  it("avisa si intentó mandar vacío", () => {
    expect(inputHint("", true)).toEqual({ text: "Escribí un mensaje antes de enviar.", bad: true });
  });

  it("muestra el contador cerca del límite", () => {
    expect(inputHint("a".repeat(900), false)).toEqual({ text: "900 de 1.000 caracteres", bad: false });
  });
});

describe("statusLabel", () => {
  it("traduce los estados de useChat", () => {
    expect(statusLabel("submitted").state).toBe("busy");
    expect(statusLabel("streaming").text).toBe("Escribiendo");
    expect(statusLabel("error").state).toBe("bad");
    expect(statusLabel("ready").text).toBe("Listo");
  });
});

describe("toolLabel", () => {
  it("usa el texto de la tool si lo conoce", () => {
    expect(toolLabel("getForecast", "running")).toBe("Consultando el clima");
  });

  it("tiene un texto genérico para tools sin etiqueta", () => {
    expect(toolLabel("otraTool", "running")).toBe("Usando otraTool");
  });
});

describe("friendlyError", () => {
  it("muestra el mensaje del 400 de /api/chat", () => {
    expect(friendlyError(new Error(JSON.stringify({ error: "El mensaje está vacío." })))).toBe("El mensaje está vacío.");
  });

  it("no muestra HTML ni mensajes en inglés del SDK", () => {
    expect(friendlyError(new Error("<html>500</html>"))).toMatch(/probá de nuevo/);
    expect(friendlyError(new Error("Failed to fetch the chat response."))).toMatch(/probá de nuevo/);
  });
});

describe("stripBold", () => {
  it("saca los dobles asteriscos y deja el resto igual", () => {
    expect(stripBold("Son **662 pizzas**:\n- **Muzzarella:** 237")).toBe("Son 662 pizzas:\n- Muzzarella: 237");
    expect(stripBold("2 * 3 = 6")).toBe("2 * 3 = 6");
  });

  it("no deja asteriscos a medio escribir", () => {
    expect(stripBold("Son *")).toBe("Son ");
    expect(stripBold("Son **662")).toBe("Son 662");
  });
});

describe("metadata y fuentes", () => {
  it("lee la metadata y tolera mensajes sin ella", () => {
    expect(readMetadata(undefined)).toEqual({ inputTokens: null, outputTokens: null, durationMs: null, toolRuns: [] });
    expect(readMetadata({ inputTokens: 10, outputTokens: 5, durationMs: 900, toolRuns: [] }).inputTokens).toBe(10);
  });

  it("junta las fuentes sin repetir", () => {
    expect(collectSources([{ source: "a" }, { sources: ["a", "b"] }, undefined])).toEqual(["a", "b"]);
  });
});
