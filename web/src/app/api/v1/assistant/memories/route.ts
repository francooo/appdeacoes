import { apiError, apiJson, getRequestUser } from "@/lib/api-auth";
import { addMemory, listMemories, MAX_ACTIVE, memoryEnabled, MemoryError, setMemoryEnabled } from "@/lib/assistant/memory-db";

/**
 * Memória do assistente (só fatos aprovados pelo usuário).
 * GET: interruptor e fatos ativos. POST: guarda um fato. PATCH: liga/desliga.
 */

const fail = (e: unknown, fallback: string) => (e instanceof MemoryError ? apiError(e.status, e.message) : apiError(500, fallback));

export async function GET(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  try {
    const [enabled, memories] = await Promise.all([memoryEnabled(user.userId), listMemories(user.userId)]);
    return apiJson({ enabled, memories, limite: MAX_ACTIVE });
  } catch (e) {
    return fail(e, "Não foi possível carregar a memória.");
  }
}

export async function POST(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const body = (await req.json().catch(() => null)) as { tipo?: unknown; texto?: unknown } | null;
  try {
    return apiJson({ memory: await addMemory(user.userId, body?.tipo, body?.texto) });
  } catch (e) {
    return fail(e, "Não foi possível guardar.");
  }
}

export async function PATCH(req: Request) {
  const user = await getRequestUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  const body = (await req.json().catch(() => null)) as { enabled?: unknown } | null;
  if (typeof body?.enabled !== "boolean") return apiError(400, "Informe enabled (true ou false).");
  try {
    await setMemoryEnabled(user.userId, body.enabled);
    return apiJson({ enabled: body.enabled });
  } catch (e) {
    return fail(e, "Não foi possível alterar.");
  }
}
