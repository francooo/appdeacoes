import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getCompanyProfile } from "@/lib/db";

/** Perfil da empresa (dados do Yahoo + resumo da IA) para o modal do swing trade. */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/companies/[code]">) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  const code = decodeURIComponent((await ctx.params).code).toUpperCase();
  const profile = await getCompanyProfile(code);
  if (!profile) return apiError(404, "Perfil ainda não gerado.");
  return apiJson({ profile });
}
