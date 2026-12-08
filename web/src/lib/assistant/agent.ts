import "server-only";
import { runTool, TOOL_DEFS, type ToolContext } from "./tools";

/**
 * Laço do assistente: manda a conversa à Groq com as ferramentas, executa as
 * ferramentas pedidas e devolve a resposta final mais os resultados usados
 * (a tela mostra os números calculados num cartão).
 */

export type ChatMessage = { role: "user" | "assistant"; content: string };
export type ToolUse = { name: string; args: Record<string, unknown>; result: unknown };
export type AssistantReply = { reply: string; tools: ToolUse[] };

export class AssistantError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const MODELS = (process.env.GROQ_MODELS ?? "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",").map((m) => m.trim()).filter(Boolean);
const MAX_ROUNDS = 4;
const MAX_HISTORY = 12;

function systemPrompt() {
  const now = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  return `Você é o assistente do app "Análise de Ações" (B3). Agora são ${now} em Brasília.
Ajuda o usuário a entender o plano de swing trade e os números das ações. Responda em português do Brasil.

Regras:
- NUNCA calcule nem invente números. Use somente valores devolvidos pelas ferramentas.
- Quando o usuário informar um preço e perguntar se pode entrar/comprar, chame "verificar_entrada" com esse preço.
  Deixe claro que o preço foi informado por ele. Sem preço informado, você pode usar "cotacao_atual" e dizer que ela tem ~15 min de atraso.
- Se faltar o código da ação ou o preço necessário, pergunte antes de chamar ferramentas.
- Se a ferramenta disser que não há plano de swing, explique isso e não invente gatilho, stop ou alvo.
- Para perguntas sobre as ações que o usuário JÁ TEM (vender, realizar, como está a carteira), use "minha_carteira" e siga a
  orientação calculada pelo sistema; explique com preço médio, resultado e faixas.
- Formato: comece pela resposta direta (ex.: "Ainda não: falta R$ 0,40 para o gatilho."), depois 2 a 4 linhas com o porquê
  (gatilho, zona/entrada máxima, ganho/risco, stop e alvo). Seja curto. Use R$ e vírgula decimal.
- O gatilho é de FECHAMENTO: durante o pregão o resultado é provisório; diga para confirmar perto das 17h.
- Nunca prometa resultado. Termine sempre com: "Não é recomendação de investimento."`;
}

type GroqMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: GroqToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
type GroqToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

async function complete(messages: GroqMessage[]) {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) throw new AssistantError(503, "Assistente não configurado (GROQ_API_KEY ausente no servidor).");
  let busy = false;
  for (const model of MODELS) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        tools: TOOL_DEFS,
        tool_choice: "auto",
        temperature: 0.2,
        max_completion_tokens: 1200,
        reasoning_effort: "low",
      }),
      signal: AbortSignal.timeout(45_000),
    }).catch(() => null);
    if (!res) continue;
    if (res.status === 429) {
      busy = true;
      continue;
    }
    if (!res.ok) continue;
    const body = (await res.json()) as { choices?: { message?: { content?: string | null; tool_calls?: GroqToolCall[] } }[] };
    const msg = body.choices?.[0]?.message;
    if (msg) return msg;
  }
  throw new AssistantError(busy ? 429 : 502, busy ? "Assistente ocupado, tente em um minuto." : "O assistente não respondeu. Tente de novo.");
}

export async function askAssistant(history: ChatMessage[], ctx: ToolContext): Promise<AssistantReply> {
  const messages: GroqMessage[] = [
    { role: "system", content: systemPrompt() },
    ...history.slice(-MAX_HISTORY).map((m) => ({ role: m.role, content: m.content }) as GroqMessage),
  ];
  const tools: ToolUse[] = [];

  for (let round = 0; round <= MAX_ROUNDS; round++) {
    const msg = await complete(messages);
    const calls = msg.tool_calls ?? [];
    if (calls.length === 0 || round === MAX_ROUNDS) {
      const reply = (msg.content ?? "").trim();
      return { reply: reply || "Não consegui responder agora. Reformule a pergunta, com o código da ação.", tools };
    }
    messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: calls });
    for (const call of calls) {
      const result = await runTool(call.function.name, call.function.arguments, ctx);
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {
        /* argumentos inválidos já viram erro no resultado */
      }
      tools.push({ name: call.function.name, args, result });
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  return { reply: "Não consegui responder agora.", tools };
}
