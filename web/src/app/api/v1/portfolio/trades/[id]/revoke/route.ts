import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { PortfolioError, revokeTrade } from "@/lib/portfolio-db";

/** Anula um lançamento (fica no histórico com revoked_at). */
export async function POST(req: Request, ctx: RouteContext<"/api/v1/portfolio/trades/[id]/revoke">) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return apiError(400, "Lançamento inválido.");
  try {
    await revokeTrade(user.userId, id);
    return apiJson({ ok: true });
  } catch (e) {
    if (e instanceof PortfolioError) return apiError(e.status, e.message);
    return apiError(500, "Não foi possível anular.");
  }
}
