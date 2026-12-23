import { addDays, dayName, daysBetween, isoDayOfWeek } from "./dates";

// "¿Cuánto vendo el sábado 15 de agosto de 2027?": ese día es domingo. El modelo suele repetir
// el día que leyó, así que la comparación la hace el código.

const DAYS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];
const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

// "sábado 15 de agosto", "sábado, 15 de agosto de 2027", "sábado 15/8", "sábado 15/8/27"
const DAY_AND_DATE = new RegExp(
  `\\b(${DAYS.join("|")}),?\\s+(\\d{1,2})(?:\\s+de\\s+(${MONTHS.join("|")}|setiembre)(?:\\s+del?\\s+(\\d{4}))?|/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?)\\b`,
  "g",
);

export type WrongDay = { date: string; note: string };

const withoutAccents = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/** La fecha en formato YYYY-MM-DD, o null si no existe (31 de febrero). */
function toDate(year: number, month: number, day: number): string | null {
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(ms) || addDays(date, 0) !== date ? null : date;
}

/** Fechas del mensaje cuyo día de la semana no es el que dijo la persona. */
export function wrongDays(message: string, today: string): WrongDay[] {
  const thisYear = Number(today.slice(0, 4));
  return [...withoutAccents(message).matchAll(DAY_AND_DATE)].flatMap(
    ([, said, day, monthName, year1, month2, year2]) => {
      const month = monthName ? MONTHS.indexOf(monthName.replace("setiembre", "septiembre")) + 1 : Number(month2);
      const year = Number(year1 ?? year2 ?? 0);
      // Sin año puede ser la última vez que pasó esa fecha o la próxima: alcanza con que una coincida.
      const years = year ? [year < 100 ? 2000 + year : year] : [thisYear - 1, thisYear, thisYear + 1];
      const dates = years
        .flatMap((y) => toDate(y, month, Number(day)) ?? [])
        .sort((a, b) => Math.abs(daysBetween(today, a)) - Math.abs(daysBetween(today, b)))
        .slice(0, 2);
      const saidDay = DAYS.indexOf(said) + 1;
      if (dates.length === 0 || dates.some((d) => isoDayOfWeek(d) === saidDay)) return [];
      const [date] = dates;
      const [y, m, d] = date.split("-").map(Number);
      return [{ date, note: `El ${d}/${m}/${y} cae ${dayName(isoDayOfWeek(date))}, no ${dayName(saidDay)}.` }];
    },
  );
}
