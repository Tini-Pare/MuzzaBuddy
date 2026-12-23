import { makeBuildShoppingList } from "./buildShoppingList";
import type { ToolContext } from "./context";
import { withDayNames } from "./dayNames";
import { getDailySummary } from "./getDailySummary";
import { getForecast } from "./getForecast";
import { getHolidays } from "./getHolidays";
import { getMatches } from "./getMatches";
import { getSalesHistory } from "./getSalesHistory";
import { getStock } from "./getStock";
import { predictDemand } from "./predictDemand";
import { withRunLog } from "./runLog";
import { saveShiftSales } from "./saveShiftSales";
import { updateStock } from "./updateStock";

/**
 * Las tools se arman por pedido: así las que guardan datos saben de qué
 * conversación vienen, y cada ejecución queda medida para el panel de debug.
 */
export function createTools(ctx: ToolContext) {
  const tools = {
    getForecast,
    getHolidays,
    getMatches,
    predictDemand,
    getStock,
    updateStock,
    buildShoppingList: makeBuildShoppingList(ctx),
    saveShiftSales,
    getDailySummary,
    getSalesHistory,
  };
  return Object.fromEntries(
    Object.entries(tools).map(([name, t]) => [name, withRunLog(name, withDayNames(t, ctx.wrongDays ?? []), ctx)]),
  ) as typeof tools;
}

export type MuzzaTools = ReturnType<typeof createTools>;
