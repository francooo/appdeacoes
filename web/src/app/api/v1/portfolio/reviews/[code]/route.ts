import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { getLatestReview, reviewPosition, ReviewError } from "@/lib/position-review-server";

type Ctx = RouteContext<"/api/v1/portfolio/reviews/[code]">;

const codeOf = async (ctx: Ctx) => decodeURIComponent((await ctx.params).code).toUpperCase();

/** Última revisão da posição (de qualquer dia), ou null. */
export async function GET(req: Request, ctx: Ctx) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  return apiJson({ review: await getLatestReview(user.userId, await codeOf(ctx)) });
}

/** Gera a revisão do dia (ou devolve a já gerada). `?atualizar=1` revoga a do dia e gera outra. */
export async function POST(req: Request, ctx: Ctx) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const force = new URL(req.url).searchParams.get("atualizar") === "1";
  try {
    return apiJson({ review: await reviewPosition(user.userId, await codeOf(ctx), force) });
  } catch (e) {
    if (e instanceof ReviewError) return apiError(e.status, e.message);
    return apiError(500, "Não foi possível gerar a revisão agora.");
  }
}
