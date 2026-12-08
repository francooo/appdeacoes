import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { PortfolioError, refreshPlan } from "@/lib/portfolio-db";

/** Recalcula o plano com o swing do dia (se a ação estiver nele) ou pela volatilidade. */
export async function POST(req: Request, ctx: RouteContext<"/api/v1/portfolio/plans/[code]/refresh">) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const code = decodeURIComponent((await ctx.params).code).toUpperCase();
  try {
    await refreshPlan(user.userId, code);
    return apiJson({ ok: true });
  } catch (e) {
    if (e instanceof PortfolioError) return apiError(e.status, e.message);
    return apiError(500, "Não foi possível recalcular o plano.");
  }
}
