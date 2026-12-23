import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearFootballFailures } from "@/lib/clients/footballData";
import { matchesOn, unixToBuenosAires } from "./matches";

const loadRestaurant = vi.fn();
vi.mock("@/lib/data/restaurant", () => ({ loadRestaurant: () => loadRestaurant() }));

beforeEach(() => {
  clearFootballFailures();
  loadRestaurant.mockReset().mockResolvedValue({ hours: { mediodia: [11, 16], noche: [19, 24] } });
  vi.stubEnv("FOOTBALLDATA_API_KEY", "clave-de-prueba");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// Misma forma que la respuesta real de /matches/date/:date (sin los campos que no usamos).
const match = (unix: number, home: string, away: string, league = "Argentina Copa Argentina") => ({
  match_id: unix,
  match_date: new Date(unix * 1000).toISOString().slice(0, 19).replace("T", " "),
  date_unix: unix,
  status: "incomplete",
  league: { league_id: 1, name: league, country: "Argentina", competition_name: "Copa Argentina" },
  home_team: { team_id: 1, team_name: home, team_logo: "" },
  away_team: { team_id: 2, team_name: away, team_logo: "" },
});
const apiResponse = (date: string, matches: unknown[]) =>
  Response.json({ success: true, data: { date, matches }, meta: { plan: "free" } });
/** Responde como la API: cada partido aparece solo en su día UTC. */
const fakeApi = (matches: ReturnType<typeof match>[]) =>
  vi.fn().mockImplementation(async (url: string) => {
    const date = new URL(url).pathname.split("/").at(-1)!;
    return apiResponse(
      date,
      matches.filter((m) => m.match_date.startsWith(date)),
    );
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
    const fetchMock = fakeApi([
      match(NIGHT, "Boca Juniors", "River Plate"),
      match(NIGHT, "Genoa", "Udinese", "Italy Serie A"),
    ]);
    vi.stubGlobal("fetch", fetchMock);
    const result = await matchesOn("2026-12-27");
    expect(result).toMatchObject({ ok: true, bigMatch: { mediodia: false, noche: true } });
    if (result.ok) expect(result.matches).toHaveLength(1);
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: "Bearer clave-de-prueba" });
    // Sin esto cada instancia de Vercel volvería a gastar consultas del límite mensual.
    expect(fetchMock.mock.calls[0][1].next).toEqual({ revalidate: 86400 });
  });

  it("si no puede leer los horarios del local lo avisa, sin lanzar", async () => {
    vi.stubGlobal("fetch", fakeApi([]));
    loadRestaurant.mockRejectedValue(new Error("connection refused"));
    expect(await matchesOn("2026-12-27")).toMatchObject({ ok: false, reason: "no pude leer los horarios del local" });
  });

  it("incluye los partidos desde las 21:00, que la API pone en el día siguiente", async () => {
    // 2026-12-28 00:30 UTC = 27/12 a las 21:30 en Buenos Aires
    const late = match(Date.parse("2026-12-28T00:30:00Z") / 1000, "Argentina", "Uruguay");
    vi.stubGlobal("fetch", fakeApi([late]));
    const result = await matchesOn("2026-12-27");
    expect(result).toMatchObject({
      ok: true,
      bigMatch: { noche: true },
      matches: [{ kickoffLocal: "2026-12-27T21:30" }],
    });
    expect(await matchesOn("2026-12-28")).toMatchObject({ ok: true, matches: [] });
  });

  it("pide también el día siguiente en fin de año", async () => {
    const fetchMock = fakeApi([]);
    vi.stubGlobal("fetch", fetchMock);
    await matchesOn("2026-12-31");
    expect(fetchMock.mock.calls.map(([url]) => new URL(url).pathname.split("/").at(-1))).toEqual([
      "2026-12-31",
      "2027-01-01",
    ]);
  });

  it("si falla uno de los dos días lo avisa en vez de mostrar la mitad", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async (url: string) =>
        url.includes("2026-12-28") ? new Response(null, { status: 429 }) : apiResponse("2026-12-27", []),
      );
    vi.stubGlobal("fetch", fetchMock);
    expect(await matchesOn("2026-12-27")).toMatchObject({ ok: false, reason: "se alcanzó el límite de uso de la API" });
  });

  it("no insiste enseguida con una fecha que falló", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    await matchesOn("2026-12-27");
    expect(await matchesOn("2026-12-27")).toMatchObject({ ok: false, reason: "se alcanzó el límite de uso de la API" });
    expect(fetchMock).toHaveBeenCalledTimes(2); // la fecha y la siguiente, una vez cada una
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
    expect(await matchesOn("2026-12-30")).toMatchObject({ ok: false, reason: "se alcanzó el límite de uso de la API" });
  });
});
