import { describe, expect, it } from "vitest";
import { buildMatch, classifyMatch, dedupeMatches, utcToBuenosAires } from "./matches";

describe("classifyMatch", () => {
  it("la Selección, el Superclásico y las finales son de importancia alta", () => {
    expect(classifyMatch({ home: "Argentina", away: "Uruguay", competition: "Amistoso" })).toBe("alta");
    expect(classifyMatch({ home: "River Plate", away: "Boca Juniors", competition: "Liga Profesional" })).toBe("alta");
    expect(classifyMatch({ home: "A definir", away: "A definir", competition: "Final de la Copa Libertadores" })).toBe("alta");
  });

  it("otro partido de Boca o River es media, el resto no cuenta", () => {
    expect(classifyMatch({ home: "Boca Juniors", away: "Platense", competition: "Copa Argentina" })).toBe("media");
    expect(classifyMatch({ home: "Genoa", away: "Udinese", competition: "Serie A" })).toBeNull();
  });
});

describe("horarios", () => {
  it("pasa de UTC a hora de Buenos Aires", () => {
    expect(utcToBuenosAires("2026-12-20T22:30:00")).toBe("2026-12-20T19:30");
    expect(utcToBuenosAires("2027-01-20T00:00:00")).toBe("2027-01-19T21:00");
  });

  it("asigna el turno por la hora de inicio", () => {
    const m = buildMatch({ kickoffLocal: "2026-06-22T14:00", home: "Argentina", away: "Austria", competition: "Mundial", source: "x" });
    expect(m?.shift).toBe("mediodia");
  });
});

describe("dedupeMatches", () => {
  it("no repite un partido que viene de dos fuentes", () => {
    const a = buildMatch({ kickoffLocal: "2026-06-22T14:00", home: "Argentina", away: "Austria", competition: "Mundial", source: "api" })!;
    const b = { ...a, home: "Austria", away: "Argentina", source: "tabla" };
    expect(dedupeMatches([a, b])).toEqual([a]);
  });
});
