import { describe, expect, it } from "vitest";
import {
  flavorWeights,
  generateShiftHistory,
  HOLIDAYS_2026,
  INGREDIENTS,
  isoDayOfWeek,
  MATCHES,
  matchShift,
  mulberry32,
  PRODUCTS,
  RECIPES,
  splitByFlavor,
} from "./generate-seed";

describe("generateShiftHistory", () => {
  const rows = generateShiftHistory();

  it("es determinista con la misma semilla", () => {
    expect(generateShiftHistory()).toEqual(rows);
  });

  it("genera dos turnos por día sin duplicados", () => {
    const keys = new Set(rows.map((r) => `${r.shiftDate}|${r.shift}`));
    expect(keys.size).toBe(rows.length);
    expect(rows.length % 2).toBe(0);
  });

  it("marca como feriado exactamente las fechas de la lista", () => {
    for (const r of rows) {
      expect(r.isHoliday).toBe(r.shiftDate in HOLIDAYS_2026);
      if (!r.isHoliday) expect(r.holidayName).toBeNull();
    }
  });

  it("marca cada partido en su turno y en ningún otro", () => {
    const withMatch = rows.filter((r) => r.isBigMatch);
    const inRange = MATCHES.filter((m) => matchShift(m).date <= "2026-12-20");
    expect(withMatch).toHaveLength(inRange.length);
    for (const m of inRange) {
      const { date, shift } = matchShift(m);
      expect(rows.find((r) => r.shiftDate === date && r.shift === shift)?.matchId).toBe(m.id);
    }
  });

  it("tiene ventas para los 6 sabores en cada turno", () => {
    for (const r of rows) {
      expect(Object.keys(r.sales).sort()).toEqual(PRODUCTS.map((p) => p.key).sort());
      for (const v of Object.values(r.sales)) expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it("vende más napolitanas los viernes que el resto de los días hábiles", () => {
    const share = (pred: (dow: number) => boolean) => {
      const sel = rows.filter((r) => r.shift === "noche" && !r.isHoliday && pred(isoDayOfWeek(r.shiftDate)));
      const napo = sel.reduce((a, r) => a + r.sales.napolitana, 0);
      const total = sel.reduce((a, r) => a + Object.values(r.sales).reduce((x, y) => x + y, 0), 0);
      return napo / total;
    };
    expect(share((d) => d === 5)).toBeGreaterThan(share((d) => d >= 1 && d <= 4) * 1.15);
  });
});

describe("splitByFlavor", () => {
  it("reparte exactamente el total", () => {
    const w = flavorWeights({
      shift: "noche",
      dayOfWeek: 5,
      weekIndex: 0,
      temperatureC: 10,
      precipitationMm: 0,
      isHoliday: false,
      isBigMatch: true,
    });
    const out = splitByFlavor(137, w, mulberry32(1));
    expect(Object.values(out).reduce((a, b) => a + b, 0)).toBe(137);
  });
});

describe("recetas", () => {
  it("cada sabor usa harina, muzzarella y una caja, y solo insumos que existen", () => {
    const known = new Set(INGREDIENTS.map((i) => i.key));
    for (const p of PRODUCTS) {
      const r = RECIPES[p.key];
      expect(r.harina).toBeGreaterThan(0);
      expect(r.muzzarella).toBeGreaterThan(0);
      expect(r.cajas).toBe(1);
      for (const k of Object.keys(r)) expect(known.has(k as never)).toBe(true);
    }
  });
});

describe("utilidades", () => {
  it("isoDayOfWeek usa 1 = lunes y 7 = domingo", () => {
    expect(isoDayOfWeek("2026-12-21")).toBe(1);
    expect(isoDayOfWeek("2026-12-20")).toBe(7);
  });

  it("un partido a las 14 cae al mediodía y uno a las 22 a la noche", () => {
    expect(matchShift(MATCHES.find((m) => m.kickoffLocal.endsWith("14:00"))!).shift).toBe("mediodia");
    expect(matchShift(MATCHES.find((m) => m.kickoffLocal.endsWith("22:00"))!).shift).toBe("noche");
  });
});
