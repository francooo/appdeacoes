import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getAnalysesForCode, getDailyBars, getMarket } from "@/lib/db";
import { tradingStatus } from "@/lib/market";

/** Detalhe da ação: histórico de análises (mais recente primeiro), pregões e mercado. */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/stocks/[code]">) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  const code = decodeURIComponent((await ctx.params).code);
  const [history, bars, market] = await Promise.all([getAnalysesForCode(code), getDailyBars(code), getMarket()]);
  if (history.length === 0) return apiError(404, "Ação não encontrada.");
  return apiJson({ status: tradingStatus(), market, history, bars });
}
