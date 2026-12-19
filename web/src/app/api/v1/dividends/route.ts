import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getLatestDividends } from "@/lib/db";
import { getLiveQuotes } from "@/lib/live-quotes";

/**
 * Melhores para dividendos: última rodada semanal (ações e FIIs, com nota, DY, preço teto,
 * alertas e comentário da IA) mais a cotação de agora de cada código (Yahoo, ~15 min de atraso).
 */
export async function GET(req: Request) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  const data = await getLatestDividends();
  const codes = data ? [...data.acoes, ...data.fiis].map((p) => p.code) : [];
  const live = codes.length ? await getLiveQuotes(codes).catch(() => ({})) : {};
  return apiJson({ dividends: data, live });
}
