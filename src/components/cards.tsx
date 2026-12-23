"use client";

import { useEffect, useRef, useState } from "react";
import type { DaySummaryResult, SummaryResult } from "@/lib/closing";
import type { Shift } from "@/lib/domain/dates";
import type { GroupedSales } from "@/lib/domain/salesHistory";
import type { DayForecastOutcome, ForecastOutcome } from "@/lib/forecast";
import type { ShoppingListResult } from "@/lib/shoppingList";
import type { SalesHistoryResult } from "@/lib/tools/getSalesHistory";
import type { StockListResult } from "@/lib/tools/getStock";
import {
  buyLabel,
  byShift,
  capitalize,
  commonShifts,
  CONDITION_TEXT,
  daysLabel,
  factorText,
  formatNumber,
  formatQty,
  listText,
  periodLabel,
  shiftLabel,
  shiftName,
} from "./cardsUi";

type Ok<T> = Extract<T, { ok: true }>;

// Dibujo de cada sabor, como en la maqueta.
const TOPPINGS: Record<string, React.ReactNode> = {
  Muzzarella: <path d="M12 17q4-4 8 0t8 0M11 24q4-4 8 0t8 0" />,
  Napolitana: (
    <g fill="currentColor" stroke="none">
      <circle cx="15" cy="15" r="4" />
      <circle cx="26" cy="17" r="4" />
      <circle cx="19" cy="26" r="4" />
    </g>
  ),
  "Jamón y morrones": <path d="M12 14l7 3M23 13l5 5M13 25l7-2M24 27l4-4" />,
  Fugazzeta: (
    <>
      <circle cx="16" cy="17" r="4.5" />
      <circle cx="25" cy="24" r="4.5" />
    </>
  ),
  Calabresa: (
    <g fill="currentColor" stroke="none">
      {[
        [14, 15],
        [24, 13],
        [28, 22],
        [20, 21],
        [14, 26],
        [23, 29],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" />
      ))}
    </g>
  ),
  "Cuatro quesos": <path d="M20 8v24M8 20h24" />,
};

function Pie({ product }: { product: string }) {
  return (
    <svg className="pie" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="17.5" />
      <circle cx="20" cy="20" r="13.5" strokeWidth="1.2" opacity=".45" />
      {TOPPINGS[product]}
    </svg>
  );
}

/** Total del día y cuántas pizzas van en cada turno. */
function ShiftTotals({
  total,
  label,
  shifts,
}: {
  total: number;
  label: string;
  shifts: { shift: string; pizzas: number }[];
}) {
  return (
    <div className="big day">
      <div>
        <b>{total}</b>
        <span>{label}</span>
      </div>
      {shifts.map((s) => (
        <div key={s.shift}>
          <b>{s.pizzas}</b>
          <span>{shiftName(s.shift)}</span>
        </div>
      ))}
    </div>
  );
}

function Notes({ items }: { items: string[] }) {
  return items.map((n) => (
    <p key={n} className="note">
      {n}
    </p>
  ));
}

/** Clima, feriado, partidos y cuánto movió cada condición en un turno. */
function Reasons({ data, title, notes }: { data: Ok<ForecastOutcome>; title: string; notes: string[] }) {
  const active = Object.entries(data.conditions)
    .filter(([, on]) => on)
    .map(([k]) => k);
  const { weather, holiday, matches } = data.signals;
  const hypothetical = Object.keys(data.scenario ?? {}).length > 0;
  return (
    <div className="what">
      <h4>{title}</h4>
      <ul className="ver">
        {weather.ok ? (
          <li>
            Clima: {formatNumber(weather.temperatureC)} °C y {formatNumber(weather.precipitationMm)} mm de lluvia
          </li>
        ) : (
          <li>Clima: sin datos ({weather.reason})</li>
        )}
        {holiday.ok ? (
          <li>{holiday.isHoliday ? `Feriado: ${holiday.name}` : "No es feriado"}</li>
        ) : (
          <li>Feriados: sin datos ({holiday.reason})</li>
        )}
        {matches.ok ? (
          matches.matches.length ? (
            matches.matches.map((m) => (
              <li key={m.kickoffLocal + m.home}>
                Partido: {m.home} vs {m.away}, {m.kickoffLocal.slice(11)} h ({m.competition}, importancia {m.importance}
                )
              </li>
            ))
          ) : (
            <li>No hay partidos importantes</li>
          )
        ) : (
          <li>Partidos: sin datos ({matches.reason})</li>
        )}
        {active.map((c) => {
          const factors = data.products
            .map((p) => p.factors[c as keyof typeof p.factors])
            .filter((f): f is number => f !== undefined);
          if (!factors.length) return null;
          const avg = factors.reduce((a, b) => a + b, 0) / factors.length;
          return (
            <li key={c}>
              {CONDITION_TEXT[c]}: {factorText(avg)} en promedio
              {hypothetical && data.scenario[c as keyof typeof data.scenario] !== undefined ? " (supuesto)" : ""}
            </li>
          );
        })}
      </ul>
      {notes.map((n) => (
        <p key={n} className="note">
          {n}
        </p>
      ))}
    </div>
  );
}

export function PlanCard({ data }: { data: Ok<ForecastOutcome> }) {
  const products = [...data.products].sort((a, b) => b.predicted - a.predicted);
  const max = Math.max(1, ...products.map((p) => p.predicted));
  const baseTotal = Math.round(products.reduce((a, p) => a + p.base, 0));
  // El sabor que más sube en proporción a un turno normal; si nada sube, el más pedido.
  const rising = products.filter((p) => p.predicted > p.base);
  const star = rising.length
    ? rising.reduce((a, b) => (b.predicted / b.base > a.predicted / a.base ? b : a))
    : products[0];
  const hypothetical = Object.keys(data.scenario ?? {}).length > 0;

  return (
    <section className="card plan" aria-label="Qué preparar">
      <div className="top">
        <h3>{hypothetical ? "Qué preparar (escenario)" : "Qué preparar"}</h3>
        <span>{shiftLabel(data.date, data.shift)}</span>
      </div>
      <div className="big">
        <div>
          <b>{data.totalPizzas}</b>
          <span>pizzas en total</span>
        </div>
        {star && (
          <div>
            <b>{star.predicted}</b>
            <span>
              de {star.product.toLowerCase()}, {star.predicted > star.base ? "lo que más sube" : "la más pedida"}
            </span>
          </div>
        )}
      </div>
      <div className="piz">
        {products.map((p) => {
          const extra = p.predicted - Math.round(p.base);
          return (
            <div key={p.product}>
              <Pie product={p.product} />
              <span>{p.product}</span>
              <div className="tr">
                <i
                  style={{
                    width: `${(p.predicted / max) * 100}%`,
                    ["--c" as string]: `${p.predicted ? Math.min(1, p.base / p.predicted) * 100 : 100}%`,
                  }}
                />
              </div>
              <b>{p.predicted}</b>
              <small>{extra > 0 ? `+${extra}` : ""}</small>
            </div>
          );
        })}
      </div>
      {data.totalPizzas > baseTotal && (
        <p className="note">
          <i className="dt" />
          Lo que suma sobre un {data.dayName} normal ({baseTotal} pizzas)
        </p>
      )}
      <Reasons data={data} title="Qué lo mueve" notes={[...data.notes, ...data.warnings]} />
    </section>
  );
}

/** Los partidos vienen por fecha: en la tarjeta del día, cada turno muestra solo los suyos. */
function ownMatches(shift: Ok<ForecastOutcome>): Ok<ForecastOutcome> {
  const { matches } = shift.signals;
  if (!matches.ok) return shift;
  return {
    ...shift,
    signals: {
      ...shift.signals,
      matches: { ...matches, matches: matches.matches.filter((m) => m.shift === shift.shift) },
    },
  };
}

/** Predicción sin turno: el total del día y los dos turnos por separado. */
export function DayPlanCard({ data }: { data: Ok<DayForecastOutcome> }) {
  const products = [...data.products].sort((a, b) => b.predicted - a.predicted);
  const max = Math.max(1, ...products.map((p) => p.predicted));
  const hypothetical = data.shifts.some((s) => Object.keys(s.scenario ?? {}).length > 0);
  return (
    <section className="card plan" aria-label="Qué preparar en el día">
      <div className="top">
        <h3>{hypothetical ? "Qué preparar (escenario)" : "Qué preparar"}</h3>
        <span>
          {shiftLabel(
            data.date,
            data.shifts.map((s) => s.shift),
          )}
        </span>
      </div>
      <ShiftTotals
        total={data.totalPizzas}
        label="pizzas en total"
        shifts={data.shifts.map((s) => ({ shift: s.shift, pizzas: s.totalPizzas }))}
      />
      <div className="piz day">
        {products.map((p) => (
          <div key={p.product}>
            <Pie product={p.product} />
            <span>
              {p.product}
              <small>
                {byShift(data.shifts, (s) => s.products.find((x) => x.product === p.product)?.predicted ?? 0)}
              </small>
            </span>
            <div className="tr">
              <i style={{ width: `${(p.predicted / max) * 100}%` }} />
            </div>
            <b>{p.predicted}</b>
          </div>
        ))}
      </div>
      {data.shifts.map((s) => (
        <Reasons key={s.shift} data={ownMatches(s)} title={`Qué lo mueve: ${shiftName(s.shift)}`} notes={s.notes} />
      ))}
      <Notes items={data.warnings} />
    </section>
  );
}

/** Las listas de conversaciones viejas traen { date, shifts } en vez de days. */
type OldShoppingList = Omit<Ok<ShoppingListResult>, "days"> & { days?: undefined; date: string; shifts: Shift[] };

function withDays(data: Ok<ShoppingListResult> | OldShoppingList): Ok<ShoppingListResult> {
  if (data.days) return data;
  const { date, shifts, pizzasByFlavor, totalPizzas, prep } = data;
  return {
    ...data,
    days: [{ date, shifts, label: "", pizzasByFlavor, totalPizzas, normalPizzas: totalPizzas, reasons: [], prep }],
  };
}

type ShoppingCardProps = {
  data: Ok<ShoppingListResult> | OldShoppingList;
  /** Insumos que ya estaban marcados como comprados. */
  bought: string[];
  /** false mientras se escribe la respuesta: todavía no está en la base y lo marcado espera. */
  ready: boolean;
  onBought: (names: string[]) => Promise<boolean>;
};

export function ShoppingCard({ data: saved, bought, ready, onBought }: ShoppingCardProps) {
  const data = withDays(saved);
  const [got, setGot] = useState<ReadonlySet<string>>(() => new Set(bought));
  const [unsaved, setUnsaved] = useState(false);
  const changed = useRef(false);
  const [copied, setCopied] = useState<string | null>(null);
  const pending = data.buy.filter((i) => !got.has(i.ingredient)).length;
  const { days } = data;
  const several = days.length > 1;
  const label = daysLabel(days);

  function toggle(ingredient: string) {
    changed.current = true;
    setGot((current) => {
      const next = new Set(current);
      if (!next.delete(ingredient)) next.add(ingredient);
      return next;
    });
  }

  useEffect(() => {
    if (!ready || !changed.current) return;
    changed.current = false;
    void onBought([...got]).then((ok) => setUnsaved(!ok));
  }, [ready, got, onBought]);

  function copy() {
    const text = [
      `Compras para el ${label.toLowerCase()}`,
      ...data.buy.map((i) => `- ${i.ingredient}: ${buyLabel(i)}`),
    ].join("\n");
    navigator.clipboard.writeText(text).then(
      () => setCopied("Lista copiada"),
      () => setCopied("No se pudo copiar"),
    );
  }

  return (
    <section className="card buy" aria-label="Lista de compras">
      <div className="top">
        <h3>Lista de compras</h3>
        <span>
          {label}, {data.totalPizzas} pizzas
        </span>
      </div>
      {data.buy.length > 0 && (
        <div className="shop">
          {data.buy.map((i) => {
            const done = got.has(i.ingredient);
            return (
              <div key={i.ingredient} className={done ? "ok" : undefined}>
                <button
                  type="button"
                  className="tick"
                  aria-pressed={done}
                  aria-label={`Marcar ${i.ingredient.toLowerCase()} como comprado`}
                  onClick={() => toggle(i.ingredient)}
                >
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 13l5 5L20 7" />
                  </svg>
                </button>
                <span className="nm">
                  {i.ingredient}
                  <small>
                    Necesitás {formatQty(i.withMargin, i.unit)}, tenés {formatQty(i.stock, i.unit)}
                  </small>
                </span>
                <b className="q">
                  <small>Comprar</small>
                  {buyLabel(i)}
                </b>
              </div>
            );
          })}
        </div>
      )}
      {data.covered.length > 0 && (
        <p className="note">Alcanza con el stock: {data.covered.map((i) => i.ingredient.toLowerCase()).join(", ")}.</p>
      )}
      <div className="what">
        {several && (
          <>
            <h4>Qué se espera cada día</h4>
            <ul className="ver">
              {days.map((d) => (
                <li key={d.date}>
                  {capitalize(d.label)}
                  {commonShifts(days) ? "" : `, ${d.shifts.map(shiftName).join(" y ")}`}: {d.totalPizzas} pizzas
                  {d.reasons.length > 0 && `, por ${listText(d.reasons)} (lo normal son ${d.normalPizzas})`}. Preparar{" "}
                  {d.prep.doughBalls} bollos y {formatNumber(d.prep.sauceKg)} kg de salsa.
                </li>
              ))}
            </ul>
          </>
        )}
        <h4>{several ? "Para preparar en total" : "Para preparar antes del turno"}</h4>
        <p className="ver">
          {data.prep.doughBalls} bollos de masa y {formatNumber(data.prep.sauceKg)} kg de salsa. Incluye un margen del{" "}
          {Math.round(data.margin * 100)} %.
        </p>
        {data.warnings.map((w) => (
          <p key={w} className="note">
            {w}
          </p>
        ))}
      </div>
      <div className="end">
        <p className="ver" role="status">
          <b>
            {data.buy.length === 0
              ? several
                ? "Tenés todo para esos días."
                : "Tenés todo para el turno."
              : pending
                ? `Falta comprar ${pending} ${pending === 1 ? "insumo" : "insumos"}.`
                : "Ya está todo comprado."}
          </b>
          {copied ? ` ${copied}.` : ""}
          {unsaved ? " No pude guardar lo que marcaste." : ""}
        </p>
        {data.buy.length > 0 && (
          <button type="button" className="pill dark" onClick={copy}>
            Copiar lista
          </button>
        )}
      </div>
    </section>
  );
}

/** El stock cargado. Es para mirar: se cambia contándolo en el chat o desde "Administrador". */
export function StockCard({ data }: { data: Ok<StockListResult> }) {
  return (
    <section className="card" aria-label="Stock">
      <div className="top">
        <h3>Stock</h3>
        <span>{data.items.length === 1 ? "1 insumo" : `${data.items.length} insumos`}</span>
      </div>
      <div className="shop read">
        {data.items.map((i) => (
          <div key={i.ingredient}>
            <span className="nm">
              {i.ingredient}
              <small>{i.countedOn ? `Contado el ${i.countedOn}` : "Todavía no se contó"}</small>
            </span>
            <b className="q">{formatQty(i.quantity, i.unit)}</b>
          </div>
        ))}
      </div>
      <p className="note">{data.note}</p>
    </section>
  );
}

type SummaryData = Ok<SummaryResult>;

/** Vendido (barra) contra previsto (marca) por sabor. */
function SoldRows({ products }: { products: SummaryData["products"] }) {
  const top = Math.max(1, ...products.flatMap((p) => [p.sold, p.predicted]));
  return (
    <div className="piz res">
      {products.map((p) => (
        <div key={p.product}>
          <Pie product={p.product} />
          <span>{p.product}</span>
          <div className="tr">
            <i style={{ width: `${(p.sold / top) * 100}%` }} />
            <u style={{ left: `${(p.predicted / top) * 100}%` }} />
          </div>
          <b>{p.sold}</b>
          <small>{p.diff ? `${Math.abs(p.diff)} ${p.diff > 0 ? "más" : "menos"}` : "justo"}</small>
        </div>
      ))}
    </div>
  );
}

function IngredientDiffs({ ingredients }: { ingredients: SummaryData["ingredients"] }) {
  const off = ingredients.filter((i) => i.status !== "justo");
  if (off.length === 0) return null;
  return (
    <div className="what">
      <h4>Insumos</h4>
      <ul className="ver">
        {off.map((i) => (
          <li key={i.ingredient}>
            {i.ingredient}: {i.status} {formatQty(Math.abs(i.diff), i.unit)}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SummaryCard({ data }: { data: SummaryData }) {
  return (
    <section className="card" aria-label="Resumen del turno">
      <div className="top">
        <h3>Previsto y vendido</h3>
        <span>{shiftLabel(data.date, data.shift)}</span>
      </div>
      <div className="big">
        <div>
          <b>{data.totals.sold}</b>
          <span>pizzas vendidas</span>
        </div>
        <div>
          <b>{data.totals.predicted}</b>
          <span>pizzas previstas</span>
        </div>
      </div>
      <SoldRows products={data.products} />
      <p className="note">
        <i className="dt" />
        Lo previsto ({data.predictedFrom})
      </p>
      <IngredientDiffs ingredients={data.ingredients} />
    </section>
  );
}

/** Resumen sin turno: lo vendido en el día, contra lo previsto y por turno. */
export function DaySummaryCard({ data }: { data: Ok<DaySummaryResult> }) {
  return (
    <section className="card" aria-label="Resumen del día">
      <div className="top">
        <h3>Previsto y vendido</h3>
        <span>
          {shiftLabel(
            data.date,
            data.shifts.map((s) => s.shift),
          )}
        </span>
      </div>
      <ShiftTotals
        total={data.totals.sold}
        label={`vendidas de ${data.totals.predicted} previstas`}
        shifts={data.shifts.map((s) => ({ shift: s.shift, pizzas: s.totals.sold }))}
      />
      <SoldRows products={data.products} />
      <p className="note">
        <i className="dt" />
        Lo previsto ({byShift(data.shifts, (s) => `${s.totals.predicted}, ${s.predictedFrom}`)})
      </p>
      <IngredientDiffs ingredients={data.ingredients} />
      <Notes items={data.warnings} />
    </section>
  );
}

/** Barras horizontales, de más a menos vendida. Un solo color: el largo ya dice todo. */
export function HistoryCard({ data }: { data: Ok<SalesHistoryResult> }) {
  if (data.groupBy && data.groups && data.best)
    return <GroupedCard data={data} groupBy={data.groupBy} groups={data.groups} best={data.best} />;
  const [best] = data.products;
  const max = Math.max(1, best?.units ?? 0);
  return (
    <section className="card" aria-label="Ventas por sabor">
      <div className="top">
        <h3>Ventas por sabor</h3>
        <span>{periodLabel(data.period, data.dayName, data.shift)}</span>
      </div>
      <div className="big long">
        <div>
          <b>{formatNumber(data.totalPizzas)}</b>
          <span>pizzas en {data.shiftsCount === 1 ? "1 turno" : `${formatNumber(data.shiftsCount)} turnos`}</span>
        </div>
        {best && (
          <div>
            <b>{formatNumber(best.sharePercent)} %</b>
            <span>{best.product}, la más vendida</span>
          </div>
        )}
      </div>
      <div className="piz his">
        {data.products.map((p) => (
          <div key={p.product} title={`${p.product}: ${formatNumber(p.averagePerShift)} por turno en promedio`}>
            <Pie product={p.product} />
            <span>{p.product}</span>
            <div className="tr">
              <i style={{ width: `${(p.units / max) * 100}%` }} />
            </div>
            <b>{formatNumber(p.units)}</b>
            <small>{formatNumber(p.sharePercent)} %</small>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Barras por día de la semana (promedio por día) o por mes (total), en orden de calendario. */
function GroupedCard({
  data,
  groupBy,
  groups,
  best,
}: { data: Ok<SalesHistoryResult> } & Omit<GroupedSales, "ranking">) {
  const byDay = groupBy === "dia";
  const value = (g: GroupedSales["best"]) => (byDay ? Math.round(g.averagePerDay) : g.units);
  const max = Math.max(1, ...groups.map(value));
  const incomplete = groups.filter((g) => g.incomplete).map((g) => g.label);
  const title = byDay ? "Ventas por día de la semana" : "Ventas por mes";
  return (
    <section className="card" aria-label={title}>
      <div className="top">
        <h3>{title}</h3>
        <span>{periodLabel(data.period, data.dayName, data.shift)}</span>
      </div>
      <div className="big long">
        <div>
          <b>{formatNumber(value(best))}</b>
          <span>
            {byDay ? `pizzas en promedio: ${best.label}, el mejor día` : `pizzas en ${best.label}, el mejor mes`}
          </span>
        </div>
        <div>
          <b>{formatNumber(data.totalPizzas)}</b>
          <span>pizzas en todo el período</span>
        </div>
      </div>
      <div className={byDay ? "piz grp" : "piz grp avg"}>
        {groups.map((g) => (
          <div
            key={g.label}
            title={`${capitalize(g.label)}: ${formatNumber(g.units)} pizzas en ${formatNumber(g.days)} ${g.days === 1 ? "día" : "días"}`}
          >
            <span>
              {capitalize(g.label)}
              {g.incomplete && "*"}
            </span>
            <div className="tr">
              <i style={{ width: `${(value(g) / max) * 100}%` }} />
            </div>
            <b>{formatNumber(value(g))}</b>
            {!byDay && <small>{formatNumber(Math.round(g.averagePerDay))}/día</small>}
          </div>
        ))}
      </div>
      {byDay && <p className="note">Pizzas por día, en promedio.</p>}
      {incomplete.length > 0 && (
        <p className="note">
          * {incomplete.length === 1 ? "Mes incompleto" : "Meses incompletos"}: no hay ventas cargadas de todos los días
          de {listText(incomplete)}. Para comparar, mirá el promedio por día.
        </p>
      )}
    </section>
  );
}
