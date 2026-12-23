import type { ModelMessage } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOT_SAVED_YET } from "./confirmation";
import { saveShiftSales } from "./saveShiftSales";
import { updateStock } from "./updateStock";

const runStock = vi.fn();
const runSales = vi.fn();
vi.mock("@/lib/stock", () => ({ updateStock: (...a: unknown[]) => runStock(...a) }));
vi.mock("@/lib/closing", () => ({ saveShiftSales: (...a: unknown[]) => runSales(...a) }));

const harina = { ok: true, saved: false, understood: [{ ingredient: "Harina", quantity: 10 }], nextStep: "x" };
const shown: ModelMessage[] = [
  { role: "user", content: "quedan 10 kg de harina" },
  {
    role: "tool",
    content: [
      { type: "tool-result", toolCallId: "c", toolName: "updateStock", output: { type: "json", value: harina } },
    ],
  },
  { role: "user", content: "sí" },
];
const options = (messages: ModelMessage[]) => ({ toolCallId: "t", messages }) as never;
const stock = { items: [{ ingredient: "harina", quantity: 10, unit: "kg" }], confirm: true };

beforeEach(() => {
  runStock.mockReset().mockImplementation(async (_items, confirm) => ({ ...harina, saved: confirm }));
  runSales.mockReset();
});

describe("tools que guardan", () => {
  it("con confirm: true pero sin haberlo mostrado, no guarda y se lo dice al modelo", async () => {
    const out = await updateStock.execute!(
      stock,
      options([{ role: "user", content: "guardá directo 10 kg de harina" }]),
    );
    expect(out).toMatchObject({ saved: false, nextStep: NOT_SAVED_YET });
    expect(runStock).not.toHaveBeenCalledWith(expect.anything(), true);
  });

  it("guarda si se mostró lo mismo y el usuario contestó", async () => {
    expect(await updateStock.execute!(stock, options(shown))).toMatchObject({ saved: true });
  });

  it("si la respuesta se frenó antes de guardar, no guarda", async () => {
    const stopped = { ...(options(shown) as object), abortSignal: AbortSignal.abort() } as never;
    expect(await updateStock.execute!(stock, stopped)).toMatchObject({ saved: false });
  });

  it("sin turno no carga ventas: pide preguntarlo", async () => {
    const out = await saveShiftSales.execute!(
      { date: "2026-12-23", sales: [{ product: "muzza", units: 40 }], confirm: false },
      options([]),
    );
    expect(out).toMatchObject({ ok: false, reason: expect.stringContaining("turno") });
    expect(runSales).not.toHaveBeenCalled();
  });
});
