"use client";

import { useId, useImperativeHandle, useRef, useState, type FormEvent, type Ref } from "react";
import { fromRecipeQuantity, RECIPE_UNITS, type Menu, type MenuProduct } from "@/lib/domain/recipe";
import "./forms.css";
import type { DialogHandle } from "./dialogHandle";
import { postJson } from "./postJson";
import { newRow, readRecipe, RecipeFields, type RecipeRow } from "./RecipeFields";
import { SuccessNotice } from "./SuccessNotice";

type Step =
  | { name: "list" }
  // Sin producto, es una receta nueva.
  | { name: "form"; product: MenuProduct | null }
  | { name: "done"; productName: string; isNew: boolean };

/** Lo que lleva casi toda pizza: en una receta nueva viene puesto y se puede cambiar. */
const USUAL: Record<string, string> = { Harina: "250", Muzzarella: "300", Cajas: "1" };

// El botón que se apretó ya no existe: el foco pasa al título, así el teclado y el lector de pantalla siguen ahí.
const focusOnMount = (el: HTMLElement | null) => el?.focus();

/** "Recetas": qué lleva cada producto de la carta, y un formulario para cambiarlo o agregar otro. */
export function RecipesDialog({ ref }: { ref: Ref<DialogHandle> }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [step, setStep] = useState<Step>({ name: "list" });
  const [name, setName] = useState("");
  const [rows, setRows] = useState<RecipeRow[]>([]);
  /** El botón con el que se abrió el formulario (el id del producto o "new"): al volver, el foco queda ahí. */
  const [lastId, setLastId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function open() {
    setMenu(null);
    setStep({ name: "list" });
    setLastId(null);
    setProblem(null);
    dialogRef.current?.showModal();
    try {
      const res = await fetch("/api/products");
      const body = (await res.json()) as Menu & { error?: string };
      if (body.products) setMenu(body);
      else setProblem(body.error ?? "No pude leer las recetas.");
    } catch {
      setProblem("No pude leer las recetas. Cerrá y probá de nuevo.");
    }
  }

  useImperativeHandle(ref, () => ({ open }));

  const ingredientOf = (id: string) => menu?.ingredients.find((i) => i.id === id);

  function edit(product: MenuProduct) {
    setRows(
      product.recipe.map(({ ingredientId, quantity }) =>
        newRow(ingredientId, fromRecipeQuantity(quantity, ingredientOf(ingredientId)?.unit ?? "kg")),
      ),
    );
    setLastId(product.id);
    setProblem(null);
    setStep({ name: "form", product });
  }

  function add() {
    setName("");
    setRows((menu?.ingredients ?? []).filter((i) => USUAL[i.name]).map((i) => newRow(i.id, USUAL[i.name])));
    setLastId("new");
    setProblem(null);
    setStep({ name: "form", product: null });
  }

  function back() {
    setProblem(null);
    setStep({ name: "list" });
  }

  async function onSubmit(e: FormEvent, product: MenuProduct | null) {
    e.preventDefault();
    const read = readRecipe(rows, menu?.ingredients ?? []);
    if ("problem" in read) return setProblem(read.problem);
    setBusy(true);
    setProblem(null);
    const answer = product
      ? await postJson<{ name: string }>(`/api/products/${product.id}`, { recipe: read.recipe }, "PUT")
      : await postJson<{ name: string }>("/api/products", { name, recipe: read.recipe });
    setBusy(false);
    if ("error" in answer) setProblem(answer.error);
    else setStep({ name: "done", productName: answer.data.name, isNew: !product });
  }

  const close = () => dialogRef.current?.close();
  const alert = problem && (
    <p className="problem" role="alert">
      {problem}
    </p>
  );

  return (
    <dialog ref={dialogRef} className="sheet" aria-labelledby={titleId}>
      {step.name === "list" && (
        <div className="fields fit" aria-busy={!menu && !problem}>
          <h2 id={titleId}>Recetas</h2>
          <p className="help">Lo que lleva una pizza de cada sabor. Con esto calculo cuánto comprar.</p>
          <div className="scroll">
            {!menu && !problem && (
              <>
                <p className="sr" role="status">
                  Cargando las recetas
                </p>
                <ul className="recipes" aria-hidden="true">
                  {[0, 1, 2, 3].map((i) => (
                    <li key={i}>
                      <i className="sk" />
                      <i className="sk" />
                    </li>
                  ))}
                </ul>
              </>
            )}
            {menu && (
              <ul className="recipes soft-in">
                {menu.products.map((product) => (
                  <li key={product.id}>
                    <h3>{product.name}</h3>
                    <button
                      type="button"
                      className="edit"
                      aria-label={`Editar la receta de ${product.name}`}
                      autoFocus={product.id === lastId}
                      onClick={() => edit(product)}
                    >
                      <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" />
                      </svg>
                      Editar
                    </button>
                    {product.recipe.length > 0 ? (
                      <ul>
                        {product.recipe.map(({ ingredientId, quantity }) => {
                          const ingredient = ingredientOf(ingredientId);
                          return (
                            ingredient && (
                              <li key={ingredientId}>
                                {ingredient.name}{" "}
                                <b>
                                  {fromRecipeQuantity(quantity, ingredient.unit)} {RECIPE_UNITS[ingredient.unit].label}
                                </b>
                              </li>
                            )
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="help">Sin receta: no la puedo sumar en las compras.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {menu?.products.length === 0 && (
              <p className="help">Todavía no hay productos. Agregá el primero con “Nueva receta”.</p>
            )}
          </div>
          {alert}
          <div className="actions">
            <button type="button" className="plain" onClick={close}>
              Cerrar
            </button>
            <button type="button" className="save" onClick={add} disabled={!menu} autoFocus={lastId === "new"}>
              Nueva receta
            </button>
          </div>
        </div>
      )}

      {step.name === "form" && menu && (
        <form className="fields fit soft-in" onSubmit={(e) => onSubmit(e, step.product)}>
          <h2 id={titleId} tabIndex={-1} ref={focusOnMount}>
            {step.product ? `Receta de ${step.product.name}` : "Nueva receta"}
          </h2>
          <p className="help">
            {step.product
              ? "Los cambios valen desde la próxima lista de compras."
              : "Lo que lleva una pizza. Con esto calculo cuánto comprar."}
          </p>
          <div className="scroll">
            {!step.product && (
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
            )}
            <fieldset className="recipe">
              <legend>Receta por pizza</legend>
              <RecipeFields rows={rows} setRows={setRows} ingredients={menu.ingredients} />
            </fieldset>
          </div>
          {alert}
          <div className="actions">
            <button type="button" className="plain" onClick={back} disabled={busy}>
              Volver
            </button>
            <button type="submit" className="save" disabled={busy}>
              {busy ? "Guardando…" : "Guardar receta"}
            </button>
          </div>
        </form>
      )}

      {step.name === "done" && (
        <SuccessNotice
          titleId={titleId}
          title={step.isNew ? `${step.productName} ya está en la carta` : "Receta guardada"}
          onClose={close}
        >
          <p>
            {step.isNew
              ? "Cargá sus ventas en el chat o con “Importar ventas”. Con las primeras ya lo empiezo a predecir y a sumar en las compras."
              : `Las próximas listas de compras ya usan la receta nueva de ${step.productName}.`}
          </p>
        </SuccessNotice>
      )}
    </dialog>
  );
}
