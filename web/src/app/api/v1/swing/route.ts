import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getLatestSwing, getMarket, getSparklines } from "@/lib/db";
import { getLiveQuotes } from "@/lib/live-quotes";
import { tradingStatus } from "@/lib/market";

/**
 * Swing trade: última execução do screener, com as escolhas e a avaliação da IA,
 * mais a cotação de agora de cada ação (Yahoo, ~15 min de atraso, 5 min de cache).
 */
export async function GET(req: Request) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  const [swing, sparks, market] = await Promise.all([getLatestSwing(), getSparklines(60), getMarket()]);
  const live = swing ? await getLiveQuotes(swing.picks.map((p) => p.code)) : {};
  return apiJson({ status: tradingStatus(), market, swing, sparks, live });
}
