import { describe, expect, it } from "vitest";
import { specialDay } from "./specialDays";

describe("specialDay", () => {
  it("reconoce las fiestas de cualquier año, y solo los turnos que cambian", () => {
    expect(specialDay("2026-12-24", "noche")).toBe("Nochebuena");
    expect(specialDay("2026-12-24", "mediodia")).toBeNull();
    expect(specialDay("2027-12-25", "mediodia")).toBe("Navidad");
    expect(specialDay("2027-01-01", "noche")).toBe("Año Nuevo");
    expect(specialDay("2026-12-26", "noche")).toBeNull();
  });
});
