"use client";

import { useId, useImperativeHandle, useRef, useState, type FormEvent, type Ref } from "react";
import { RECIPE_UNITS, toRecipeQuantity } from "@/lib/domain/recipe";
import type { BaseUnit } from "@/lib/domain/units";
import "./forms.css";
import type { DialogHandle } from "./dialogHandle";
import { postJson } from "./postJson";

type Ingredient = { id: string; name: string; unit: BaseUnit };
type Item = { key: number; ingredientId: string; newName: string; newUnit: BaseUnit; amount: string };

const NEW = "new";
/** Lo que lleva casi toda pizza: viene puesto y se puede cambiar. */
const USUAL: Record<string, string> = { Harina: "250", Muzzarella: "300", Cajas: "1" };

/** "Nuevo producto": nombre y receta por pizza. */
export function ProductDialog({ ref }: { ref: Ref<DialogHandle> }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nextKey = useRef(0);
  const [ingredients, setIngredients] = useState<Ingredient[] | null>(null);
  const [name, setName] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const newItem = (ingredientId = "", amount = ""): Item => ({
    key: nextKey.current++,
    ingredientId,
    newName: "",
    newUnit: "kg",
    amount,
  });
  const change = (key: number, part: Partial<Item>) =>
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...part } : i)));
  const unitOf = (item: Item): BaseUnit =>
    item.ingredientId === NEW ? item.newUnit : (ingredients?.find((i) => i.id === item.ingredientId)?.unit ?? "kg");

  async function open() {
    setName("");
    setItems([]);
    setProblem(null);
    setSaved(null);
    setIngredients(null);
    dialogRef.current?.showModal();
    try {
      // Se piden cada vez: un producto anterior pudo sumar insumos.
      const res = await fetch("/api/products");
      const body = (await res.json()) as { ingredients?: Ingredient[]; error?: string };
      if (!body.ingredients) return setProblem(body.error ?? "No pude leer los insumos.");
      setIngredients(body.ingredients);
      setItems(body.ingredients.filter((i) => USUAL[i.name]).map((i) => newItem(i.id, USUAL[i.name])));
    } catch {
      setProblem("No pude leer los insumos. Cerrá y probá de nuevo.");
    }
  }

  useImperativeHandle(ref, () => ({ open }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const recipe = [];
    for (const item of items) {
      const quantity = toRecipeQuantity(item.amount, unitOf(item));
      if (quantity === null) return setProblem("Cada insumo necesita una cantidad mayor que cero.");
      recipe.push(
        item.ingredientId === NEW
          ? { newIngredient: { name: item.newName, unit: item.newUnit }, quantity }
          : { ingredientId: item.ingredientId, quantity },
      );
    }
    if (recipe.length === 0) return setProblem("Agregá al menos un insumo.");
    setBusy(true);
    setProblem(null);
    const answer = await postJson<{ name: string }>("/api/products", { name, recipe });
    setBusy(false);
    if ("error" in answer) setProblem(answer.error);
    else setSaved(answer.data.name);
  }

  const close = () => dialogRef.current?.close();

  return (
    <dialog ref={dialogRef} className="sheet" aria-labelledby={titleId}>
      {saved ? (
        <div className="stack">
          <h2 id={titleId}>{saved} ya está en la carta</h2>
          <p role="status">
            Cargá sus ventas en el chat o con “Importar ventas”. Con las primeras ya lo empiezo a predecir y a sumar en
            las compras.
          </p>
          <div className="actions">
            <button type="button" className="save" onClick={close}>
              Listo
            </button>
          </div>
        </div>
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
            {items.map((item, i) => (
              <div className="item" key={item.key}>
                <select
                  aria-label={`Insumo ${i + 1}`}
                  value={item.ingredientId}
                  onChange={(e) => change(item.key, { ingredientId: e.target.value })}
                  required
                >
                  <option value="" disabled>
                    Elegí un insumo
                  </option>
                  {ingredients?.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.name}
                    </option>
                  ))}
                  <option value={NEW}>Otro insumo nuevo…</option>
                </select>
                <input
                  aria-label={`Cantidad del insumo ${i + 1}`}
                  inputMode="decimal"
                  value={item.amount}
                  onChange={(e) => change(item.key, { amount: e.target.value })}
                  required
                  autoComplete="off"
                />
                <span className="unit">{RECIPE_UNITS[unitOf(item)].label}</span>
                <button
                  type="button"
                  className="x"
                  aria-label={`Quitar el insumo ${i + 1}`}
                  onClick={() => setItems((all) => all.filter((x) => x.key !== item.key))}
                >
                  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
                {item.ingredientId === NEW && (
                  <div className="extra">
                    <input
                      aria-label={`Nombre del insumo ${i + 1}`}
                      placeholder="Nombre del insumo"
                      value={item.newName}
                      onChange={(e) => change(item.key, { newName: e.target.value })}
                      minLength={2}
                      maxLength={40}
                      required
                      autoComplete="off"
                    />
                    <select
                      aria-label={`Cómo se mide el insumo ${i + 1}`}
                      value={item.newUnit}
                      onChange={(e) => change(item.key, { newUnit: e.target.value as BaseUnit })}
                    >
                      <option value="kg">por peso</option>
                      <option value="l">por litro</option>
                      <option value="unidad">por unidad</option>
                    </select>
                  </div>
                )}
              </div>
            ))}
            {ingredients && items.length < 20 && (
              <button type="button" className="link" onClick={() => setItems((all) => [...all, newItem()])}>
                Agregar insumo
              </button>
            )}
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
