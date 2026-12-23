import { describe, expect, it } from "vitest";
import { decodeCsv } from "./csv";
import { CSV_TEMPLATE, parseDate, parseSalesCsv } from "./salesCsv";

const PRODUCTS = ["Jamón y morrones", "Muzzarella", "Napolitana"];
const TODAY = "2026-12-23";
const parse = (text: string) => parseSalesCsv(text, PRODUCTS, TODAY);
const HEADER = "fecha,turno,producto,unidades";

describe("parseSalesCsv", () => {
  it("la plantilla que se descarga se puede importar", () => {
    expect(parse(CSV_TEMPLATE)).toEqual({
      errors: [],
      shifts: [
        { date: "2026-12-18", shift: "mediodia", sales: { Muzzarella: 21, Napolitana: 12 } },
        { date: "2026-12-18", shift: "noche", sales: { Muzzarella: 85, Napolitana: 42 } },
      ],
    });
  });

  it("acepta lo que exporta Excel: BOM, comillas, tildes, otro orden y filas vacías", () => {
    const text = '\uFEFFProducto,Fecha,Turno,Unidades,Nota\r\n"jamon y morrones",2026-12-18,Mediodía,7,ok\r\n,,,,\r\n';
    expect(parse(text)).toEqual({
      errors: [],
      shifts: [{ date: "2026-12-18", shift: "mediodia", sales: { "Jamón y morrones": 7 } }],
    });
  });

  it("dice qué fila corregir y junta los errores iguales", () => {
    const rows = [
      "31/2/2026,noche,Muzzarella,1",
      "2026-12-24,noche,Muzzarella,1",
      "2024-12-18,noche,Muzzarella,1",
      "2026-12-18,tarde,Muzzarella,1",
      "2026-12-18,noche,Sushi,1",
      "2026-12-17,noche,Sushi,1",
      "2026-12-18,noche,Muzzarella,2.5",
      "2026-12-18,noche,Muzzarella,-1",
    ];
    const { errors } = parse([HEADER, ...rows].join("\n"));
    expect(errors.map((e) => e.lines)).toEqual([[2], [3], [4], [5], [6, 7], [8, 9]]);
    expect(errors[4].message).toContain('"Sushi"');
  });

  it("no acepta un turno de hoy que todavía no empezó", () => {
    const text = `${HEADER}\n${TODAY},mediodia,Muzzarella,10\n${TODAY},noche,Muzzarella,20`;
    expect(parseSalesCsv(text, PRODUCTS, TODAY, ["noche"]).errors).toEqual([
      { message: "El turno noche de hoy todavía no empezó", lines: [3] },
    ]);
    expect(parse(text).errors).toEqual([]);
  });

  it("no suma un producto repetido en el mismo turno: lo marca", () => {
    const { errors } = parse(`${HEADER}\n2026-12-18,noche,Muzzarella,10\n2026-12-18,noche,muzza,5`);
    expect(errors).toEqual([{ message: "Muzzarella está repetido en el turno noche del 2026-12-18", lines: [3] }]);
  });

  it("avisa si faltan columnas o ventas", () => {
    expect(parse("fecha,producto\n2026-12-18,Muzzarella").errors[0].message).toContain("turno, unidades");
    expect(parse("").errors).toHaveLength(1);
    expect(parse(HEADER).errors[0].message).toContain("no tiene ventas");
  });
});

it("parseDate entiende día/mes/año y rechaza fechas que no existen", () => {
  expect(parseDate("5/1/2026")).toBe("2026-01-05");
  expect(parseDate("2026-01-05")).toBe("2026-01-05");
  for (const bad of ["", "31/2/2026", "2026-13-01", "18/12/26", "ayer"]) expect(parseDate(bad)).toBeNull();
});

it("decodeCsv lee las tildes en UTF-8 y en el formato de Excel", () => {
  expect(decodeCsv(new TextEncoder().encode("Jamón").buffer)).toBe("Jamón");
  expect(decodeCsv(new Uint8Array([0x4a, 0x61, 0x6d, 0xf3, 0x6e]).buffer)).toBe("Jamón");
});
