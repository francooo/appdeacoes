import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getLatestAnalyses, getMarket, getMarketClose, getSparklines } from "@/lib/db";
import { tradingStatus } from "@/lib/market";

/** Painel do dia: última análise de cada ação, minigráficos, mercado e fechamento do dia. */
export async function GET(req: Request) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  const [analyses, sparks, market, close] = await Promise.all([getLatestAnalyses(), getSparklines(30), getMarket(), getMarketClose()]);
  return apiJson({ status: tradingStatus(), market, analyses, sparks, close });
}
