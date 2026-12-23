import { describe, expect, it } from "vitest";
import { buildInstructions } from "./system";

describe("buildInstructions", () => {
  it("da la fecha de hoy y el calendario en hora de Buenos Aires", () => {
    // En UTC ya es 24, acá todavía es 23.
    const text = buildInstructions(new Date("2026-12-24T01:00:00Z"), ["Muzzarella"], null);
    expect(text).toContain("Hoy es miércoles 23/12 (2026-12-23)");
    expect(text).toContain("jueves 24/12 = 2026-12-24, viernes 25/12 = 2026-12-25");
  });
});
