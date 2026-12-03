import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getLatestSwing, getMarket, getSparklines } from "@/lib/db";
import { tradingStatus } from "@/lib/market";

/** Swing trade: última execução do screener, com as escolhas e a avaliação da IA. */
export async function GET(req: Request) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  const [swing, sparks, market] = await Promise.all([getLatestSwing(), getSparklines(60), getMarket()]);
  return apiJson({ status: tradingStatus(), market, swing, sparks });
}
