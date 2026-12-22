import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE } from "./route";

const deleteConversation = vi.fn();
vi.mock("@/lib/chatStore", () => ({ deleteConversation: (id: string) => deleteConversation(id) }));

const ID = "3f0c1f8e-6f5b-4c1e-9a52-0d9a3c1b7e11";
const call = (id: string) => DELETE(new Request("http://localhost", { method: "DELETE" }), { params: Promise.resolve({ id }) });

describe("DELETE /api/conversations/[id]", () => {
  beforeEach(() => {
    deleteConversation.mockReset();
  });

  it("elimina la conversación pedida", async () => {
    const res = await call(ID);
    expect(res.status).toBe(200);
    expect(deleteConversation).toHaveBeenCalledExactlyOnceWith(ID);
  });

  it("rechaza un id que no es uuid sin tocar la base", async () => {
    const res = await call("todas");
    expect(res.status).toBe(400);
    expect(deleteConversation).not.toHaveBeenCalled();
  });

  it("responde 500 sin mostrar el detalle si Supabase falla", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    deleteConversation.mockRejectedValue(new Error("connection refused"));
    const res = await call(ID);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "No pude eliminar la conversación." });
    log.mockRestore();
  });
});
