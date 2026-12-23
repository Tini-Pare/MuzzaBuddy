import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearHolidayCache } from "./clients/nagerDate";
import { importSales, lastLoad } from "./salesImport";

/** Mediodía en curso: el turno noche todavía no empezó. */
const NOW = new Date("2026-12-23T13:00:00-03:00");
const saveShifts = vi.fn();
const loadStoredShifts = vi.fn();
const clearHistoryCache = vi.fn();
const loadIngredients = vi.fn();
vi.mock("@/lib/data/sales", () => ({
  loadAllProducts: async () => [
    { id: "p1", name: "Muzzarella" },
    { id: "p2", name: "Napolitana" },
  ],
  loadLastSales: async () => ({ date: "2026-12-20", shift: "noche", loadedAt: "2026-12-22T18:30:00Z" }),
  loadStoredShifts: (...a: unknown[]) => loadStoredShifts(...a),
  saveShifts: (...a: unknown[]) => saveShifts(...a),
}));
vi.mock("@/lib/data/restaurant", () => ({
  loadRestaurant: async () => ({
    address: "Palermo, CABA",
    lat: -34.5885,
    lon: -58.4306,
    hours: { mediodia: [11, 16], noche: [19, 24] },
  }),
}));
vi.mock("@/lib/data/history", () => ({ clearHistoryCache: () => clearHistoryCache() }));
vi.mock("@/lib/data/inventory", () => ({ loadIngredients: () => loadIngredients() }));
vi.mock("@/lib/data/shoppingStore", () => ({}));

/** Todas las horas entre las fechas pedidas, a 10 °C y con 1 mm por hora. */
function weatherFor(url: URL) {
  const time: string[] = [];
  const end = Date.parse(`${url.searchParams.get("end_date")}T23:00Z`);
  for (let t = Date.parse(`${url.searchParams.get("start_date")}T00:00Z`); t <= end; t += 3_600_000)
    time.push(new Date(t).toISOString().slice(0, 16));
  return { hourly: { time, temperature_2m: time.map(() => 10), precipitation: time.map(() => 1) } };
}
const fetchMock = vi.fn(async (input: string) => {
  const url = new URL(input);
  if (url.host.endsWith("open-meteo.com")) return Response.json(weatherFor(url));
  return Response.json([{ date: "2026-12-08", localName: "Inmaculada", name: "x", global: true, types: ["Public"] }]);
});

const csv = (...rows: string[]) => ["fecha,turno,producto,unidades", ...rows].join("\n");

beforeEach(() => {
  clearHolidayCache();
  saveShifts.mockReset();
  clearHistoryCache.mockReset();
  fetchMock.mockClear();
  loadStoredShifts.mockReset().mockResolvedValue([]);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("FOOTBALLDATA_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("importSales", () => {
  it("la vista previa resume sin guardar ni consultar APIs, y dice qué se reemplaza", async () => {
    loadStoredShifts.mockResolvedValue([
      { id: "s1", date: "2026-12-08", shift: "noche", isBigMatch: true, productIds: ["p1"] },
    ]);
    const result = await importSales(csv("2026-12-08,noche,muzza,30", "2026-12-09,noche,napo,40"), false, NOW);
    expect(result).toEqual({
      ok: true,
      saved: false,
      warnings: [],
      summary: {
        from: "2026-12-08",
        to: "2026-12-09",
        shiftsCount: 2,
        totalPizzas: 70,
        products: [
          { product: "Napolitana", units: 40 },
          { product: "Muzzarella", units: 30 },
        ],
        replaced: [{ date: "2026-12-08", shift: "noche" }],
      },
    });
    expect(saveShifts).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("al confirmar completa clima y feriado, y reemplaza el turno entero", async () => {
    loadStoredShifts.mockResolvedValue([
      { id: "s1", date: "2026-12-08", shift: "noche", isBigMatch: true, productIds: ["p1", "p2"] },
    ]);
    const result = await importSales(csv("2026-12-08,noche,muzza,34"), true, NOW);
    expect(result).toMatchObject({ ok: true, saved: true });
    expect(saveShifts).toHaveBeenCalledExactlyOnceWith(
      [
        {
          date: "2026-12-08",
          shift: "noche",
          ordersCount: 20,
          temperatureC: 10,
          precipitationMm: 5,
          isHoliday: true,
          holidayName: "Inmaculada",
          isBigMatch: true, // no se pudieron consultar los partidos: queda el que estaba
          weatherSource: "open-meteo",
          sales: [
            { productId: "p1", units: 34 },
            { productId: "p2", units: 0 },
          ],
        },
      ],
      new Set(["s1"]),
    );
    expect(clearHistoryCache).toHaveBeenCalledOnce();
  });

  it("con meses de ventas pide el clima en dos consultas y no gasta las de partidos", async () => {
    vi.stubEnv("FOOTBALLDATA_API_KEY", "clave");
    const dates = [
      "2026-02-01",
      "2026-03-01",
      "2026-04-01",
      "2026-05-01",
      "2026-06-01",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ];
    const result = await importSales(csv(...dates.map((d) => `${d},noche,muzza,10`)), true, NOW);
    expect(fetchMock.mock.calls.map(([url]) => new URL(url).host).sort()).toEqual([
      "api.open-meteo.com",
      "archive-api.open-meteo.com",
      "date.nager.at",
    ]);
    expect(result).toMatchObject({ ok: true, warnings: [expect.stringContaining("No consulté los partidos")] });
  });

  it("si el clima falla guarda igual, marcado como simulado, y avisa", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 400 })));
    const result = await importSales(csv("2026-12-09,noche,muzza,10"), true, NOW);
    expect(saveShifts.mock.calls[0][0][0]).toMatchObject({
      temperatureC: 18,
      precipitationMm: 0,
      weatherSource: "simulated",
      isHoliday: false,
    });
    expect(result).toMatchObject({
      ok: true,
      warnings: expect.arrayContaining([expect.stringContaining("sin clima real")]),
    });
  });

  it("rechaza el turno noche de hoy antes de que empiece, y acepta el mediodía", async () => {
    const early = await importSales(csv("2026-12-23,noche,muzza,10"), false, NOW);
    expect(early).toMatchObject({ ok: false, errors: [{ message: expect.stringContaining("todavía no empezó") }] });
    expect(await importSales(csv("2026-12-23,mediodia,muzza,10"), false, NOW)).toMatchObject({ ok: true });
  });

  it("con un solo error no guarda nada", async () => {
    const result = await importSales(csv("2026-12-09,noche,muzza,10", "2026-12-09,noche,sushi,10"), true, NOW);
    expect(result).toMatchObject({ ok: false, errors: [{ lines: [3] }] });
    expect(saveShifts).not.toHaveBeenCalled();
  });
});

describe("lastLoad", () => {
  it("dice hasta cuándo hay ventas y cuál fue el conteo de stock más nuevo", async () => {
    loadIngredients.mockResolvedValue([
      { stockCountedAt: "2026-12-22T10:00:00Z" },
      { stockCountedAt: null },
      { stockCountedAt: "2026-12-21T10:00:00Z" },
    ]);
    expect(await lastLoad()).toEqual({
      sales: { date: "2026-12-20", shift: "noche", loadedAt: "2026-12-22T18:30:00Z" },
      stockCountedAt: "2026-12-22T10:00:00Z",
    });
  });

  it("sin ningún conteo no inventa una fecha", async () => {
    loadIngredients.mockResolvedValue([{ stockCountedAt: null }]);
    expect((await lastLoad()).stockCountedAt).toBeNull();
  });
});
