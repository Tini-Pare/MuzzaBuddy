"use client";

import { useId, useImperativeHandle, useRef, useState, type FormEvent, type Ref } from "react";
import type { Ingredient } from "@/lib/data/inventory";
import { formatAmount, parseAmount, type BaseUnit } from "@/lib/domain/units";
import { formatWhen } from "./chatUi";
import type { DialogHandle } from "./dialogHandle";
import "./forms.css";
import { postJson } from "./postJson";
import { SuccessNotice } from "./SuccessNotice";

const UNITS: Record<BaseUnit, string> = { kg: "kg", l: "l", unidad: "u." };

type Change = { item: Ingredient; quantity: number };

/** "Stock": cuánto hay de cada insumo, para verlo y corregirlo. */
export function StockDialog({ ref }: { ref: Ref<DialogHandle> }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Ingredient[] | null>(null);
  /** Lo que se escribió, por id de insumo. Lo que no está acá no se tocó. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [done, setDone] = useState<Change[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function open() {
    setItems(null);
    setTyped({});
    setDone(null);
    setProblem(null);
    dialogRef.current?.showModal();
    try {
      const res = await fetch("/api/stock");
      const body = (await res.json()) as { items?: Ingredient[]; error?: string };
      if (body.items) setItems(body.items);
      else setProblem(body.error ?? "No pude leer el stock.");
    } catch {
      setProblem("No pude leer el stock. Cerrá y probá de nuevo.");
    }
  }

  useImperativeHandle(ref, () => ({ open }));

  const textOf = (item: Ingredient) => typed[item.id] ?? formatAmount(item.stock);
  const changed = (items ?? []).filter((item) => textOf(item).trim() !== formatAmount(item.stock));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const changes: Change[] = [];
    for (const item of changed) {
      const quantity = parseAmount(textOf(item));
      if (quantity === null)
        return setProblem(`Revisá la cantidad de ${item.name}: tiene que ser un número, como 12,5.`);
      changes.push({ item, quantity });
    }
    setBusy(true);
    setProblem(null);
    const counts = changes.map(({ item, quantity }) => ({ id: item.id, quantity }));
    const answer = await postJson("/api/stock", { counts }, "PUT");
    setBusy(false);
    if ("error" in answer) setProblem(answer.error);
    else setDone(changes);
  }

  const close = () => dialogRef.current?.close();

  return (
    <dialog ref={dialogRef} className="sheet" aria-labelledby={titleId}>
      {done ? (
        <SuccessNotice titleId={titleId} title="Stock guardado" onClose={close}>
          <ul className="changes">
            {done.map(({ item, quantity }) => (
              <li key={item.id}>
                {item.name}: {formatAmount(item.stock)} → <b>{formatAmount(quantity)}</b> {UNITS[item.unit]}
              </li>
            ))}
          </ul>
          <p>La próxima lista de compras ya lo descuenta.</p>
        </SuccessNotice>
      ) : (
        <form className="fields fit" onSubmit={onSubmit} aria-busy={busy || (!items && !problem)}>
          <h2 id={titleId}>Stock</h2>
          <p className="help">Lo que contaste de cada insumo. Las ventas no lo descuentan: corregilo cuando cuentes.</p>
          <div className="scroll">
            {!items && !problem && (
              <>
                <p className="sr" role="status">
                  Cargando el stock
                </p>
                <ul className="stock" aria-hidden="true">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <li key={i}>
                      <i className="sk" />
                    </li>
                  ))}
                </ul>
              </>
            )}
            {items && (
              <ul className="stock soft-in">
                {items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <b>{item.name}</b>
                      <small>
                        {item.stockCountedAt ? `Contado el ${formatWhen(item.stockCountedAt)}` : "Todavía no se contó"}
                      </small>
                    </div>
                    <input
                      aria-label={`Stock de ${item.name}`}
                      inputMode="decimal"
                      value={textOf(item)}
                      onChange={(e) => {
                        setTyped({ ...typed, [item.id]: e.target.value });
                        setProblem(null);
                      }}
                      required
                      maxLength={10}
                      autoComplete="off"
                    />
                    <span className="unit">{UNITS[item.unit]}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          <div className="actions">
            <button type="button" className="plain" onClick={close} disabled={busy}>
              Cerrar
            </button>
            <button type="submit" className="save" disabled={busy || changed.length === 0}>
              {busy ? "Guardando…" : "Guardar stock"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
