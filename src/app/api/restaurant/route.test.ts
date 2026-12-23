import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const saveRestaurant = vi.fn();
vi.mock("@/lib/data/restaurant", () => ({ saveRestaurant: (...a: unknown[]) => saveRestaurant(...a) }));

const settings = {
  address: "Caballito, CABA",
  lat: -34.62,
  lon: -58.44,
  hours: { mediodia: [12, 15], noche: [20, 23] },
};
const save = (body: unknown) => POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  saveRestaurant.mockReset().mockResolvedValue(undefined);
});

describe("POST /api/restaurant", () => {
  it("guarda la ubicación y los horarios", async () => {
    expect((await save(settings)).status).toBe(200);
    expect(saveRestaurant).toHaveBeenCalledWith(settings);
  });

  it("con turnos que se pisan, no guarda", async () => {
    const res = await save({ ...settings, hours: { mediodia: [12, 21], noche: [20, 23] } });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/noche/);
    expect(saveRestaurant).not.toHaveBeenCalled();
  });
});
