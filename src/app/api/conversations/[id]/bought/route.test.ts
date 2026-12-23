import { beforeEach, describe, expect, it, vi } from "vitest";
import { PUT } from "./route";

const saveBought = vi.fn();
vi.mock("@/lib/chatStore", () => ({ saveBought: (...a: unknown[]) => saveBought(...a) }));
vi.mock("@/lib/session", () => ({ denyWithoutSession: () => null }));

const ID = "3f0d2c1e-6b1a-4a57-9d7e-0c5b1f2a3b4c";
const put = (body: unknown, id = ID) =>
  PUT(new Request("http://localhost", { method: "PUT", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });
const body = { messageId: "m1", toolCallId: "call-1", bought: ["Cajas"] };

beforeEach(() => {
  saveBought.mockReset().mockResolvedValue(true);
});

describe("PUT /api/conversations/[id]/bought", () => {
  it("guarda lo marcado", async () => {
    expect((await put(body)).status).toBe(200);
    expect(saveBought).toHaveBeenCalledWith(ID, "m1", "call-1", ["Cajas"]);
  });

  it("rechaza datos inválidos sin tocar la base", async () => {
    expect((await put({ ...body, bought: "Cajas" })).status).toBe(400);
    expect((await put(body, "otra-cosa")).status).toBe(400);
    expect(saveBought).not.toHaveBeenCalled();
  });

  it("avisa si la lista no existe o la base falla", async () => {
    saveBought.mockResolvedValueOnce(false);
    expect((await put(body)).status).toBe(404);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    saveBought.mockRejectedValueOnce(new Error("sin conexión"));
    expect((await put(body)).status).toBe(500);
    log.mockRestore();
  });
});
