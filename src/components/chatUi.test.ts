import { describe, expect, it } from "vitest";
import {
  checkInput,
  collectSources,
  friendlyError,
  inputHint,
  isComplete,
  isUserScrollingUp,
  joinTexts,
  nextScrollTop,
  readMetadata,
  splitWords,
  statusLabel,
  stripBold,
  suggestions,
  withoutRepeatedCards,
} from "./chatUi";

describe("suggestions", () => {
  it("pregunta por el último turno con ventas, y por anoche si no se sabe cuál es", () => {
    const closing = (last: Parameters<typeof suggestions>[0]) => suggestions(last).at(-1);
    expect(closing({ date: "2026-12-23", shift: "noche" })).toBe(
      "¿Cómo nos fue el miércoles 23/12 a la noche contra lo previsto?",
    );
    expect(closing({ date: "2026-12-24", shift: "mediodia" })).toContain("el jueves 24/12 al mediodía");
    expect(closing(null)).toContain("anoche");
  });
});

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

describe("isComplete", () => {
  it("marca como completa solo una respuesta con texto que llegó al cierre", () => {
    expect(isComplete({ durationMs: 900 }, "Van 39 pizzas.")).toBe(true);
    expect(isComplete(undefined, "Van 39 piz")).toBe(false);
    expect(isComplete({ durationMs: 900 }, "")).toBe(false);
  });
});

describe("statusLabel", () => {
  it("traduce los estados de useChat", () => {
    expect(statusLabel("submitted")).toBe("Pensando");
    expect(statusLabel("streaming")).toBe("Escribiendo");
    expect(statusLabel("error")).toBe("Algo falló");
    expect(statusLabel("ready")).toBe("Listo");
  });
});

describe("friendlyError", () => {
  it("muestra el mensaje del 400 de /api/chat", () => {
    expect(friendlyError(new Error(JSON.stringify({ error: "El mensaje está vacío." })))).toBe(
      "El mensaje está vacío.",
    );
  });

  it("no muestra HTML ni mensajes en inglés del SDK", () => {
    expect(friendlyError(new Error("<html>500</html>"))).toMatch(/probá de nuevo/);
    expect(friendlyError(new Error("Failed to fetch the chat response."))).toMatch(/probá de nuevo/);
  });
});

describe("joinTexts", () => {
  it("no repite un texto que el modelo mandó dos veces, ni mientras se escribe", () => {
    expect(joinTexts(["No calculo cadetes.", "No calculo cadetes."])).toBe("No calculo cadetes.");
    expect(joinTexts(["No calculo cadetes.", "No calc"])).toBe("No calculo cadetes.");
  });

  it("separa dos textos distintos y saltea los vacíos", () => {
    expect(joinTexts(["Lo reviso.", "", "Son 448 pizzas."])).toBe("Lo reviso.\n\nSon 448 pizzas.");
    expect(joinTexts([])).toBe("");
  });
});

describe("splitWords", () => {
  it("no pierde ni cambia nada del texto", () => {
    const text = "\nSon 662 pizzas:\n\n- Muzzarella: 237  \n";
    expect(splitWords(text).join("")).toBe(text);
    expect(splitWords("")).toEqual([]);
  });

  it("al crecer el texto, las palabras anteriores quedan en su lugar", () => {
    const text = "Son 662 pizzas:\n- Muzzarella: 237";
    const all = splitWords(text).map((w) => w.trim());
    for (let i = 1; i <= text.length; i++) {
      const words = splitWords(text.slice(0, i)).map((w) => w.trim());
      expect(words.slice(0, -1)).toEqual(all.slice(0, words.length - 1));
    }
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
    expect(readMetadata(undefined)).toEqual({
      inputTokens: null,
      cachedTokens: null,
      outputTokens: null,
      durationMs: null,
      toolRuns: [],
    });
    expect(readMetadata({ inputTokens: 10, outputTokens: 5, durationMs: 900, toolRuns: [] }).inputTokens).toBe(10);
  });

  it("junta las fuentes sin repetir", () => {
    expect(collectSources([{ source: "a" }, { sources: ["a", "b"] }, undefined])).toEqual(["a", "b"]);
  });

  it("no cita la fuente de una consulta que falló", () => {
    expect(
      collectSources([
        { ok: false, reason: "sin cupo", source: "partidos" },
        { ok: true, source: "clima" },
      ]),
    ).toEqual(["clima"]);
  });
});

describe("withoutRepeatedCards", () => {
  const part = (toolCallId: string, output: object, type = "tool-predictDemand", state = "output-available") => ({
    toolCallId,
    type,
    state,
    output,
  });
  const ids = (parts: ReturnType<typeof part>[]) => withoutRepeatedCards(parts).map((p) => p.toolCallId);

  it("de dos tarjetas iguales deja la primera, aunque cambie lo que no se ve", () => {
    expect(
      ids([part("1", { ok: true, total: 57 }), part("2", { ok: true, total: 57, finalQuestion: "¿Abren?" })]),
    ).toEqual(["1"]);
    const lists = ["a", "b"].map((listId) => part(listId, { ok: true, listId }, "tool-buildShoppingList"));
    expect(ids(lists)).toEqual(["a"]);
  });

  it("no toca las que muestran otra cosa ni las que no terminaron", () => {
    const parts = [
      part("1", { ok: true, total: 57 }),
      part("2", { ok: true, total: 60 }),
      part("3", { ok: true, total: 57 }, "tool-getStock"),
      part("4", {}, "tool-getStock", "input-available"),
      part("5", {}, "tool-getStock", "input-available"),
    ];
    expect(ids(parts)).toEqual(["1", "2", "3", "4", "5"]);
  });
});

describe("seguir el final del chat", () => {
  it("se acerca de a poco y llega justo", () => {
    let [top, frames] = [0, 0];
    for (; top < 500; frames++) top = nextScrollTop(top, 500 - top);
    expect(top).toBe(500);
    expect(frames).toBeGreaterThan(5);
    expect(frames).toBeLessThan(60);
  });

  it("deja de seguir si la persona sube, no si se achicó el contenido", () => {
    expect(isUserScrollingUp(400, 380, 20)).toBe(true);
    expect(isUserScrollingUp(400, 420, 80)).toBe(false);
    expect(isUserScrollingUp(400, 300, 0)).toBe(false);
  });
});
