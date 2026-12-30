import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { PortfolioError, previewRenewPlan, renewPlan } from "@/lib/portfolio-db";

type Ctx = RouteContext<"/api/v1/portfolio/plans/[code]/renew">;

async function handle(req: Request, ctx: Ctx, save: boolean) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const code = decodeURIComponent((await ctx.params).code).toUpperCase();
  try {
    const preview = save ? await renewPlan(user.userId, code) : await previewRenewPlan(user.userId, code);
    return apiJson({ preview });
  } catch (e) {
    if (e instanceof PortfolioError) return apiError(e.status, e.message);
    return apiError(500, "Não foi possível calcular o plano novo.");
  }
}

/** Prévia do plano renovado (prazo vencido): faixas a partir do preço de hoje. Não grava. */
export async function GET(req: Request, ctx: Ctx) {
  return handle(req, ctx, false);
}

/** Renova o plano: grava as faixas novas e o prazo recomeça hoje. */
export async function POST(req: Request, ctx: Ctx) {
  return handle(req, ctx, true);
}
