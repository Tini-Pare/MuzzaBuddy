import { describe, expect, it } from "vitest";
import { hoursProblem, RestaurantSettings } from "./restaurant";

describe("hoursProblem", () => {
  it("acepta turnos en orden, también si se tocan", () => {
    expect(hoursProblem({ mediodia: [11, 16], noche: [19, 24] })).toBeNull();
    expect(hoursProblem({ mediodia: [10, 18], noche: [18, 23] })).toBeNull();
  });

  it("rechaza un turno al revés o vacío y turnos que se pisan", () => {
    expect(hoursProblem({ mediodia: [16, 11], noche: [19, 24] })).toMatch(/mediodía/);
    expect(hoursProblem({ mediodia: [11, 16], noche: [20, 20] })).toMatch(/noche/);
    expect(hoursProblem({ mediodia: [11, 20], noche: [19, 24] })).toMatch(/antes/);
  });
});

describe("RestaurantSettings", () => {
  const ok = { address: "Palermo, CABA", lat: -34.6, lon: -58.4, hours: { mediodia: [11, 16], noche: [19, 24] } };
  it("rechaza coordenadas imposibles y horas que no son enteras", () => {
    expect(RestaurantSettings.safeParse(ok).success).toBe(true);
    expect(RestaurantSettings.safeParse({ ...ok, lat: 120 }).success).toBe(false);
    expect(RestaurantSettings.safeParse({ ...ok, hours: { mediodia: [11.5, 16], noche: [19, 24] } }).success).toBe(
      false,
    );
  });
});
