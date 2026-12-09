import { cookies } from "next/headers";
import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { askAssistant, AssistantError, parseScreenContext, type ChatMessage } from "@/lib/assistant/agent";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

/**
 * Assistente de IA: recebe a conversa (só desta sessão, nada é salvo) e devolve a
 * resposta e os resultados das ferramentas usadas. Aceita o token do app (Bearer)
 * ou o cookie de sessão da web. A IA não recebe nome nem e-mail do usuário.
 */

const MAX_CHARS = 2000;
const MAX_MESSAGES = 30;
const LIMIT_PER_HOUR = 20;
const usage = new Map<string, number[]>();

/** Limite simples por usuário, em memória (zera quando a função da Vercel reinicia). */
function allow(userKey: string) {
  const now = Date.now();
  const recent = (usage.get(userKey) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= LIMIT_PER_HOUR) return false;
  recent.push(now);
  usage.set(userKey, recent);
  return true;
}

export async function POST(req: Request) {
  const user =
    (await getApiUser(req)) ?? (await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value));
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");

  const body = (await req.json().catch(() => null)) as { messages?: unknown; contexto?: unknown } | null;
  const raw = Array.isArray(body?.messages) ? body.messages : null;
  if (!raw || raw.length === 0 || raw.length > MAX_MESSAGES) return apiError(400, "Conversa inválida.");
  const messages: ChatMessage[] = [];
  for (const m of raw as { role?: unknown; content?: unknown }[]) {
    if ((m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) {
      return apiError(400, "Conversa inválida.");
    }
    if (m.content.length > MAX_CHARS) return apiError(400, `Mensagem longa demais (máximo ${MAX_CHARS} caracteres).`);
    messages.push({ role: m.role, content: m.content.trim() });
  }
  if (messages[messages.length - 1].role !== "user") return apiError(400, "A última mensagem deve ser sua.");

  if (!allow(String(user.userId))) return apiError(429, `Limite de ${LIMIT_PER_HOUR} perguntas por hora atingido. Tente mais tarde.`);

  try {
    return apiJson(await askAssistant(messages, { userId: user.userId }, parseScreenContext(body?.contexto)));
  } catch (e) {
    if (e instanceof AssistantError) return apiError(e.status, e.message);
    return apiError(500, "Erro no assistente. Tente de novo.");
  }
}
