import type { Dispatch, SetStateAction } from "react";
import { MAX_ITEMS, RECIPE_UNITS, toRecipeQuantity, type MenuIngredient, type Recipe } from "@/lib/domain/recipe";
import type { BaseUnit } from "@/lib/domain/units";

const NEW = "new";

/** Un renglón del formulario: un insumo de la lista o uno nuevo, con la cantidad como se escribió. */
export type RecipeRow = { key: number; ingredientId: string; newName: string; newUnit: BaseUnit; amount: string };

let nextKey = 0;
export const newRow = (ingredientId = "", amount = ""): RecipeRow => ({
  key: nextKey++,
  ingredientId,
  newName: "",
  newUnit: "kg",
  amount,
});

const unitOf = (row: RecipeRow, ingredients: MenuIngredient[]): BaseUnit =>
  row.ingredientId === NEW ? row.newUnit : (ingredients.find((i) => i.id === row.ingredientId)?.unit ?? "kg");

/** Los renglones como los espera la API, o qué falta completar. */
export function readRecipe(rows: RecipeRow[], ingredients: MenuIngredient[]): { recipe: Recipe } | { problem: string } {
  if (rows.length === 0) return { problem: "Agregá al menos un insumo." };
  const recipe: Recipe = [];
  for (const row of rows) {
    const quantity = toRecipeQuantity(row.amount, unitOf(row, ingredients));
    if (quantity === null) return { problem: "Cada insumo necesita una cantidad mayor que cero." };
    recipe.push(
      row.ingredientId === NEW
        ? { newIngredient: { name: row.newName, unit: row.newUnit }, quantity }
        : { ingredientId: row.ingredientId, quantity },
    );
  }
  return { recipe };
}

type Props = {
  rows: RecipeRow[];
  setRows: Dispatch<SetStateAction<RecipeRow[]>>;
  ingredients: MenuIngredient[];
};

/** Los insumos de una receta por pizza. Lo usan "Nuevo producto" y "Recetas". */
export function RecipeFields({ rows, setRows, ingredients }: Props) {
  const change = (key: number, part: Partial<RecipeRow>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...part } : r)));

  return (
    <>
      {rows.map((row, i) => (
        <div className="item" key={row.key}>
          <select
            aria-label={`Insumo ${i + 1}`}
            value={row.ingredientId}
            onChange={(e) => change(row.key, { ingredientId: e.target.value })}
            required
          >
            <option value="" disabled>
              Elegí un insumo
            </option>
            {ingredients.map((ing) => (
              <option key={ing.id} value={ing.id}>
                {ing.name}
              </option>
            ))}
            <option value={NEW}>Otro insumo nuevo…</option>
          </select>
          <input
            aria-label={`Cantidad del insumo ${i + 1}`}
            inputMode="decimal"
            value={row.amount}
            onChange={(e) => change(row.key, { amount: e.target.value })}
            required
            autoComplete="off"
          />
          <span className="unit">{RECIPE_UNITS[unitOf(row, ingredients)].label}</span>
          <button
            type="button"
            className="x"
            aria-label={`Quitar el insumo ${i + 1}`}
            onClick={() => setRows((all) => all.filter((x) => x.key !== row.key))}
          >
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          {row.ingredientId === NEW && (
            <div className="extra">
              <input
                aria-label={`Nombre del insumo ${i + 1}`}
                placeholder="Nombre del insumo"
                value={row.newName}
                onChange={(e) => change(row.key, { newName: e.target.value })}
                minLength={2}
                maxLength={40}
                required
                autoComplete="off"
              />
              <select
                aria-label={`Cómo se mide el insumo ${i + 1}`}
                value={row.newUnit}
                onChange={(e) => change(row.key, { newUnit: e.target.value as BaseUnit })}
              >
                <option value="kg">por peso</option>
                <option value="l">por litro</option>
                <option value="unidad">por unidad</option>
              </select>
            </div>
          )}
        </div>
      ))}
      {rows.length < MAX_ITEMS && (
        <button type="button" className="link" onClick={() => setRows((all) => [...all, newRow()])}>
          Agregar insumo
        </button>
      )}
    </>
  );
}
