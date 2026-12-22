import { makeBuildShoppingList } from "./buildShoppingList";
import type { ToolContext } from "./context";
import { getDailySummary } from "./getDailySummary";
import { getForecast } from "./getForecast";
import { getHolidays } from "./getHolidays";
import { getMatches } from "./getMatches";
import { predictDemand } from "./predictDemand";
import { saveShiftSales } from "./saveShiftSales";
import { updateStock } from "./updateStock";

/** Las tools se arman por pedido para que las que guardan datos sepan de qué conversación vienen. */
export function createTools(ctx: ToolContext) {
  return {
    getForecast,
    getHolidays,
    getMatches,
    predictDemand,
    updateStock,
    buildShoppingList: makeBuildShoppingList(ctx),
    saveShiftSales,
    getDailySummary,
  };
}

export type MuzzaTools = ReturnType<typeof createTools>;
