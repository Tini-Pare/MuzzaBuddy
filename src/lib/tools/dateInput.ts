import { z } from "zod";

const isDate = (text: string) => z.iso.date().safeParse(text).success;

/**
 * Una fecha YYYY-MM-DD para el input de una tool. Valida lo mismo que z.iso.date(), pero ese manda
 * al modelo una expresión regular larga por cada fecha: eran unos cientos de tokens en cada llamada.
 */
export const dateInput = (description = "Fecha") =>
  z.string().refine(isDate, "tiene que ser una fecha YYYY-MM-DD").describe(`${description}, YYYY-MM-DD`);
