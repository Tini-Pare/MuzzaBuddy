import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";
import { POST } from "./route";

const saveRestaurant = vi.fn();
vi.mock("@/lib/data/restaurant", () => ({ saveRestaurant: (...a: unknown[]) => saveRestaurant(...a) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ SESSION_SECRET: "a".repeat(32) }) }));

const settings = {
  address: "Caballito, CABA",
  lat: -34.62,
  lon: -58.44,
  hours: { mediodia: [12, 15], noche: [20, 23] },
};
const save = (body: unknown, cookie = `${SESSION_COOKIE}=${createSessionToken("test_admin")}`) =>
  POST(new Request("http://localhost", { method: "POST", headers: { cookie }, body: JSON.stringify(body) }));

beforeEach(() => {
  saveRestaurant.mockReset().mockResolvedValue(undefined);
});

describe("POST /api/restaurant", () => {
  it("guarda la ubicación y los horarios", async () => {
    expect((await save(settings)).status).toBe(200);
    expect(saveRestaurant).toHaveBeenCalledWith(settings);
  });

  it("sin sesión, o con turnos que se pisan, no guarda", async () => {
    expect((await save(settings, "")).status).toBe(401);
    const res = await save({ ...settings, hours: { mediodia: [12, 21], noche: [20, 23] } });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/noche/);
    expect(saveRestaurant).not.toHaveBeenCalled();
  });
});
