import { describe, expect, it } from "vitest";
import { addDays, dayLabel, daysBetween, finishedToday, isoDayOfWeek, shiftForHour, todayInBuenosAires } from "./dates";

describe("fechas", () => {
  it("calcula el día de hoy en Buenos Aires aunque en UTC ya sea mañana", () => {
    expect(todayInBuenosAires(new Date("2026-12-25T01:30:00Z"))).toBe("2026-12-24");
  });

  it("cuenta días entre fechas", () => {
    expect(daysBetween("2026-12-21", "2027-01-06")).toBe(16);
    expect(daysBetween("2026-12-21", "2026-12-20")).toBe(-1);
  });

  it("sabe qué turnos de hoy ya terminaron", () => {
    const hours = { mediodia: [11, 16], noche: [19, 24] } as const;
    const at1650 = new Date("2026-12-23T19:50:00Z");
    expect(finishedToday("2026-12-23", "mediodia", hours, at1650)).toBe(true);
    expect(finishedToday("2026-12-23", "noche", hours, at1650)).toBe(false);
    expect(finishedToday("2026-12-24", "mediodia", hours, at1650)).toBe(false);
    expect(finishedToday("2026-12-23", "mediodia", hours, new Date("2026-12-23T18:59:00Z"))).toBe(false);
  });

  it("suma días aunque cambie el año", () => {
    expect(addDays("2026-12-30", 2)).toBe("2027-01-01");
  });

  it("escribe la fecha como se dice", () => {
    expect(dayLabel("2026-12-25")).toBe("viernes 25/12");
  });

  it("usa días ISO (1 = lunes, 7 = domingo)", () => {
    expect(isoDayOfWeek("2026-12-25")).toBe(5);
    expect(isoDayOfWeek("2026-12-27")).toBe(7);
  });

  it("asigna el turno según la hora y los horarios del local", () => {
    const hours = { mediodia: [11, 16], noche: [19, 24] } as const;
    expect(shiftForHour(14, hours)).toBe("mediodia");
    expect(shiftForHour(21, hours)).toBe("noche");
    expect(shiftForHour(14, { mediodia: [10, 14], noche: [18, 23] })).toBe("noche");
  });
});
