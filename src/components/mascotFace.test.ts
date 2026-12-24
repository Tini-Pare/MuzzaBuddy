import { describe, expect, it } from "vitest";
import { faceShift } from "./mascotFace";

describe("faceShift", () => {
  it("mira hacia donde está el cursor", () => {
    const { x, y } = faceShift(-300, 400);
    expect(x).toBeCloseTo(-3);
    expect(y).toBeCloseTo(4);
  });

  it("no se pasa del máximo por más lejos que esté", () => {
    expect(faceShift(5000, 0)).toEqual({ x: 5, y: 0 });
  });

  it("con el cursor encima mira al frente", () => {
    expect(faceShift(0, 0)).toEqual({ x: 0, y: 0 });
    expect(faceShift(14, 0).x).toBeCloseTo(0.5);
  });
});
