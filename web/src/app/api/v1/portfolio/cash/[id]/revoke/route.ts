import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { PortfolioError, revokeCashMove } from "@/lib/portfolio-db";

/** Anula um movimento de caixa (fica no histórico com revoked_at). */
export async function POST(req: Request, ctx: RouteContext<"/api/v1/portfolio/cash/[id]/revoke">) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return apiError(400, "Movimento inválido.");
  try {
    await revokeCashMove(user.userId, id);
    return apiJson({ ok: true });
  } catch (e) {
    if (e instanceof PortfolioError) return apiError(e.status, e.message);
    return apiError(500, "Não foi possível anular.");
  }
}
