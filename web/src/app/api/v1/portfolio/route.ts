import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { getPortfolio } from "@/lib/portfolio-db";

/** Carteira do usuário logado: posições abertas com cotação, plano e orientação; encerradas; lançamentos. */
export async function GET(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  try {
    return apiJson(await getPortfolio(user.userId));
  } catch {
    return apiError(500, "Não foi possível carregar a carteira.");
  }
}
