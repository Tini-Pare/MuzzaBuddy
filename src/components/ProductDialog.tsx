"use client";

import { useId, useImperativeHandle, useRef, useState, type FormEvent, type Ref } from "react";
import type { MenuIngredient } from "@/lib/domain/recipe";
import "./forms.css";
import type { DialogHandle } from "./dialogHandle";
import { postJson } from "./postJson";
import { newRow, readRecipe, RecipeFields, type RecipeRow } from "./RecipeFields";
import { SuccessNotice } from "./SuccessNotice";

/** Lo que lleva casi toda pizza: viene puesto y se puede cambiar. */
const USUAL: Record<string, string> = { Harina: "250", Muzzarella: "300", Cajas: "1" };

/** "Nuevo producto": nombre y receta por pizza. */
export function ProductDialog({ ref }: { ref: Ref<DialogHandle> }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [ingredients, setIngredients] = useState<MenuIngredient[] | null>(null);
  const [name, setName] = useState("");
  const [rows, setRows] = useState<RecipeRow[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function open() {
    setName("");
    setRows([]);
    setProblem(null);
    setSaved(null);
    setIngredients(null);
    dialogRef.current?.showModal();
    try {
      // Se piden cada vez: un producto anterior pudo sumar insumos.
      const res = await fetch("/api/products");
      const body = (await res.json()) as { ingredients?: MenuIngredient[]; error?: string };
      if (!body.ingredients) return setProblem(body.error ?? "No pude leer los insumos.");
      setIngredients(body.ingredients);
      setRows(body.ingredients.filter((i) => USUAL[i.name]).map((i) => newRow(i.id, USUAL[i.name])));
    } catch {
      setProblem("No pude leer los insumos. Cerrá y probá de nuevo.");
    }
  }

  useImperativeHandle(ref, () => ({ open }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const read = readRecipe(rows, ingredients ?? []);
    if ("problem" in read) return setProblem(read.problem);
    setBusy(true);
    setProblem(null);
    const answer = await postJson<{ name: string }>("/api/products", { name, recipe: read.recipe });
    setBusy(false);
    if ("error" in answer) setProblem(answer.error);
    else setSaved(answer.data.name);
  }

  const close = () => dialogRef.current?.close();

  return (
    <dialog ref={dialogRef} className="sheet" aria-labelledby={titleId}>
      {saved ? (
        <SuccessNotice titleId={titleId} title={`${saved} ya está en la carta`} onClose={close}>
          <p>
            Cargá sus ventas en el chat o con “Importar ventas”. Con las primeras ya lo empiezo a predecir y a sumar en
            las compras.
          </p>
        </SuccessNotice>
      ) : (
        <form className="fields" onSubmit={onSubmit}>
          <h2 id={titleId}>Nuevo producto</h2>
          <p className="help">La receta es lo que lleva una pizza. Con eso calculo cuánto comprar.</p>
          <label>
            Nombre
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Rúcula y crudo"
              minLength={2}
              maxLength={40}
              required
              autoComplete="off"
            />
          </label>

          <fieldset className="recipe">
            <legend>Receta por pizza</legend>
            {!ingredients && !problem && <p className="help">Cargando los insumos…</p>}
            {ingredients && <RecipeFields rows={rows} setRows={setRows} ingredients={ingredients} />}
          </fieldset>

          {problem && (
            <p className="problem" role="alert">
              {problem}
            </p>
          )}
          <div className="actions">
            <button type="button" className="plain" onClick={close}>
              Cancelar
            </button>
            <button type="submit" className="save" disabled={busy || !ingredients}>
              {busy ? "Guardando…" : "Guardar producto"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
