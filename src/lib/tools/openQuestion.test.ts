import { describe, expect, it } from "vitest";
import { withOpenQuestion } from "./openQuestion";

const christmas = { ok: true, specialDay: "Navidad" };

describe("withOpenQuestion", () => {
  it("en una fiesta agrega la pregunta, una sola vez por fiesta", () => {
    expect(withOpenQuestion(christmas).finalQuestion).toBe("¿Abren en Navidad? ¿En qué turnos?");
    expect(withOpenQuestion({ ok: true, shifts: [christmas, christmas] }).finalQuestion).toContain("en Navidad?");
    const days = [{ specialDay: "Nochebuena" }, christmas, {}];
    expect(withOpenQuestion({ ok: true, days }).finalQuestion).toContain("Nochebuena y Navidad");
  });

  it("no repite lo que ya preguntó en la charla, pero sí pregunta por otra fiesta", () => {
    const asked = [{ role: "assistant" as const, content: "Son 126. ¿Abren en Navidad? ¿En qué turnos?" }];
    expect(withOpenQuestion(christmas, false, asked)).toBe(christmas);
    const days = [christmas, { specialDay: "Año Nuevo" }];
    expect(withOpenQuestion({ ok: true, days }, false, asked).finalQuestion).toBe(
      "¿Abren en Año Nuevo? ¿En qué turnos?",
    );
    // Nombrarla sin preguntar no alcanza.
    const named = [{ role: "assistant" as const, content: "Es Navidad: vale solo si abren." }];
    expect(withOpenQuestion(christmas, false, named)).toHaveProperty("finalQuestion");
  });

  it("no pregunta si ya dijeron que abren, si es un día común o si falló", () => {
    expect(withOpenQuestion(christmas, true)).toBe(christmas);
    expect(withOpenQuestion({ ok: true, specialDay: null })).not.toHaveProperty("finalQuestion");
    expect(withOpenQuestion({ ok: false, reason: "x" })).toEqual({ ok: false, reason: "x" });
  });
});
