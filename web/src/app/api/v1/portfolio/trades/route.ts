import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { addTrade, parseTradeInput, PortfolioError } from "@/lib/portfolio-db";

/** Lança uma compra ou venda. Corpo: { code, side, qty, price, traded_at, note? }. */
export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiError(400, "Corpo inválido.");
  try {
    await addTrade(user.userId, parseTradeInput(body));
    return apiJson({ ok: true });
  } catch (e) {
    if (e instanceof PortfolioError) return apiError(e.status, e.message);
    return apiError(500, "Não foi possível salvar a operação.");
  }
}
