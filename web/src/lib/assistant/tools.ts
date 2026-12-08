import "server-only";
import { keyNumbers, sectorLabel } from "@/lib/company";
import { getAnalysesForCode, getCompanyProfile, getLatestSwing, type SwingPick } from "@/lib/db";
import { getLiveQuotes } from "@/lib/live-quotes";
import { getPortfolio } from "@/lib/portfolio-db";
import { tradingStatus } from "@/lib/market";
import {
  DEFAULT_HORIZON,
  entryState,
  hasPlan,
  horizonPlan,
  maxEntry,
  MIN_ENTRY_RR,
  parseTrigger,
  rewardRisk,
  triggerState,
  type LiveQuote,
} from "@/lib/swing";

/**
 * Ferramentas do assistente. A IA não calcula nada: chama estas funções, que usam
 * o mesmo código das telas (lib/swing.ts), e só explica o resultado.
 * Todas só leem dados e devolvem objetos pequenos (JSON).
 */

const r2 = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const cleanCode = (v: unknown) => String(v ?? "").trim().toUpperCase().replace(/\.SA$/, "");
const todayBRT = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** Dia do pregão usado na varredura ("2026-12-03"). */
const planDay = (p: SwingPick) => (p.metrics as { date?: string } | null)?.date ?? null;

async function findPick(code: string) {
  const swing = await getLatestSwing();
  return { swing, pick: swing?.picks.find((p) => p.code === code) ?? null };
}

function noPlan(code: string, inRanking: boolean) {
  return {
    codigo: code,
    sem_plano: true,
    motivo: inRanking
      ? "A ação está no ranking, mas sem setup de swing hoje: não há gatilho nem zona de entrada para conferir."
      : "A ação não está entre as 30 da última varredura do swing: não há plano (gatilho, stop, alvo) calculado para ela hoje.",
  };
}

function planOf(p: SwingPick) {
  const t = parseTrigger(p.ai);
  return {
    setup: p.setup,
    nota: p.score,
    plano_do_fechamento_de: planDay(p),
    preco_fechamento: r2(p.price),
    entrada: r2(p.entry),
    entrada_maxima: r2(maxEntry(p.stop, p.target)),
    stop: r2(p.stop),
    alvo_1: r2(p.target),
    alvo_2: r2(p.target2),
    risco_pct: r2(p.risk_pct),
    gatilho_preco: r2(t?.price),
    gatilho_volume_x_media: r2(t?.volume),
    gatilho_texto: p.ai?.gatilho_entrada ?? null,
    veredito_ia: p.ai?.veredito ?? null,
  };
}

// ----------------------------------------------------------------------------- ferramentas

async function verificarEntrada(args: Record<string, unknown>) {
  const code = cleanCode(args.codigo);
  const price = Number(String(args.preco ?? "").replace(",", "."));
  const vol = args.volume_relativo == null ? null : Number(String(args.volume_relativo).replace(",", "."));
  const prazo = Number(args.prazo_pregoes) || DEFAULT_HORIZON;
  if (!code) return { erro: "Informe o código da ação." };
  if (!Number.isFinite(price) || price <= 0) return { erro: "Informe o preço da ação (em reais)." };

  const { pick } = await findPick(code);
  if (!pick || !hasPlan(pick)) return noPlan(code, Boolean(pick));

  const status = tradingStatus();
  // O preço vem da conversa: vira a "cotação de agora". Volume informado como × a média.
  const quote: LiveQuote = {
    price,
    time: new Date().toISOString(),
    date: todayBRT(),
    prevClose: pick.price,
    volume: vol != null && Number.isFinite(vol) ? vol : null,
    avgVolume20: vol != null && Number.isFinite(vol) ? 1 : null,
  };
  const st = entryState(pick, price);
  const tg = triggerState(pick, quote, planDay(pick), status.open);
  const t = parseTrigger(pick.ai);
  const hp = horizonPlan(pick, price, prazo, t?.price);
  return {
    codigo: code,
    nome: pick.name,
    preco_informado: price,
    origem_do_preco: "informado pelo usuário na conversa",
    pregao_aberto: status.open,
    plano: planOf(pick),
    gatilho: tg ? { situacao: tg.label, chave: tg.key, explicacao: tg.detail } : { situacao: "sem gatilho definido pela IA" },
    zona: st ? { situacao: st.label, chave: st.key, explicacao: st.detail } : null,
    ganho_risco_a_este_preco: r2(rewardRisk(price, pick.stop, pick.target)),
    ganho_risco_minimo: MIN_ENTRY_RR,
    falta_ate_gatilho: t?.price != null && price < t.price ? r2(t.price - price) : 0,
    no_prazo: hp
      ? {
          pregoes: prazo,
          preco_de_compra_considerado: r2(hp.base),
          saida_estimada: r2(hp.exit),
          sem_perda_acima_de: r2(hp.breakeven),
          ganho_risco_no_prazo: r2(hp.rr),
          alvo_cabe_no_prazo: hp.targetInReach,
          observacao: "Saída estimada pela oscilação média (ATR); não é previsão.",
        }
      : null,
  };
}

async function planoSwing(args: Record<string, unknown>) {
  const code = cleanCode(args.codigo);
  if (!code) return { erro: "Informe o código da ação." };
  const { pick } = await findPick(code);
  if (!pick) return noPlan(code, false);
  return {
    codigo: code,
    nome: pick.name,
    posicao_no_ranking: pick.rank,
    ...planOf(pick),
    tese_ia: pick.ai?.tese ?? null,
    riscos_ia: pick.ai?.riscos ?? [],
    horizonte_ia: pick.ai?.horizonte ?? null,
    gestao_ia: pick.ai?.gestao ?? null,
    sem_setup: !hasPlan(pick),
  };
}

async function cotacaoAtual(args: Record<string, unknown>) {
  const code = cleanCode(args.codigo);
  if (!code) return { erro: "Informe o código da ação." };
  const q = (await getLiveQuotes([code]))[code];
  if (!q) return { codigo: code, erro: "Cotação indisponível agora." };
  return {
    codigo: code,
    preco: r2(q.price),
    horario: q.time,
    fechamento_anterior: r2(q.prevClose),
    variacao_dia_pct: q.prevClose ? r2((q.price / q.prevClose - 1) * 100) : null,
    volume_x_media_20d: q.volume && q.avgVolume20 ? r2(q.volume / q.avgVolume20) : null,
    origem: "Yahoo Finance, com cerca de 15 minutos de atraso",
  };
}

async function perfilEmpresa(args: Record<string, unknown>) {
  const code = cleanCode(args.codigo);
  if (!code) return { erro: "Informe o código da ação." };
  const p = await getCompanyProfile(code);
  if (!p) return { codigo: code, erro: "Perfil da empresa ainda não gerado." };
  return {
    codigo: code,
    nome: p.info.name,
    setor: sectorLabel(p),
    o_que_faz: p.summary?.o_que_faz ?? null,
    pontos: p.summary?.pontos ?? [],
    numeros: keyNumbers(p.info).map((k) => ({ nome: k.label, valor: k.value })),
    atualizado_em: p.updated_at,
  };
}

async function analiseDiaria(args: Record<string, unknown>) {
  const code = cleanCode(args.codigo);
  if (!code) return { erro: "Informe o código da ação." };
  const [a] = await getAnalysesForCode(code, 1);
  if (!a) return { codigo: code, erro: "A ação não está na análise diária." };
  return {
    codigo: code,
    data: a.created_at,
    nota: a.sentiment_score,
    recomendacao: a.operation_advice,
    tendencia: a.trend_prediction,
    resumo: a.analysis_summary,
    compra_ideal: r2(a.ideal_buy),
    stop: r2(a.stop_loss),
    alvo: r2(a.take_profit),
  };
}

/** Carteira do usuário logado (posição, preço médio, plano e orientação calculados pelo sistema). */
async function minhaCarteira(args: Record<string, unknown>, ctx: ToolContext) {
  const code = args.codigo ? cleanCode(args.codigo) : null;
  const data = await getPortfolio(ctx.userId);
  const open = data.open.filter((p) => !code || p.code === code);
  if (code && open.length === 0) return { codigo: code, erro: "Você não tem essa ação em carteira." };
  return {
    posicoes: open.map((p) => ({
      codigo: p.code,
      quantidade: p.qty,
      preco_medio: r2(p.avgPrice),
      preco_agora: r2(p.price),
      origem_do_preco: "Yahoo Finance, ~15 min de atraso",
      resultado_aberto: r2(p.openResult),
      resultado_aberto_pct: r2(p.openResultPct),
      stop: r2(p.plan?.stop),
      alvo_1: r2(p.plan?.alvo1),
      alvo_2: r2(p.plan?.alvo2),
      origem_do_plano: p.plan?.origem ?? null,
      pregoes_na_operacao: p.tradingDays,
      prazo_pregoes: p.plan?.prazo_pregoes ?? null,
      orientacao: p.status.label,
      explicacao: p.status.detail,
    })),
    resultado_realizado_total: r2(data.totals.realized),
  };
}

// ----------------------------------------------------------------------------- catálogo

const codigo = { type: "string", description: "Código da ação na B3, ex.: EMBJ3" } as const;

export const TOOL_DEFS = [
  {
    type: "function",
    function: {
      name: "verificar_entrada",
      description:
        "Confere, com o PREÇO INFORMADO pelo usuário, se a ação do swing atingiu o gatilho de entrada, se está na zona de entrada ou esticada, o ganho/risco a esse preço e a saída estimada no prazo. Use sempre que o usuário disser um preço e perguntar se pode entrar/comprar.",
      parameters: {
        type: "object",
        properties: {
          codigo,
          preco: { type: "number", description: "Preço em reais informado pelo usuário" },
          volume_relativo: { type: "number", description: "Volume do dia em vezes a média de 20 dias, só se o usuário informar (ex.: 1.3)" },
          prazo_pregoes: { type: "integer", description: "Prazo da operação em pregões, se o usuário disser (padrão 3)" },
        },
        required: ["codigo", "preco"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "plano_swing",
      description: "Plano da última varredura do swing para a ação: setup, nota, entrada, entrada máxima, stop, alvos, gatilho, veredito, tese e riscos da IA.",
      parameters: { type: "object", properties: { codigo }, required: ["codigo"] },
    },
  },
  {
    type: "function",
    function: {
      name: "cotacao_atual",
      description: "Cotação do sistema (Yahoo, ~15 min de atraso). Use só se o usuário NÃO informou o preço.",
      parameters: { type: "object", properties: { codigo }, required: ["codigo"] },
    },
  },
  {
    type: "function",
    function: {
      name: "perfil_empresa",
      description: "O que a empresa faz, pontos principais e números-chave (valor de mercado, P/L, ROE, dividendos, dívida...).",
      parameters: { type: "object", properties: { codigo }, required: ["codigo"] },
    },
  },
  {
    type: "function",
    function: {
      name: "minha_carteira",
      description:
        "Carteira do usuário: posições, preço médio, resultado, stop/alvos e a orientação do plano (manter, realizar parcial, vender, reforço). Use quando ele perguntar sobre as ações que TEM (ex.: devo vender?, como está minha carteira?).",
      parameters: { type: "object", properties: { codigo: { type: "string", description: "Opcional: só esta ação" } } },
    },
  },
  {
    type: "function",
    function: {
      name: "analise_diaria",
      description: "Última análise diária da ação (nota, recomendação, compra ideal, stop, alvo), quando ela faz parte da análise diária.",
      parameters: { type: "object", properties: { codigo }, required: ["codigo"] },
    },
  },
] as const;

export type ToolContext = { userId: number };

const HANDLERS: Record<string, (args: Record<string, unknown>, ctx: ToolContext) => Promise<unknown>> = {
  minha_carteira: minhaCarteira,
  verificar_entrada: verificarEntrada,
  plano_swing: planoSwing,
  cotacao_atual: cotacaoAtual,
  perfil_empresa: perfilEmpresa,
  analise_diaria: analiseDiaria,
};

export async function runTool(name: string, rawArgs: string, ctx: ToolContext) {
  const handler = HANDLERS[name];
  if (!handler) return { erro: `Ferramenta desconhecida: ${name}` };
  let args: Record<string, unknown>;
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {};
  } catch {
    return { erro: "Argumentos inválidos." };
  }
  try {
    return await handler(args, ctx);
  } catch {
    return { erro: "Falha ao consultar os dados. Tente de novo." };
  }
}
