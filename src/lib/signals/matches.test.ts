import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSportsCache } from "@/lib/clients/theSportsDb";
import { matchesOn } from "./matches";

vi.mock("@/lib/data/matchStore", () => ({
  loadStoredMatches: vi.fn().mockRejectedValue(new Error("sin base")),
}));

beforeEach(() => clearSportsCache());
afterEach(() => vi.unstubAllGlobals());

describe("matchesOn", () => {
  const event = (strTimestamp: string, home: string, away: string, strLeague = "Liga Profesional") => ({
    idEvent: home + strTimestamp, strTimestamp, strHomeTeam: home, strAwayTeam: away, strLeague, strEvent: `${home} vs ${away}`,
  });

  it("encuentra el Superclásico del día y lo marca en el turno noche aunque la base falle", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () =>
      Response.json({ events: [event("2026-12-27T23:30:00", "Boca Juniors", "River Plate"), event("2027-01-05T20:00:00", "Boca Juniors", "Tigre")] }),
    ));
    const result = await matchesOn("2026-12-27");
    expect(result).toMatchObject({ ok: true, bigMatch: { mediodia: false, noche: true } });
    if (!result.ok) return;
    expect(result.matches).toHaveLength(1); // los tres equipos devuelven el mismo partido
    expect(result.matches[0]).toMatchObject({ kickoffLocal: "2026-12-27T20:30", importance: "alta" });
    expect(result.warnings[0]).toContain("base");
  });

  it("si fallan todas las fuentes devuelve ok: false", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
    expect(await matchesOn("2026-12-27")).toMatchObject({ ok: false });
  });
});
