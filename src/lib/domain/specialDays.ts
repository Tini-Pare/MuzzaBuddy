import type { Shift } from "./dates";

// Fiestas en las que la pizzería no trabaja como un día común ni como un feriado
// cualquiera: muchos locales cierran y la gente cena en familia. No se les aplica el
// factor de feriado ni entran en los promedios de los demás días.
const SPECIAL_DAYS: Record<string, { name: string; shifts: readonly Shift[] }> = {
  "12-24": { name: "Nochebuena", shifts: ["noche"] },
  "12-25": { name: "Navidad", shifts: ["mediodia", "noche"] },
  "12-31": { name: "Fin de Año", shifts: ["noche"] },
  "01-01": { name: "Año Nuevo", shifts: ["mediodia", "noche"] },
};

/** El nombre de la fiesta si ese turno cae en una, o null. */
export function specialDay(date: string, shift: Shift): string | null {
  const day = SPECIAL_DAYS[date.slice(5)];
  return day?.shifts.includes(shift) ? day.name : null;
}
