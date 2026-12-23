import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, PATCH } from "./route";

const deleteConversation = vi.fn();
const renameConversation = vi.fn();
const loadChat = vi.fn();
vi.mock("@/lib/chatStore", () => ({
  deleteConversation: (id: string) => deleteConversation(id),
  loadChat: (id: string) => loadChat(id),
  renameConversation: (id: string, title: string) => renameConversation(id, title),
}));

vi.mock("@/lib/session", () => ({ denyWithoutSession: () => null }));

const ID = "3f0c1f8e-6f5b-4c1e-9a52-0d9a3c1b7e11";
const call = (id: string) =>
  DELETE(new Request("http://localhost", { method: "DELETE" }), { params: Promise.resolve({ id }) });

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

describe("GET /api/conversations/[id]", () => {
  const get = (id: string) => GET(new Request("http://localhost"), { params: Promise.resolve({ id }) });

  beforeEach(() => {
    loadChat.mockReset();
  });

  it("devuelve los mensajes y las calificaciones", async () => {
    loadChat.mockResolvedValue({ messages: [], feedback: {} });
    const res = await get(ID);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ messages: [], feedback: {} });
    expect(loadChat).toHaveBeenCalledExactlyOnceWith(ID);
  });

  it("rechaza un id inválido y responde 500 si Supabase falla", async () => {
    expect((await get("todas")).status).toBe(400);
    expect(loadChat).not.toHaveBeenCalled();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    loadChat.mockRejectedValue(new Error("connection refused"));
    expect((await get(ID)).status).toBe(500);
    log.mockRestore();
  });
});

describe("PATCH /api/conversations/[id]", () => {
  const rename = (id: string, body: unknown) =>
    PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify(body) }), {
      params: Promise.resolve({ id }),
    });

  beforeEach(() => {
    renameConversation.mockReset().mockResolvedValue(true);
  });

  it("guarda el nombre sin espacios de más", async () => {
    const res = await rename(ID, { title: "  Viernes   a la noche " });
    expect(res.status).toBe(200);
    expect(renameConversation).toHaveBeenCalledExactlyOnceWith(ID, "Viernes a la noche");
  });

  it("rechaza un id inválido y nombres vacíos o de más de 60 caracteres sin tocar la base", async () => {
    expect((await rename("todas", { title: "Hola" })).status).toBe(400);
    expect((await rename(ID, { title: "   " })).status).toBe(400);
    expect((await rename(ID, { title: "a".repeat(61) })).status).toBe(400);
    expect((await rename(ID, {})).status).toBe(400);
    expect(renameConversation).not.toHaveBeenCalled();
  });

  it("responde 404 si la conversación ya no existe", async () => {
    renameConversation.mockResolvedValue(false);
    expect((await rename(ID, { title: "Hola" })).status).toBe(404);
  });

  it("responde 500 sin mostrar el detalle si Supabase falla", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    renameConversation.mockRejectedValue(new Error("connection refused"));
    const res = await rename(ID, { title: "Hola" });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "No pude cambiar el nombre." });
    log.mockRestore();
  });
});
