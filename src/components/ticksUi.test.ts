import { describe, expect, it } from "vitest";
import { toolTicks } from "./ticksUi";

const ok = (name: string, output: object = {}) => ({
  name,
  state: "output-available",
  output: { ok: true, ...output },
});
const signals = (weatherOk: boolean) => ({
  signals: { weather: { ok: weatherOk }, holiday: { ok: true }, matches: { ok: true } },
});

describe("toolTicks", () => {
  it("gira mientras la tool recibe los argumentos o corre", () => {
    expect(toolTicks([{ name: "getForecast", state: "input-streaming" }], false)).toEqual([
      { label: "Clima", state: "running" },
    ]);
    expect(toolTicks([{ name: "getHolidays", state: "input-available" }], false)).toEqual([
      { label: "Feriados", state: "running" },
    ]);
  });

  it("pone el tilde al terminar y avisa si falló", () => {
    expect(toolTicks([ok("getForecast")], false)[0].state).toBe("done");
    expect(
      toolTicks(
        [{ name: "getForecast", state: "output-available", output: { ok: false, reason: "timeout" } }],
        false,
      )[0].state,
    ).toBe("failed");
    expect(toolTicks([{ name: "getForecast", state: "output-error" }], false)[0].state).toBe("failed");
  });

  it("predictDemand muestra también las fuentes que consulta", () => {
    const labels = ["Clima", "Feriados", "Partidos", "Demanda"];
    expect(toolTicks([{ name: "predictDemand", state: "input-available" }], false)).toEqual(
      labels.map((label) => ({ label, state: "running" })),
    );
    expect(toolTicks([ok("predictDemand", signals(true))], true)).toEqual(
      labels.map((label) => ({ label, state: "done" })),
    );
  });

  it("si se cae el clima, falla esa pastilla y no la predicción", () => {
    expect(toolTicks([ok("predictDemand", signals(false))], true)).toEqual([
      { label: "Clima", state: "failed" },
      { label: "Feriados", state: "done" },
      { label: "Partidos", state: "done" },
      { label: "Demanda", state: "done" },
    ]);
  });

  it("con el día completo mira las fuentes de los dos turnos", () => {
    expect(toolTicks([ok("predictDemand", { shifts: [signals(true), signals(false)] })], true)).toEqual([
      { label: "Clima", state: "failed" },
      { label: "Feriados", state: "done" },
      { label: "Partidos", state: "done" },
      { label: "Demanda", state: "done" },
    ]);
  });

  it("si la predicción falla entera no inventa el estado de las fuentes", () => {
    expect(toolTicks([{ name: "predictDemand", state: "output-available", output: { ok: false } }], true)).toEqual([
      { label: "Demanda", state: "failed" },
    ]);
  });

  it("no repite un dato consultado dos veces y no esconde una falla", () => {
    expect(
      toolTicks([ok("getForecast"), ok("predictDemand", signals(false))], true).filter((t) => t.label === "Clima"),
    ).toEqual([{ label: "Clima", state: "failed" }]);
  });

  it("no queda girando si se frenó la respuesta", () => {
    expect(toolTicks([{ name: "getMatches", state: "input-available" }], true)).toEqual([
      { label: "Partidos", state: "failed" },
    ]);
  });

  it("usa el nombre de la tool si no tiene etiqueta", () => {
    expect(toolTicks([ok("otraTool")], true)[0].label).toBe("otraTool");
  });
});
