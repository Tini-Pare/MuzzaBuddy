"use client";

import { useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Ingredient } from "@/lib/data/inventory";
import type { CsvError } from "@/lib/domain/csv";
import { stockTemplate } from "@/lib/domain/stockCsv";
import { formatAmount, type BaseUnit } from "@/lib/domain/units";
import type { StockImportResult } from "@/lib/stock";
import { formatWhen } from "./chatUi";
import { CsvErrors, csvHref, CsvPick } from "./CsvFields";
import type { DialogHandle } from "./dialogHandle";
import "./forms.css";
import { postJson } from "./postJson";
import { SuccessNotice } from "./SuccessNotice";

const UNITS: Record<BaseUnit, string> = { kg: "kg", l: "l", unidad: "u." };
const amount = (quantity: number, unit: BaseUnit) => `${formatAmount(quantity)} ${UNITS[unit]}`;

type Preview = Extract<StockImportResult, { ok: true }>;
type Step =
  | { name: "view" }
  | { name: "guide"; errors?: CsvError[]; problem?: string }
  | { name: "preview"; csv: string; result: Preview; problem?: string }
  | { name: "done"; result: Preview };

// El botón que se apretó ya no existe: el foco pasa al título, así el teclado y el lector de pantalla siguen ahí.
const focusOnMount = (el: HTMLElement | null) => el?.focus();

/** "Stock": el último conteo de cada insumo, solo para ver. Se actualiza importando un CSV. */
export function StockDialog({ ref }: { ref: Ref<DialogHandle> }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Ingredient[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState<Step>({ name: "view" });
  const [busy, setBusy] = useState(false);

  async function open() {
    setItems(null);
    setFailed(false);
    setStep({ name: "view" });
    dialogRef.current?.showModal();
    try {
      const res = await fetch("/api/stock");
      if (res.ok) setItems(((await res.json()) as { items: Ingredient[] }).items);
      else setFailed(true);
    } catch {
      setFailed(true);
    }
  }

  useImperativeHandle(ref, () => ({ open }));

  async function onCsv(csv: string) {
    setBusy(true);
    const answer = await postJson<StockImportResult>("/api/stock/import", { csv, confirm: false });
    setBusy(false);
    if ("error" in answer) setStep({ name: "guide", problem: answer.error });
    else if (!answer.data.ok) setStep({ name: "guide", errors: answer.data.errors });
    else setStep({ name: "preview", csv, result: answer.data });
  }

  async function save(csv: string, result: Preview) {
    setBusy(true);
    const answer = await postJson<StockImportResult>("/api/stock/import", { csv, confirm: true });
    setBusy(false);
    if ("error" in answer) setStep({ name: "preview", csv, result, problem: answer.error });
    else if (!answer.data.ok) setStep({ name: "guide", errors: answer.data.errors });
    else setStep({ name: "done", result: answer.data });
  }

  const close = () => dialogRef.current?.close();
  const last = items
    ?.flatMap((i) => i.stockCountedAt ?? [])
    .sort()
    .at(-1);

  return (
    <dialog ref={dialogRef} className="sheet" aria-labelledby={titleId}>
      {step.name === "view" && (
        <div className="fields fit" aria-busy={!items && !failed}>
          <h2 id={titleId}>Stock</h2>
          <p className="help">Lo que había en el último conteo. Las ventas no lo descuentan.</p>
          {failed ? (
            <p className="problem" role="alert">
              No pude leer el stock. Cerrá y probá de nuevo.
            </p>
          ) : (
            <div className="last one" role="status">
              <div>
                <small>Último conteo</small>
                {items ? (
                  <b className="soft-in">{last ? formatWhen(last) : "Todavía no se contó"}</b>
                ) : (
                  <i className="sk" />
                )}
              </div>
            </div>
          )}
          <div className="scroll">
            {!items && !failed && (
              <div className="stack" aria-hidden="true">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <i className="sk" key={i} />
                ))}
              </div>
            )}
            {items && (
              <table className="soft-in">
                <thead>
                  <tr>
                    <th scope="col">Insumo</th>
                    <th scope="col">Contado</th>
                    <th scope="col" className="num">
                      Cantidad
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td>{item.stockCountedAt ? formatWhen(item.stockCountedAt) : "Sin contar"}</td>
                      <td className="num">
                        <b>{amount(item.stock, item.unit)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="actions">
            <button type="button" className="plain" onClick={close}>
              Cerrar
            </button>
            <button type="button" className="save" onClick={() => setStep({ name: "guide" })} disabled={!items}>
              Importar stock
            </button>
          </div>
        </div>
      )}

      {step.name === "guide" && items && (
        <div className="fields fit soft-in" aria-busy={busy}>
          <h2 id={titleId} tabIndex={-1} ref={focusOnMount}>
            Importar stock
          </h2>
          <div className="scroll">
            {step.errors ? (
              <CsvErrors errors={step.errors} />
            ) : (
              <ol className="steps">
                <li>
                  <a className="link" href={csvHref(stockTemplate(items))} download="planilla-stock.csv">
                    Descargá la planilla
                  </a>
                  <small>Ya trae todos tus insumos con su unidad.</small>
                </li>
                <li>
                  <b>Completá la columna “cantidad”</b>
                  <small>Lo que dejes vacío queda como está. La unidad puede ser kg, g, bolsa, lata o unidad.</small>
                </li>
                <li>
                  <b>Subila como CSV</b>
                  <small>Antes de guardar te muestro qué cambia.</small>
                </li>
              </ol>
            )}
          </div>
          {step.problem && (
            <p className="problem" role="alert">
              {step.problem}
            </p>
          )}
          <CsvPick busy={busy} onCsv={onCsv} onProblem={(problem) => setStep({ name: "guide", problem })} />
          <div className="actions">
            <button type="button" className="plain" onClick={() => setStep({ name: "view" })} disabled={busy}>
              Volver
            </button>
          </div>
        </div>
      )}

      {step.name === "preview" && (
        <div className="fields fit soft-in" aria-busy={busy}>
          <h2 id={titleId} tabIndex={-1} ref={focusOnMount}>
            Importar stock
          </h2>
          <p>
            Leí <b>{step.result.counts.length === 1 ? "1 insumo" : `${step.result.counts.length} insumos`}</b>. Todavía
            no guardé nada.
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Insumo</th>
                  <th scope="col" className="num">
                    Antes
                  </th>
                  <th scope="col" className="num">
                    Ahora
                  </th>
                </tr>
              </thead>
              <tbody>
                {step.result.counts.map((c) => (
                  <tr key={c.name}>
                    <td>{c.name}</td>
                    <td className="num">{amount(c.previous, c.unit)}</td>
                    <td className="num">
                      <b>{amount(c.quantity, c.unit)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {step.result.untouched.length > 0 && (
              <p className="help">Quedan como estaban: {step.result.untouched.join(", ")}.</p>
            )}
          </div>
          {step.problem && (
            <p className="problem" role="alert">
              {step.problem}
            </p>
          )}
          <div className="actions">
            <button type="button" className="plain" disabled={busy} onClick={() => setStep({ name: "guide" })}>
              Elegir otro archivo
            </button>
            <button type="button" className="save" disabled={busy} onClick={() => save(step.csv, step.result)}>
              {busy ? "Guardando…" : "Guardar stock"}
            </button>
          </div>
        </div>
      )}

      {step.name === "done" && (
        <SuccessNotice
          titleId={titleId}
          title="Stock guardado"
          stats={[[String(step.result.counts.length), step.result.counts.length === 1 ? "insumo" : "insumos"]]}
          onClose={close}
        >
          <p>La próxima lista de compras ya usa este conteo.</p>
        </SuccessNotice>
      )}
    </dialog>
  );
}
