import { describe, expect, it } from "vitest";
import { buildMatch, classifyMatch } from "./matches";

describe("classifyMatch", () => {
  it("la Selección, el Superclásico y las finales son de importancia alta", () => {
    expect(classifyMatch({ home: "Argentina", away: "Uruguay", competition: "Amistoso" })).toBe("alta");
    expect(classifyMatch({ home: "River Plate", away: "Boca Juniors", competition: "Liga Profesional" })).toBe("alta");
    expect(classifyMatch({ home: "A definir", away: "A definir", competition: "Final de la Copa Libertadores" })).toBe(
      "alta",
    );
  });

  it("las rondas anteriores a la final no cuentan como final", () => {
    for (const round of [
      "Semifinales",
      "Semi-final",
      "Quarter-finals",
      "Cuartos de final",
      "Octavos de final",
      "1/8 de final",
    ]) {
      const competition = `Copa Libertadores - ${round}`;
      expect(classifyMatch({ home: "Flamengo", away: "Palmeiras", competition }), round).toBeNull();
      expect(classifyMatch({ home: "River Plate", away: "Palmeiras", competition }), round).toBe("media");
    }
  });

  it("otro partido de Boca o River es media, el resto no cuenta", () => {
    expect(classifyMatch({ home: "Boca Juniors", away: "Platense", competition: "Copa Argentina" })).toBe("media");
    expect(classifyMatch({ home: "Genoa", away: "Udinese", competition: "Serie A" })).toBeNull();
  });
});

describe("buildMatch", () => {
  it("asigna el turno por la hora de inicio", () => {
    const m = buildMatch(
      { kickoffLocal: "2026-06-22T14:00", home: "Argentina", away: "Austria", competition: "Mundial", source: "x" },
      { mediodia: [11, 16], noche: [19, 24] },
    );
    expect(m?.shift).toBe("mediodia");
  });
});
