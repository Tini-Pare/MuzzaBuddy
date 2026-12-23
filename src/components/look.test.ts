import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LOOK, LOOK_SCRIPT, parseLook } from "./look";

describe("parseLook", () => {
  it("sin nada guardado arranca en Albahaca con el tema del sistema", () => {
    expect(parseLook(null)).toEqual({ palette: "albahaca", theme: null });
  });

  it("descarta valores inválidos sin perder los válidos", () => {
    expect(parseLook("{roto")).toEqual(DEFAULT_LOOK);
    expect(parseLook('{"palette":"ananá","theme":"dark"}')).toEqual({ palette: "albahaca", theme: "dark" });
    expect(parseLook('{"palette":"tomate","theme":"violeta"}')).toEqual({ palette: "tomate", theme: null });
  });
});

describe("changeLook", () => {
  const dataset: Record<string, string> = {};
  const storage = new Map<string, string>();

  beforeEach(() => {
    vi.resetModules();
    storage.clear();
    for (const key of Object.keys(dataset)) delete dataset[key];
    vi.stubGlobal("document", { documentElement: { dataset } });
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("cambiar la paleta no cambia el tema, ni al revés", async () => {
    const { changeLook, getLook } = await import("./look");
    changeLook({ theme: "dark" });
    changeLook({ palette: "jamon" });
    expect(getLook()).toEqual({ palette: "jamon", theme: "dark" });
    changeLook({ theme: "light" });
    expect(dataset).toEqual({ palette: "jamon", theme: "light" });
  });

  it("al recargar, el script del <head> aplica lo guardado", async () => {
    const { changeLook } = await import("./look");
    changeLook({ palette: "berenjena", theme: "dark" });
    for (const key of Object.keys(dataset)) delete dataset[key];
    new Function(LOOK_SCRIPT)();
    expect(dataset).toEqual({ palette: "berenjena", theme: "dark" });
  });
});
