import { after } from "next/server";
import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { getPortfolio } from "@/lib/portfolio-db";
import { autoReviewExpired } from "@/lib/position-review-server";

/** Carteira do usuário logado: posições abertas com cotação, plano e orientação; encerradas; lançamentos. */
export async function GET(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  try {
    const data = await getPortfolio(user.userId);
    // Prazo vencido: prepara a reavaliação do dia depois da resposta, sem atrasar a tela.
    const expired = data.open.filter((p) => p.status.key === "prazo").map((p) => p.code);
    if (expired.length) after(() => autoReviewExpired(user.userId, expired, data.reviews));
    return apiJson(data);
  } catch {
    return apiError(500, "Não foi possível carregar a carteira.");
  }
}
