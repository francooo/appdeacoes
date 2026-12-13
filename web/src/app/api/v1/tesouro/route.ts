import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getTesouro } from "@/lib/db";
import { macroRates } from "@/lib/market-data";

/** Tesouro Direto: títulos do último dia, com Selic, CDI e IPCA para comparar (BCB; podem vir null). */
export async function GET(req: Request) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  const [titles, rates] = await Promise.all([getTesouro(), macroRates()]);
  return apiJson({ titles, rates });
}
