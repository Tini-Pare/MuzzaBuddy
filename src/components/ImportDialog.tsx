"use client";

import { useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { dayLabel, SHIFT_NAMES } from "@/lib/domain/dates";
import type { CsvError } from "@/lib/domain/csv";
import { CSV_TEMPLATE } from "@/lib/domain/salesCsv";
import type { ImportResult, LastLoad } from "@/lib/salesImport";
import { formatNumber } from "./cardsUi";
import { formatWhen } from "./chatUi";
import { CsvErrors, csvHref, CsvPick } from "./CsvFields";
import "./forms.css";
import type { DialogHandle } from "./dialogHandle";
import { postJson } from "./postJson";
import { SuccessNotice } from "./SuccessNotice";

const COLUMNS = [
  ["fecha", "El día del turno", "18/12/2026"],
  ["turno", "mediodia o noche", "noche"],
  ["producto", "Como figura en “Recetas”", "Napolitana"],
  ["unidades", "Cuántas, sin decimales", "42"],
];

type Preview = Extract<ImportResult, { ok: true }>;
type Step =
  | { name: "guide"; errors?: CsvError[]; problem?: string }
  | { name: "preview"; csv: string; result: Preview; problem?: string }
  | { name: "done"; result: Preview };

const day = (iso: string) => iso.split("-").reverse().map(Number).join("/");

/** Hasta cuándo hay ventas y cuándo se cargaron, para no subir dos veces lo mismo. */
function LastLoadNotice({ last }: { last: LastLoad | "loading" | "failed" }) {
  if (last === "failed")
    return (
      <p className="warn" role="status">
        No pude leer cuándo fue la última carga. Podés importar igual: antes de guardar te digo qué turnos ya estaban.
      </p>
    );
  const ready = last !== "loading";
  const sales = ready ? last.sales : null;
  const counted = ready ? last.stockCountedAt : null;
  return (
    <div className="last" role="status" aria-busy={!ready}>
      <div>
        <small>Ventas cargadas hasta</small>
        {ready ? (
          <p className="soft-in">
            <b>{sales ? `${dayLabel(sales.date)}, ${SHIFT_NAMES[sales.shift]}` : "Todavía no hay ventas"}</b>
            {sales && <small>Última carga: {formatWhen(sales.loadedAt)}</small>}
          </p>
        ) : (
          <i className="sk" />
        )}
      </div>
      <div>
        <small>Último conteo de stock</small>
        {ready ? (
          <p className="soft-in">
            <b>{counted ? formatWhen(counted) : "Todavía no se contó"}</b>
            <small>Importar ventas no lo cambia</small>
          </p>
        ) : (
          <i className="sk" />
        )}
      </div>
    </div>
  );
}

/** "Importar ventas": guía del archivo, vista previa y confirmación. */
export function ImportDialog({ ref }: { ref: Ref<DialogHandle> }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>({ name: "guide" });
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<LastLoad | "loading" | "failed">("loading");

  useImperativeHandle(ref, () => ({
    async open() {
      setStep({ name: "guide" });
      setLast("loading");
      dialogRef.current?.showModal();
      try {
        const res = await fetch("/api/sales/import");
        setLast(res.ok ? ((await res.json()) as LastLoad) : "failed");
      } catch {
        setLast("failed");
      }
    },
  }));

  async function onCsv(csv: string) {
    setBusy(true);
    const answer = await postJson<ImportResult>("/api/sales/import", { csv, confirm: false });
    setBusy(false);
    if ("error" in answer) setStep({ name: "guide", problem: answer.error });
    else if (!answer.data.ok) setStep({ name: "guide", errors: answer.data.errors });
    else setStep({ name: "preview", csv, result: answer.data });
  }

  async function save(csv: string, result: Preview) {
    setBusy(true);
    const answer = await postJson<ImportResult>("/api/sales/import", { csv, confirm: true });
    setBusy(false);
    if ("error" in answer) setStep({ name: "preview", csv, result, problem: answer.error });
    else if (!answer.data.ok) setStep({ name: "guide", errors: answer.data.errors });
    else setStep({ name: "done", result: answer.data });
  }

  const close = () => dialogRef.current?.close();

  return (
    <dialog ref={dialogRef} className="sheet" aria-labelledby={titleId}>
      <div className="fields fit" aria-busy={busy}>
        {step.name !== "done" && <h2 id={titleId}>Importar ventas</h2>}

        {step.name === "guide" && (
          <>
            <div className="scroll">
              {step.errors ? (
                <CsvErrors errors={step.errors} />
              ) : (
                <>
                  <LastLoadNotice last={last} />
                  <p className="help">
                    Subí un CSV con una fila por producto y turno, de hasta un año atrás. En Excel o Google Sheets,
                    guardalo como CSV. El clima y los feriados los completo yo.
                  </p>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Columna</th>
                        <th scope="col">Qué va</th>
                        <th scope="col">Ejemplo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {COLUMNS.map(([name, what, example]) => (
                        <tr key={name}>
                          <th scope="row">{name}</th>
                          <td>{what}</td>
                          <td>{example}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
            {step.problem && (
              <p className="problem" role="alert">
                {step.problem}
              </p>
            )}
            <CsvPick busy={busy} onCsv={onCsv} onProblem={(problem) => setStep({ name: "guide", problem })} />
            <div className="actions">
              <a className="link" href={csvHref(CSV_TEMPLATE)} download="plantilla-ventas.csv">
                Descargar la plantilla
              </a>
              <button type="button" className="plain" onClick={close}>
                Cerrar
              </button>
            </div>
          </>
        )}

        {step.name === "preview" && (
          <>
            <div className="scroll">
              <p>
                Leí{" "}
                <b>{step.result.summary.shiftsCount === 1 ? "1 turno" : `${step.result.summary.shiftsCount} turnos`}</b>
                {step.result.summary.from === step.result.summary.to
                  ? ` del ${day(step.result.summary.from)}`
                  : `, del ${day(step.result.summary.from)} al ${day(step.result.summary.to)}`}
                . Todavía no guardé nada.
              </p>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Producto</th>
                    <th scope="col" className="num">
                      Unidades
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {step.result.summary.products.map((p) => (
                    <tr key={p.product}>
                      <td>{p.product}</td>
                      <td className="num">{formatNumber(p.units)}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row">Total</th>
                    <th className="num">{formatNumber(step.result.summary.totalPizzas)}</th>
                  </tr>
                </tbody>
              </table>
              {step.result.summary.replaced.length > 0 && (
                <p className="warn">
                  Ojo:{" "}
                  {step.result.summary.replaced.length === 1
                    ? "1 turno ya estaba cargado y se reemplaza"
                    : step.result.summary.replaced.length === step.result.summary.shiftsCount
                      ? "todos los turnos de este archivo ya estaban cargados y se reemplazan"
                      : `${step.result.summary.replaced.length} turnos ya estaban cargados y se reemplazan`}{" "}
                  (
                  {step.result.summary.replaced
                    .slice(0, 3)
                    .map((s) => `${day(s.date)} ${SHIFT_NAMES[s.shift]}`)
                    .join(", ")}
                  {step.result.summary.replaced.length > 3 && "…"}). No se puede deshacer.
                </p>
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
                {busy ? "Guardando…" : "Guardar ventas"}
              </button>
            </div>
          </>
        )}

        {step.name === "done" && (
          <SuccessNotice
            titleId={titleId}
            title="Ventas guardadas"
            stats={[
              [
                formatNumber(step.result.summary.shiftsCount),
                step.result.summary.shiftsCount === 1 ? "turno" : "turnos",
              ],
              [
                formatNumber(step.result.summary.totalPizzas),
                step.result.summary.totalPizzas === 1 ? "pizza" : "pizzas",
              ],
            ]}
            onClose={close}
          >
            <p>Las próximas predicciones ya usan estas ventas.</p>
            {step.result.warnings.map((w) => (
              <p key={w} className="help">
                {w}
              </p>
            ))}
          </SuccessNotice>
        )}
      </div>
    </dialog>
  );
}
