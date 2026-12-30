import "server-only";
import { parseReviewAI, type ReviewAI, type RiskLevel } from "./position-review";

/**
 * Leitura de analista da revisão da posição (Groq, JSON). Só os dados enviados; sem
 * recomendação de compra ou venda; o risco nunca fica abaixo do mínimo das regras.
 * Dados da posição (preço médio, aportes, plano) vão para a Groq: a tela avisa.
 */

const MODELS = (process.env.GROQ_MODELS ?? "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",").map((m) => m.trim()).filter(Boolean);

const SYSTEM = `Você é um analista de ações brasileiro. Recebe, em JSON, uma posição da carteira de um investidor: a foto técnica do dia da primeira compra e a de hoje, os aportes, o plano (stop e alvos), a tese do swing na compra (se houver), o que aconteceu no período (variação da ação, do Ibovespa e do CDI, maior queda, proventos, fatos relevantes à CVM, notícias, Selic), os fundamentos de hoje e os sinais calculados pelo sistema, com o risco mínimo (risk_floor).

Responda SOMENTE um objeto JSON com estas chaves:
- "risco": "baixo" | "moderado" | "alto" — o risco de MANTER a posição; nunca abaixo de risk_floor.
- "resumo": 2 frases em português, a conclusão primeiro (o que mudou e por que o risco é esse).
- "mudou_para_pior": até 4 itens curtos, cada um com o número (antes → agora) e a fonte.
- "mudou_para_melhor": até 4 itens curtos.
- "seguiu_igual": até 3 itens curtos.
- "tese_original_vale": "sim" | "parcialmente" | "nao" | "sem_tese" (sem_tese quando não há tese do swing).
- "o_que_vigiar": até 4 itens com níveis de preço do plano ou eventos concretos.

Regras: use só os números e fatos enviados, sem inventar; não recomende comprar, vender ou zerar (descreva o risco); fatos relevantes e notícias só pelo título/resumo enviado; se houver o sinal "prazo" (prazo do plano vencido sem stop nem alvo), diga no resumo se o cenário de hoje ainda sustenta um plano novo ou se a tese se esgotou, sem mandar renovar ou vender; frases curtas e diretas, em português do Brasil.`;

export async function reviewWithAI(payload: unknown, floor: RiskLevel): Promise<{ ai: ReviewAI; model: string } | null> {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) return null;
  for (const model of MODELS) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: JSON.stringify(payload) },
          ],
          response_format: { type: "json_object" },
          temperature: 0.2,
          max_completion_tokens: 1500,
          reasoning_effort: "low",
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const ai = parseReviewAI(JSON.parse(data.choices?.[0]?.message?.content ?? "null"), floor);
      if (ai) return { ai, model };
    } catch {
      // próximo modelo
    }
  }
  return null;
}
