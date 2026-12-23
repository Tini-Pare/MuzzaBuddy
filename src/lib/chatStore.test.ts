import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import { conversationTitle } from "./chatStore";

const msg = (role: UIMessage["role"], text: string): UIMessage => ({ id: text, role, parts: [{ type: "text", text }] });

describe("conversationTitle", () => {
  it("usa el primer mensaje del usuario", () => {
    expect(conversationTitle([msg("user", "¿Cómo viene el viernes?"), msg("assistant", "Bien")])).toBe(
      "¿Cómo viene el viernes?",
    );
  });

  it("recorta los mensajes largos y junta los espacios", () => {
    const title = conversationTitle([msg("user", `hola   ${"a".repeat(100)}`)]);
    expect(title).toHaveLength(60);
    expect(title?.endsWith("…")).toBe(true);
    expect(title?.startsWith("hola a")).toBe(true);
  });

  it("devuelve null si todavía no hay mensajes del usuario", () => {
    expect(conversationTitle([])).toBeNull();
  });
});
