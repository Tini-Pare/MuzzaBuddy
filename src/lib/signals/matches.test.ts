import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearFootballCache } from "@/lib/clients/footballData";
import { matchesOn, unixToBuenosAires } from "./matches";

beforeEach(() => {
  clearFootballCache();
  vi.stubEnv("FOOTBALLDATA_API_KEY", "clave-de-prueba");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const match = (unix: number, home: string, away: string, league = "Argentina Copa Argentina") => ({
  match_id: unix, match_date: "2026-12-27", date_unix: unix, status: "incomplete",
  league: { name: league, competition_name: null }, home_team: { team_name: home }, away_team: { team_name: away },
});
// 2026-12-27 23:30 UTC = 20:30 en Buenos Aires
const NIGHT = Date.parse("2026-12-27T23:30:00Z") / 1000;

describe("unixToBuenosAires", () => {
  it("resta 3 horas", () => {
    expect(unixToBuenosAires(NIGHT)).toBe("2026-12-27T20:30");
  });
});

describe("matchesOn", () => {
  it("manda la clave y marca el Superclásico en el turno noche", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({ data: [match(NIGHT, "Boca Juniors", "River Plate"), match(NIGHT, "Genoa", "Udinese", "Italy Serie A")] }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await matchesOn("2026-12-27");
    expect(result).toMatchObject({ ok: true, bigMatch: { mediodia: false, noche: true } });
    if (result.ok) expect(result.matches).toHaveLength(1);
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: "Bearer clave-de-prueba" });
  });

  it("sin clave no llama a la API", async () => {
    vi.stubEnv("FOOTBALLDATA_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await matchesOn("2026-12-27")).toMatchObject({ ok: false, reason: "falta configurar FOOTBALLDATA_API_KEY" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explica una clave rechazada y un límite agotado", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    expect(await matchesOn("2026-12-27")).toMatchObject({ ok: false, reason: "footballdata.io rechazó la clave" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 429 })));
    expect(await matchesOn("2026-12-28")).toMatchObject({ ok: false, reason: "se alcanzó el límite de uso de la API" });
  });
});
