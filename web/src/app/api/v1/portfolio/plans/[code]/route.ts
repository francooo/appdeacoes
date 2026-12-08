import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { parsePlanInput, PortfolioError, updatePlan } from "@/lib/portfolio-db";

/** Edita o plano da ação (stop, alvo1, alvo2, prazo_pregoes). Passa a ser "manual". */
export async function PUT(req: Request, ctx: RouteContext<"/api/v1/portfolio/plans/[code]">) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const code = decodeURIComponent((await ctx.params).code).toUpperCase();
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return apiError(400, "Corpo inválido.");
  try {
    await updatePlan(user.userId, code, parsePlanInput(body));
    return apiJson({ ok: true });
  } catch (e) {
    if (e instanceof PortfolioError) return apiError(e.status, e.message);
    return apiError(500, "Não foi possível salvar o plano.");
  }
}
