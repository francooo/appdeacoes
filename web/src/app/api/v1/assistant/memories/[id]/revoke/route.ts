import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { MemoryError, revokeMemory } from "@/lib/assistant/memory-db";

/** Revoga um fato da memória (fica no histórico com revoked_at e o motivo). */
export async function POST(req: Request, ctx: RouteContext<"/api/v1/assistant/memories/[id]/revoke">) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return apiError(400, "Fato inválido.");
  const body = (await req.json().catch(() => null)) as { motivo?: unknown } | null;
  try {
    await revokeMemory(user.userId, id, body?.motivo);
    return apiJson({ ok: true });
  } catch (e) {
    if (e instanceof MemoryError) return apiError(e.status, e.message);
    return apiError(500, "Não foi possível revogar.");
  }
}
