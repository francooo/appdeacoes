import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { checkCash, parseCashCheck, PortfolioError } from "@/lib/portfolio-db";

/** Confere o caixa com o saldo da corretora. Corpo: { saldo, ajustar? }. */
export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiError(400, "Corpo inválido.");
  try {
    const { saldo, ajustar } = parseCashCheck(body);
    return apiJson({ ok: true, ...(await checkCash(user.userId, saldo, ajustar)) });
  } catch (e) {
    if (e instanceof PortfolioError) return apiError(e.status, e.message);
    return apiError(500, "Não foi possível registrar a conferência.");
  }
}
