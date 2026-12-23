import { tool } from "ai";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { ToolContext } from "./context";
import { withRunLog } from "./runLog";

const saveToolRun = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/data/toolRuns", () => ({ saveToolRun: (...a: unknown[]) => saveToolRun(...a) }));
vi.spyOn(console, "log").mockImplementation(() => {});

const make = (result: unknown) =>
  tool({ description: "x", inputSchema: z.object({ a: z.number() }), execute: async () => result });

describe("withRunLog", () => {
  it("mide la ejecución, la agrega al contexto y la guarda", async () => {
    const ctx: ToolContext = { conversationId: "c1", runs: [] };
    let t = 100;
    const wrapped = withRunLog("demo", make({ ok: true, source: "https://x" }), ctx, () => (t += 50));
    const out = await wrapped.execute!({ a: 1 }, { toolCallId: "call-1", messages: [] } as never);
    expect(out).toEqual({ ok: true, source: "https://x" });
    expect(ctx.runs).toEqual([{ toolCallId: "call-1", toolName: "demo", status: "ok", latencyMs: 50 }]);
    expect(saveToolRun).toHaveBeenCalledWith(
      expect.objectContaining({ conversationId: "c1", status: "ok", sourceUrl: "https://x" }),
    );
  });

  it("con pending no espera a que se guarde el registro", async () => {
    let finish = () => {};
    saveToolRun.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
    const ctx: ToolContext = { conversationId: "c1", runs: [], pending: [] };
    const out = await withRunLog("demo", make({ ok: true }), ctx).execute!({ a: 1 }, { toolCallId: "c" } as never);
    expect(out).toEqual({ ok: true });
    expect(ctx.pending).toHaveLength(1);
    finish();
    await Promise.all(ctx.pending!);
  });

  it("un ok: false cuenta como error con su motivo", async () => {
    const ctx: ToolContext = { conversationId: "c1", runs: [] };
    await withRunLog("demo", make({ ok: false, reason: "timeout" }), ctx).execute!({ a: 1 }, {
      toolCallId: "c",
    } as never);
    expect(ctx.runs?.[0].status).toBe("error");
    expect(saveToolRun).toHaveBeenLastCalledWith(expect.objectContaining({ errorMessage: "timeout" }));
  });
});
