import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getAnalysesForCode, getDailyBars, getMarket } from "@/lib/db";
import { tradingStatus } from "@/lib/market";
import { getStockSheet } from "@/lib/stock-sheet-server";

/**
 * Detalhe da ação: histórico de análises (mais recente primeiro), pregões e mercado.
 * Sem análise da IA, devolve `sheet` (ficha com dados públicos do Yahoo) e `history` vazio.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/stocks/[code]">) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  const code = decodeURIComponent((await ctx.params).code).toUpperCase();
  const [history, bars, market] = await Promise.all([getAnalysesForCode(code), getDailyBars(code), getMarket()]);
  if (history.length === 0) {
    const sheet = await getStockSheet(code);
    if (!sheet) return apiError(404, "Código não encontrado na B3.");
    return apiJson({ status: tradingStatus(), market, history: [], bars: sheet.bars, sheet });
  }
  return apiJson({ status: tradingStatus(), market, history, bars });
}
