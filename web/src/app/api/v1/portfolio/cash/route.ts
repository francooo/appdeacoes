import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { addCashMove, parseCashInput, PortfolioError } from "@/lib/portfolio-db";

/** Lança um movimento de caixa. Corpo: { kind, valor, moved_at, note? }. */
export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiError(400, "Corpo inválido.");
  try {
    await addCashMove(user.userId, parseCashInput(body));
    return apiJson({ ok: true });
  } catch (e) {
    if (e instanceof PortfolioError) return apiError(e.status, e.message);
    return apiError(500, "Não foi possível salvar o movimento.");
  }
}
