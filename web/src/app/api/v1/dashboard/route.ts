import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getLatestAnalyses, getMarket, getSparklines } from "@/lib/db";
import { tradingStatus } from "@/lib/market";

/** Painel do dia: última análise de cada ação, minigráficos e mercado. */
export async function GET(req: Request) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  const [analyses, sparks, market] = await Promise.all([getLatestAnalyses(), getSparklines(30), getMarket()]);
  return apiJson({ status: tradingStatus(), market, analyses, sparks });
}
