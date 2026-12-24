import { describe, expect, it } from "vitest";
import { fixDayNames, wrongDays } from "./askedDates";

const today = "2026-12-23"; // miércoles

describe("wrongDays", () => {
  it("avisa cuando el día no corresponde a la fecha", () => {
    expect(wrongDays("¿Cuántas pizzas vendo el sábado 15 de agosto de 2027?", today)).toEqual([
      { date: "2027-08-15", note: "El 15/8/2027 cae domingo, no sábado." },
    ]);
    expect(wrongDays("y el Miercoles, 25/12/26?", today)).toEqual([
      { date: "2026-12-25", note: "El 25/12/2026 cae viernes, no miércoles." },
    ]);
  });

  it("no avisa si está bien o si no dice el día", () => {
    expect(wrongDays("el domingo 15 de agosto de 2027 y el viernes 25/12", today)).toEqual([]);
    expect(wrongDays("el 15 de agosto de 2027", today)).toEqual([]);
  });

  it("sin año acepta la última vez o la próxima", () => {
    expect(wrongDays("cómo nos fue el sábado 15 de agosto", today)).toEqual([]); // 2026
    expect(wrongDays("cuánto vendo el domingo 15 de agosto", today)).toEqual([]); // 2027
    expect(wrongDays("el lunes 25/12", today)).toEqual([
      { date: "2026-12-25", note: "El 25/12/2026 cae viernes, no lunes." },
    ]);
  });

  it("si la fecha está cerca, no la da por buena porque coincida con la de otro año", () => {
    // El 27/12/2025 fue sábado, pero a cuatro días del 27/12/2026 se habla de ese, que es domingo.
    expect(wrongDays("el sábado 27/12", today)).toEqual([
      { date: "2026-12-27", note: "El 27/12/2026 cae domingo, no sábado." },
    ]);
  });

  it("no confunde cantidades ni fechas que no existen", () => {
    expect(wrongDays("el sábado 20 muzzas y el lunes 31 de febrero", today)).toEqual([]);
  });
});

describe("fixDayNames", () => {
  it("cambia solo los días que no corresponden y respeta la mayúscula", () => {
    expect(fixDayNames("Predicción del sábado 27/12, noche", today)).toBe("Predicción del domingo 27/12, noche");
    expect(fixDayNames("Sábado 27/12 y miércoles 25/12", today)).toBe("Domingo 27/12 y viernes 25/12");
    expect(fixDayNames("Compras del sábado 26/12", today)).toBe("Compras del sábado 26/12");
  });
});
