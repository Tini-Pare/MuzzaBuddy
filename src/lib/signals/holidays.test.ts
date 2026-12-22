import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearHolidayCache } from "@/lib/clients/nagerDate";
import { holidayOn } from "./holidays";

beforeEach(() => clearHolidayCache());
afterEach(() => vi.unstubAllGlobals());

const holidays = [
  { date: "2026-12-25", localName: "Navidad", name: "Christmas Day", global: true, types: ["Public"] },
  { date: "2026-03-23", localName: "Feriado provincial", name: "x", global: false, types: ["Public"] },
];

describe("holidayOn", () => {
  it("encuentra el feriado y cita Nager.Date", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(holidays)));
    expect(await holidayOn("2026-12-25")).toEqual({
      ok: true,
      date: "2026-12-25",
      isHoliday: true,
      name: "Navidad",
      source: "https://date.nager.at/api/v3/PublicHolidays/2026/AR",
    });
  });

  it("ignora feriados que no son de todo el país y usa la caché", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(holidays));
    vi.stubGlobal("fetch", fetchMock);
    expect(await holidayOn("2026-03-23")).toMatchObject({ ok: true, isHoliday: false });
    await holidayOn("2026-12-24");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("si la API responde algo inválido devuelve ok: false", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ nope: true })));
    expect(await holidayOn("2026-12-25")).toMatchObject({ ok: false, reason: expect.stringContaining("formato") });
  });
});

