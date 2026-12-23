/**
 * MuzzaBot: copiloto de operaciones de la pizzería Pomodoro & Basilico.
 *
 * Genera supabase/seed.sql con datos simulados, deterministas y realistas:
 *   - 1 pizzería ficticia con delivery (Palermo, CABA)
 *   - 6 sabores, 10 insumos, recetas y stock de ejemplo
 *   - partidos importantes (3 del fixture oficial del Mundial 2026 + simulados)
 *   - ~50 semanas de historial por turno: pedidos, pizzas por sabor, clima,
 *     feriado y partido
 *
 * Uso:
 *   npx tsx scripts/generate-seed.ts > supabase/seed.sql
 *
 * No se conecta a ninguna base: solo escribe SQL por stdout para revisarlo
 * antes de correrlo (SQL Editor de Supabase o `supabase db reset`).
 *
 * La "verdad" de la demanda está en `expectedOrders` y `flavorWeights`: es lo
 * que el promedio de predictDemand debería encontrar en los datos.
 */
import { pathToFileURL } from "node:url";

// ---------------------------------------------------------------------------
// Parámetros
// ---------------------------------------------------------------------------
export const SEED = 20261221;
export const START_DATE = "2026-01-05"; // lunes
export const END_DATE = "2026-12-20"; // domingo
export const RESTAURANT_ID = "00000000-0000-4000-8000-000000000001";
export const LOCATION = { lat: -34.5885, lon: -58.4306 }; // Palermo, CABA

export type Shift = "mediodia" | "noche";
export const SHIFTS: Shift[] = ["mediodia", "noche"];

/**
 * Feriados y días no laborables turísticos de Argentina 2026, según el
 * calendario oficial publicado. Se incluyen los no laborables turísticos
 * porque para la demanda se comportan como feriado.
 */
export const HOLIDAYS_2026: Record<string, string> = {
  "2026-01-01": "Año Nuevo",
  "2026-02-16": "Carnaval",
  "2026-02-17": "Carnaval",
  "2026-03-23": "Día no laborable con fines turísticos",
  "2026-03-24": "Día Nacional de la Memoria por la Verdad y la Justicia",
  "2026-04-02": "Día del Veterano y de los Caídos en la Guerra de Malvinas",
  "2026-04-03": "Viernes Santo",
  "2026-05-01": "Día del Trabajador",
  "2026-05-25": "Día de la Revolución de Mayo",
  "2026-06-15": "Paso a la Inmortalidad del General Martín Miguel de Güemes",
  "2026-06-20": "Paso a la Inmortalidad del General Manuel Belgrano",
  "2026-07-09": "Día de la Independencia",
  "2026-07-10": "Día no laborable con fines turísticos",
  "2026-08-17": "Paso a la Inmortalidad del General José de San Martín",
  "2026-10-12": "Día del Respeto a la Diversidad Cultural",
  "2026-11-23": "Día de la Soberanía Nacional",
  "2026-12-07": "Día no laborable con fines turísticos",
  "2026-12-08": "Inmaculada Concepción de María",
  "2026-12-25": "Navidad",
};

// ---------------------------------------------------------------------------
// Partidos importantes
// ---------------------------------------------------------------------------
export interface Match {
  id: string;
  /** hora de inicio en Buenos Aires (UTC-3), ISO sin zona */
  kickoffLocal: string;
  home: string;
  away: string;
  competition: string;
  source: "fixture_oficial" | "simulado";
}

/**
 * Los 3 partidos de Argentina en la fase de grupos del Mundial 2026 son del
 * fixture oficial (fecha y hora; no se cargan resultados). El resto son
 * partidos importantes típicos con fechas simuladas.
 */
export const MATCHES: Match[] = [
  {
    id: "00000000-0000-4000-8000-0000000000c1",
    kickoffLocal: "2026-03-15T17:00",
    home: "Boca Juniors",
    away: "River Plate",
    competition: "Liga Profesional",
    source: "simulado",
  },
  {
    id: "00000000-0000-4000-8000-0000000000c2",
    kickoffLocal: "2026-06-16T22:00",
    home: "Argentina",
    away: "Argelia",
    competition: "Mundial 2026",
    source: "fixture_oficial",
  },
  {
    id: "00000000-0000-4000-8000-0000000000c3",
    kickoffLocal: "2026-06-22T14:00",
    home: "Argentina",
    away: "Austria",
    competition: "Mundial 2026",
    source: "fixture_oficial",
  },
  {
    id: "00000000-0000-4000-8000-0000000000c4",
    kickoffLocal: "2026-06-27T23:00",
    home: "Jordania",
    away: "Argentina",
    competition: "Mundial 2026",
    source: "fixture_oficial",
  },
  {
    id: "00000000-0000-4000-8000-0000000000c5",
    kickoffLocal: "2026-09-20T17:30",
    home: "River Plate",
    away: "Boca Juniors",
    competition: "Liga Profesional",
    source: "simulado",
  },
  {
    id: "00000000-0000-4000-8000-0000000000c6",
    kickoffLocal: "2026-10-15T21:00",
    home: "Argentina",
    away: "Uruguay",
    competition: "Amistoso internacional",
    source: "simulado",
  },
  {
    id: "00000000-0000-4000-8000-0000000000c7",
    kickoffLocal: "2026-11-28T17:00",
    home: "A definir",
    away: "A definir",
    competition: "Final de la Copa Libertadores",
    source: "simulado",
  },
  {
    id: "00000000-0000-4000-8000-0000000000c8",
    kickoffLocal: "2026-12-13T19:00",
    home: "A definir",
    away: "A definir",
    competition: "Final de la Liga Profesional",
    source: "simulado",
  },
];

/** Un partido cae en el turno mediodía si empieza antes de las 16, si no en la noche. */
export function matchShift(m: Match): { date: string; shift: Shift } {
  const hour = Number(m.kickoffLocal.slice(11, 13));
  return { date: m.kickoffLocal.slice(0, 10), shift: hour < 16 ? "mediodia" : "noche" };
}

// ---------------------------------------------------------------------------
// Carta, insumos y recetas
// ---------------------------------------------------------------------------
export const PRODUCTS = [
  { id: "00000000-0000-4000-8000-0000000000b1", key: "muzzarella", name: "Muzzarella", share: 0.32 },
  { id: "00000000-0000-4000-8000-0000000000b2", key: "napolitana", name: "Napolitana", share: 0.16 },
  { id: "00000000-0000-4000-8000-0000000000b3", key: "jamon_morrones", name: "Jamón y morrones", share: 0.14 },
  { id: "00000000-0000-4000-8000-0000000000b4", key: "fugazzeta", name: "Fugazzeta", share: 0.15 },
  { id: "00000000-0000-4000-8000-0000000000b5", key: "calabresa", name: "Calabresa", share: 0.12 },
  { id: "00000000-0000-4000-8000-0000000000b6", key: "cuatro_quesos", name: "Cuatro quesos", share: 0.11 },
] as const;
export type ProductKey = (typeof PRODUCTS)[number]["key"];

export const INGREDIENTS = [
  {
    id: "00000000-0000-4000-8000-0000000000d1",
    key: "harina",
    name: "Harina",
    unit: "kg",
    packSize: 25,
    packLabel: "bolsa de 25 kg",
    stock: 40,
  },
  {
    id: "00000000-0000-4000-8000-0000000000d2",
    key: "muzzarella",
    name: "Muzzarella",
    unit: "kg",
    packSize: 3,
    packLabel: "barra de 3 kg",
    stock: 18,
  },
  {
    id: "00000000-0000-4000-8000-0000000000d3",
    key: "salsa",
    name: "Salsa de tomate",
    unit: "kg",
    packSize: 3,
    packLabel: "lata de 3 kg",
    stock: 9,
  },
  {
    id: "00000000-0000-4000-8000-0000000000d4",
    key: "tomate",
    name: "Tomate",
    unit: "kg",
    packSize: null,
    packLabel: null,
    stock: 4,
  },
  {
    id: "00000000-0000-4000-8000-0000000000d5",
    key: "jamon",
    name: "Jamón",
    unit: "kg",
    packSize: null,
    packLabel: null,
    stock: 2.5,
  },
  {
    id: "00000000-0000-4000-8000-0000000000d6",
    key: "morron",
    name: "Morrón",
    unit: "kg",
    packSize: null,
    packLabel: null,
    stock: 1.5,
  },
  {
    id: "00000000-0000-4000-8000-0000000000d7",
    key: "cebolla",
    name: "Cebolla",
    unit: "kg",
    packSize: 10,
    packLabel: "bolsa de 10 kg",
    stock: 6,
  },
  {
    id: "00000000-0000-4000-8000-0000000000d8",
    key: "longaniza",
    name: "Longaniza",
    unit: "kg",
    packSize: null,
    packLabel: null,
    stock: 2,
  },
  {
    id: "00000000-0000-4000-8000-0000000000d9",
    key: "otros_quesos",
    name: "Otros quesos",
    unit: "kg",
    packSize: null,
    packLabel: null,
    stock: 1.5,
  },
  {
    id: "00000000-0000-4000-8000-0000000000da",
    key: "cajas",
    name: "Cajas",
    unit: "unidad",
    packSize: 100,
    packLabel: "paquete de 100",
    stock: 120,
  },
] as const;
export type IngredientKey = (typeof INGREDIENTS)[number]["key"];

/** Cantidad de cada insumo por pizza, en la unidad del insumo (masa de 250 g de harina). */
export const RECIPES: Record<ProductKey, Partial<Record<IngredientKey, number>>> = {
  muzzarella: { harina: 0.25, salsa: 0.12, muzzarella: 0.35, cajas: 1 },
  napolitana: { harina: 0.25, salsa: 0.1, muzzarella: 0.3, tomate: 0.15, cajas: 1 },
  jamon_morrones: { harina: 0.25, salsa: 0.12, muzzarella: 0.3, jamon: 0.12, morron: 0.08, cajas: 1 },
  fugazzeta: { harina: 0.25, muzzarella: 0.4, cebolla: 0.3, cajas: 1 },
  calabresa: { harina: 0.25, salsa: 0.12, muzzarella: 0.3, longaniza: 0.12, cajas: 1 },
  cuatro_quesos: { harina: 0.25, salsa: 0.1, muzzarella: 0.2, otros_quesos: 0.2, cajas: 1 },
};

// ---------------------------------------------------------------------------
// Clima (normales aproximadas de Buenos Aires; índice 0 = enero)
// ---------------------------------------------------------------------------
export const MONTHLY_MEAN_TEMP = [24.5, 23.5, 21.5, 17.8, 14.5, 11.7, 11.0, 12.8, 14.7, 17.9, 20.9, 23.5];
export const MONTHLY_RAIN_PROB = [0.25, 0.25, 0.27, 0.25, 0.2, 0.18, 0.18, 0.18, 0.2, 0.27, 0.27, 0.25];

// Pedidos base por turno y día ISO (1 = lunes ... 7 = domingo): mediodía chico,
// noche con pico viernes y sábado y un domingo a la noche fuerte.
export const BASE_ORDERS: Record<Shift, Record<number, number>> = {
  mediodia: { 1: 14, 2: 15, 3: 16, 4: 17, 5: 20, 6: 25, 7: 27 },
  noche: { 1: 52, 2: 56, 3: 62, 4: 72, 5: 118, 6: 132, 7: 108 },
};

// ---------------------------------------------------------------------------
// Aleatoriedad reproducible
// ---------------------------------------------------------------------------
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(rand: () => number, mean = 0, sd = 1): number {
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const round1 = (x: number) => Math.round(x * 10) / 10;

// ---------------------------------------------------------------------------
// Fechas (en UTC para que no influya la zona horaria de la máquina)
// ---------------------------------------------------------------------------
export function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (d <= last) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function isoDayOfWeek(date: string): number {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return dow === 0 ? 7 : dow;
}

// ---------------------------------------------------------------------------
// Clima simulado
// ---------------------------------------------------------------------------
export interface ShiftWeather {
  temperatureC: number;
  precipitationMm: number;
}

/**
 * Clima por día y turno. La anomalía de temperatura es AR(1) (los días fríos
 * vienen en rachas) y la lluvia tiene persistencia.
 */
export function simulateWeather(dates: string[], rand: () => number): Map<string, Record<Shift, ShiftWeather>> {
  const out = new Map<string, Record<Shift, ShiftWeather>>();
  let anomaly = 0;
  let rainedYesterday = false;
  for (const date of dates) {
    const month = Number(date.slice(5, 7)) - 1;
    anomaly = 0.7 * anomaly + gaussian(rand, 0, 2.2);
    const dailyMean = MONTHLY_MEAN_TEMP[month] + anomaly;
    const pRain = Math.min(0.9, MONTHLY_RAIN_PROB[month] * (rainedYesterday ? 1.6 : 1));
    const rainyDay = rand() < pRain;
    rainedYesterday = rainyDay;

    const shiftWeather = (offset: number): ShiftWeather => {
      const rains = rainyDay && rand() < 0.6;
      const mm = rains ? round1(Math.min(60, 0.5 - 6 * Math.log(Math.max(rand(), 1e-9)))) : 0;
      return {
        temperatureC: round1(dailyMean + offset - (rains ? 2 : 0) + gaussian(rand, 0, 0.8)),
        precipitationMm: mm,
      };
    };
    out.set(date, { mediodia: shiftWeather(2.5), noche: shiftWeather(-1) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Demanda "verdadera"
// ---------------------------------------------------------------------------
export interface DemandInput {
  shift: Shift;
  dayOfWeek: number;
  weekIndex: number;
  temperatureC: number;
  precipitationMm: number;
  isHoliday: boolean;
  isBigMatch: boolean;
}

/** Pedidos esperados (sin ruido). */
export function expectedOrders(i: DemandInput): number {
  const base = BASE_ORDERS[i.shift][i.dayOfWeek];
  const trend = 1 + 0.0025 * i.weekIndex; // ~+13 % en el año
  const holiday = i.isHoliday ? (i.shift === "noche" ? 1.3 : 1.2) : 1;
  const match = i.isBigMatch ? 1.35 : 1;
  const rainMult = i.precipitationMm >= 1 ? 1.15 : 1;
  const rainAdd = 0.9 * Math.min(i.precipitationMm, 20);
  const coldAdd = (i.shift === "noche" ? 0.6 : 0.4) * (18 - i.temperatureC);
  return Math.max(0, base * trend * holiday * match * rainMult + rainAdd + coldAdd);
}

/** Pizzas por pedido: con partido se piden más pizzas por ticket (se comparte). */
export function pizzasPerOrder(isBigMatch: boolean): number {
  return isBigMatch ? 2.0 : 1.7;
}

/**
 * Peso de cada sabor en el turno (sin normalizar). Reglas:
 *   - Napolitana: x1,35 los viernes y x1,30 en feriados.
 *   - Fugazzeta: +3 % por grado bajo 18 °C; Cuatro quesos: +2 %.
 *   - Muzzarella x1,40 y Calabresa x1,30 cuando hay partido.
 */
export function flavorWeights(i: DemandInput): Record<ProductKey, number> {
  const cold = Math.max(0, 18 - i.temperatureC);
  const w = {} as Record<ProductKey, number>;
  for (const p of PRODUCTS) {
    let m = 1;
    if (p.key === "napolitana") m *= (i.dayOfWeek === 5 ? 1.35 : 1) * (i.isHoliday ? 1.3 : 1);
    if (p.key === "fugazzeta") m *= 1 + 0.03 * cold;
    if (p.key === "cuatro_quesos") m *= 1 + 0.02 * cold;
    if (p.key === "muzzarella" && i.isBigMatch) m *= 1.4;
    if (p.key === "calabresa" && i.isBigMatch) m *= 1.3;
    w[p.key] = p.share * m;
  }
  return w;
}

/** Reparte `total` pizzas entre sabores sorteando cada una según los pesos. */
export function splitByFlavor(
  total: number,
  weights: Record<ProductKey, number>,
  rand: () => number,
): Record<ProductKey, number> {
  const keys = PRODUCTS.map((p) => p.key);
  const sum = keys.reduce((a, k) => a + weights[k], 0);
  const out = Object.fromEntries(keys.map((k) => [k, 0])) as Record<ProductKey, number>;
  for (let n = 0; n < total; n++) {
    let r = rand() * sum;
    let chosen: ProductKey = keys.at(-1)!;
    for (const k of keys) {
      r -= weights[k];
      if (r <= 0) {
        chosen = k;
        break;
      }
    }
    out[chosen]++;
  }
  return out;
}

export interface ShiftRow {
  id: string;
  shiftDate: string;
  shift: Shift;
  ordersCount: number;
  temperatureC: number;
  precipitationMm: number;
  isHoliday: boolean;
  holidayName: string | null;
  isBigMatch: boolean;
  matchId: string | null;
  sales: Record<ProductKey, number>;
}

/** UUID determinista para cada turno, así las ventas pueden referenciarlo en el SQL. */
export function shiftUuid(index: number): string {
  return `00000000-0000-4000-9000-${String(index + 1).padStart(12, "0")}`;
}

export function generateShiftHistory(seed = SEED, start = START_DATE, end = END_DATE): ShiftRow[] {
  const rand = mulberry32(seed);
  const dates = eachDate(start, end);
  const weather = simulateWeather(dates, rand);
  const matchByShift = new Map(
    MATCHES.map((m) => {
      const s = matchShift(m);
      return [`${s.date}|${s.shift}`, m.id] as const;
    }),
  );
  const rows: ShiftRow[] = [];
  dates.forEach((date, dayIndex) => {
    const weekIndex = Math.floor(dayIndex / 7);
    const dayOfWeek = isoDayOfWeek(date);
    const holidayName = HOLIDAYS_2026[date] ?? null;
    const isHoliday = holidayName !== null;
    for (const shift of SHIFTS) {
      const w = weather.get(date)![shift];
      const matchId = matchByShift.get(`${date}|${shift}`) ?? null;
      const input: DemandInput = { shift, dayOfWeek, weekIndex, isHoliday, isBigMatch: matchId !== null, ...w };
      const ordersCount = Math.max(0, Math.round(expectedOrders(input) * gaussian(rand, 1, 0.08)));
      const pizzas = Math.max(0, Math.round(ordersCount * pizzasPerOrder(input.isBigMatch) * gaussian(rand, 1, 0.05)));
      rows.push({
        id: shiftUuid(rows.length),
        shiftDate: date,
        shift,
        ordersCount,
        temperatureC: w.temperatureC,
        precipitationMm: w.precipitationMm,
        isHoliday,
        holidayName,
        isBigMatch: input.isBigMatch,
        matchId,
        sales: splitByFlavor(pizzas, flavorWeights(input), rand),
      });
    }
  });
  return rows;
}

// ---------------------------------------------------------------------------
// SQL
// ---------------------------------------------------------------------------
const q = (s: string | null) => (s === null ? "null" : `'${s.replace(/'/g, "''")}'`);

export function buildSeedSql(): string {
  const history = generateShiftHistory();
  const ingredientId = Object.fromEntries(INGREDIENTS.map((i) => [i.key, i.id])) as Record<IngredientKey, string>;
  const R = q(RESTAURANT_ID);
  const lines: string[] = [];
  lines.push(
    "-- Generado por scripts/generate-seed.ts. No editar a mano: regenerar.",
    `-- Semilla ${SEED}. Historial ${START_DATE} a ${END_DATE} (${history.length} turnos).`,
    "begin;",
    "",
    "-- Idempotente: borrar el restaurante demo borra en cascada todo lo demás.",
    `delete from public.restaurants where id = ${R};`,
    `delete from public.football_matches where id in (${MATCHES.map((m) => q(m.id)).join(", ")});`,
    "",
    "insert into public.restaurants (id, name, lat, lon, address) values",
    `  (${R}, 'Pomodoro & Basilico', ${LOCATION.lat}, ${LOCATION.lon}, 'Palermo, CABA');`,
    "",
    "insert into public.products (id, restaurant_id, name, category) values",
    PRODUCTS.map((p) => `  (${q(p.id)}, ${R}, ${q(p.name)}, 'pizza')`).join(",\n") + ";",
    "",
    "insert into public.ingredients (id, restaurant_id, name, unit, pack_size, pack_label, stock_on_hand, stock_counted_at) values",
    INGREDIENTS.map(
      (i) =>
        `  (${q(i.id)}, ${R}, ${q(i.name)}, ${q(i.unit)}, ${i.packSize ?? "null"}, ${q(i.packLabel)}, ${i.stock}, now())`,
    ).join(",\n") + ";",
    "",
    "insert into public.recipe_items (product_id, ingredient_id, quantity) values",
    PRODUCTS.flatMap((p) =>
      Object.entries(RECIPES[p.key]).map(
        ([ing, qty]) => `  (${q(p.id)}, ${q(ingredientId[ing as IngredientKey])}, ${qty})`,
      ),
    ).join(",\n") + ";",
    "",
    "insert into public.football_matches (id, kickoff_at, home_team, away_team, competition, importance, source) values",
    MATCHES.map(
      (m) =>
        `  (${q(m.id)}, '${m.kickoffLocal}:00-03:00', ${q(m.home)}, ${q(m.away)}, ${q(m.competition)}, 'alta', ${q(m.source)})`,
    ).join(",\n") + ";",
    "",
    "insert into public.shift_history",
    "  (id, restaurant_id, shift_date, shift, orders_count, temperature_c, precipitation_mm,",
    "   is_holiday, holiday_name, is_big_match, match_id, weather_source) values",
    history
      .map(
        (h) =>
          `  (${q(h.id)}, ${R}, ${q(h.shiftDate)}, ${q(h.shift)}, ${h.ordersCount}, ${h.temperatureC}, ${h.precipitationMm}, ` +
          `${h.isHoliday}, ${q(h.holidayName)}, ${h.isBigMatch}, ${q(h.matchId)}, 'simulated')`,
      )
      .join(",\n") + ";",
    "",
    "insert into public.shift_product_sales (shift_history_id, product_id, units_sold) values",
    history.flatMap((h) => PRODUCTS.map((p) => `  (${q(h.id)}, ${q(p.id)}, ${h.sales[p.key]})`)).join(",\n") + ";",
    "",
    "commit;",
    "",
  );
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(buildSeedSql());
}
