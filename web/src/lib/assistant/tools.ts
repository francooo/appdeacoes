import "server-only";
import { keyNumbers, sectorLabel } from "@/lib/company";
import { getAnalysesForCode, getCompanyProfile, getCvmDocuments, getLatestAnalyses, getLatestDividends, getLatestSwing, getMarket, getTesouro, type SwingPick } from "@/lib/db";
import { GLOSSARY } from "@/lib/glossary";
import { getRareEarths } from "@/lib/terras-raras/load";
import { getLiveQuotes } from "@/lib/live-quotes";
import { globalQuote, macroBrasil, macroEua } from "@/lib/market-data";
import { searchNews } from "@/lib/news";
import { searchKnowledge } from "@/lib/knowledge/base";
import { fiiReport } from "@/lib/fii";
import { fmtTesouroRate, TESOURO_FAMILIES, tesouroFamily, tesouroMinimum, tesouroSignal } from "@/lib/tesouro";
import { getPortfolio } from "@/lib/portfolio-db";
import { getLatestReview } from "@/lib/position-review-server";
import { RISK_INFO, THESIS_LABEL } from "@/lib/position-review";
import { ceilingMargin, ceilingSituation } from "@/lib/dividends";
import { cleanFact, isMemoryType, MEMORY_TYPES } from "./memory-db";
import { tradingStatus } from "@/lib/market";
import {
  DEFAULT_FILTERS,
  DEFAULT_HORIZON,
  entryState,
  hasPlan,
  horizonPlan,
  maxEntry,
  MIN_ENTRY_RR,
  parseTrigger,
  rewardRisk,
  swingRows,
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
      prazo_conta_desde: p.prazoStart,
      pregoes_no_prazo: p.prazoDays,
      orientacao: p.status.label,
      explicacao: p.status.detail,
      acao_sugerida: p.sizing ? { tipo: p.sizing.kind, quantidade: p.sizing.qty, valor_aprox: r2(p.sizing.value), resumo: p.sizing.label, contas: p.sizing.detail } : null,
    })),
    resultado_realizado_total: r2(data.totals.realized),
    investido_em_acoes: r2(data.totals.invested),
    caixa: data.cash.started
      ? {
          saldo_calculado: r2(data.cash.saldo),
          aportado_liquido: r2(data.cash.aportado),
          patrimonio: r2(data.cash.patrimonio),
          resultado_total: r2(data.cash.resultadoTotal),
          ultima_conferencia: data.cash.lastCheck
            ? { dia: data.cash.lastCheck.checked_at.slice(0, 10), diferenca: r2(data.cash.lastCheck.diferenca) }
            : null,
          explicacao: "Caixa = aportes − retiradas + proventos − taxas + ajustes − compras + vendas, pelo que foi lançado no sistema.",
        }
      : "não lançado (o usuário ainda não registrou aportes na Carteira)",
  };
}

async function mercadoHoje() {
  const [market, status] = [await getMarket(5), tradingStatus()];
  return {
    pregao: status.open ? "aberto" : `encerrado${status.reopens ? ` (reabre ${status.reopens})` : ""}`,
    indicadores: market.map((m) => ({ nome: m.label, fechamento: r2(m.close), variacao_pct: r2(m.changePct), data: m.date })),
    origem: "fechamentos diários do Yahoo Finance",
  };
}

async function rankingSwing(args: Record<string, unknown>) {
  const fii = args.tipo === "fiis";
  const swing = await getLatestSwing(fii ? "fiis" : "acoes");
  if (!swing) return { erro: fii ? "Nenhuma varredura do swing de FIIs ainda." : "Nenhuma varredura do swing ainda." };
  // Sem cotação (Yahoo fora do ar), o ranking segue com o plano da varredura.
  const live = await getLiveQuotes(swing.picks.map((p) => p.code)).catch(() => ({}) as Awaited<ReturnType<typeof getLiveQuotes>>);
  const status = tradingStatus();
  const day = swing.picks[0] ? planDay(swing.picks[0]) : null;
  const filtro = String(args.filtro ?? "todos");
  const filters = { ...DEFAULT_FILTERS, ia: filtro === "operar" ? "operar" : "todas", momento: filtro === "momento" } as typeof DEFAULT_FILTERS;
  const limite = Math.min(Math.max(Number(args.limite) || 10, 1), 30);
  const rows = swingRows(swing.picks, live, filters, day, status.open).slice(0, limite);
  return {
    plano_do_fechamento_de: day,
    filtro,
    total: rows.length,
    acoes: rows.map(({ p, quote, situation, trigger }) => ({
      codigo: p.code,
      nome: p.name,
      posicao: p.rank,
      nota: p.score,
      setup: p.setup,
      veredito_ia: p.ai?.veredito ?? null,
      agora: r2(quote?.price),
      entrada_maxima: r2(maxEntry(p.stop, p.target)),
      stop: r2(p.stop),
      alvo_1: r2(p.target),
      gatilho: trigger?.label ?? null,
      situacao: situation?.label ?? null,
      ...(p.fundamentals
        ? {
            p_vp: r2(p.fundamentals.p_vp),
            dy_12m_pct: r2(p.fundamentals.dy_12m_pct),
            pagamentos_12m: p.fundamentals.pagamentos_12m,
            vp_12m_pct: r2(p.fundamentals.vp_12m_pct),
            segmento: p.fundamentals.segmento,
          }
        : {}),
    })),
    origem_do_preco: "Yahoo Finance, ~15 min de atraso",
    ...(fii
      ? {
          tipo: "swing de FIIs",
          criterios:
            "Só FIIs para investidores em geral com PL >= R$ 300 mi e >= 5 mil cotistas, liquidez >= R$ 1 mi/dia, P/VP 0,70–1,15, DY 12m 8–20%, >= 10 pagamentos em 12 meses e VP/cota sem queda > 10%. Nota = 80% técnica (contra o IFIX) + até 20 de fundamentos. Fontes: CVM e Yahoo.",
        }
      : {}),
  };
}

/** Última revisão da posição ("o que mudou desde a compra"); não gera revisão nova (custo de IA). */
async function revisaoPosicao(args: Record<string, unknown>, ctx: ToolContext) {
  const code = cleanCode(args.codigo);
  if (!code) return { erro: "Informe o código da ação (ex.: SLCE3)." };
  const r = await getLatestReview(ctx.userId, code).catch(() => null);
  if (!r) return { codigo: code, erro: `Ainda não há revisão de ${code}. Peça para o usuário clicar em "Revisar posição" na Carteira.` };
  return {
    codigo: code,
    data_da_revisao: r.reviewDate,
    primeira_compra: r.openedAt,
    risco_de_manter: RISK_INFO[r.risk].label,
    risco_minimo_pelas_regras: RISK_INFO[r.riskFloor].label,
    preco_medio: r.avgPrice,
    preco_na_revisao: r.price,
    resumo: r.ai?.resumo ?? null,
    sinais: r.signals.map((s) => `${s.level}: ${s.text}`),
    mudou_para_pior: r.ai?.mudou_para_pior ?? [],
    mudou_para_melhor: r.ai?.mudou_para_melhor ?? [],
    o_que_vigiar: r.ai?.o_que_vigiar ?? [],
    tese_da_compra: r.ai ? THESIS_LABEL[r.ai.tese_original_vale] : null,
    periodo: { acao: r.period.stockChg, ibovespa: r.period.ibovChg, cdi_estimado: r.period.cdiChg, maior_queda: r.period.maxDrawdown },
    aviso: "Revisão salva na data indicada; se não for de hoje, diga a data e sugira atualizar na Carteira. Não é ordem de compra ou venda.",
  };
}

/** Melhores para dividendos (ranking semanal), com a situação contra o preço teto pelo preço de agora. */
async function dividendos(args: Record<string, unknown>) {
  const data = await getLatestDividends();
  if (!data) return { erro: "O ranking de dividendos ainda não foi gerado." };
  const tipo = args.tipo === "fiis" ? "fiis" : args.tipo === "acoes" ? "acoes" : "todos";
  const code = args.codigo ? cleanCode(args.codigo) : null;
  const limite = Math.min(Math.max(Number(args.limite) || 10, 1), 30);
  const all = [...(tipo !== "fiis" ? data.acoes : []), ...(tipo !== "acoes" ? data.fiis : [])];
  const picks = code ? all.filter((p) => p.code === code) : all;
  if (code && picks.length === 0) {
    return { codigo: code, erro: `${code} não está entre as ${data.acoes.length} ações e os ${data.fiis.length} FIIs do ranking de dividendos desta semana.` };
  }
  const chosen = code ? picks : [...(tipo !== "fiis" ? data.acoes.slice(0, limite) : []), ...(tipo !== "acoes" ? data.fiis.slice(0, limite) : [])];
  const live = await getLiveQuotes(chosen.map((p) => p.code)).catch(() => ({}) as Awaited<ReturnType<typeof getLiveQuotes>>);
  return {
    rodada: data.run.created_at.slice(0, 10),
    cdi_pct: data.run.cdi,
    dy_exigido_acoes_pct: data.run.dy_req_acao,
    dy_exigido_fiis_pct: data.run.dy_req_fii,
    itens: chosen.map((p) => {
      const price = live[p.code]?.price ?? p.price;
      return {
        tipo: p.kind === "acao" ? "ação" : "FII",
        codigo: p.code,
        nome: p.name,
        posicao: p.rank,
        nota: p.score,
        dy_12m_pct: r2(p.dy12),
        dy_medio_5_anos_pct: r2(p.dy5),
        preco_agora: r2(price),
        preco_teto: r2(p.teto),
        margem_ate_o_teto_pct: r2(ceilingMargin(price, p.teto)),
        situacao: ceilingSituation(price, p.teto)?.label ?? null,
        pontos_fortes: p.why ?? [],
        alertas: p.alerts ?? [],
        tese_ia: p.ai?.tese ?? null,
      };
    }),
    criterios:
      "Ações: liquidez >= R$ 5 mi/dia, proventos em >= 4 dos 5 últimos anos, DY 12m >= 4%, lucro e payout <= 100%; nota por DY médio de 5 anos, DY 12m, constância, crescimento, payout, ROE e dívida. FIIs: filtro de qualidade do swing de FIIs; nota por DY contra o CDI, estabilidade, pagamentos, P/VP, VP e liquidez. Preço teto = proventos ÷ DY exigido (ligado ao CDI).",
    fontes: "Yahoo Finance (proventos, cotação, fundamentos), CVM (FIIs) e Banco Central (CDI). Ranking semanal; preço de agora com ~15 min de atraso.",
  };
}

async function painelAcoes() {
  const analyses = await getLatestAnalyses();
  return {
    acoes: analyses.map((a) => ({
      codigo: a.code,
      nome: a.name,
      nota: a.sentiment_score,
      recomendacao: a.operation_advice,
      tendencia: a.trend_prediction,
      data: a.created_at,
    })),
    observacao: "Análise diária por IA das ações acompanhadas no painel (não é o ranking do swing).",
  };
}

async function terrasRaras(args: Record<string, unknown>) {
  const data = await getRareEarths();
  const el = args.elemento ? String(args.elemento).trim().toLowerCase() : null;
  const code = args.codigo ? cleanCode(args.codigo) : null;
  const link = (l: (typeof data.companies)[number]["links"][number]) => ({
    empresa: l.company.nome,
    ticker: l.company.ticker,
    bolsa: l.company.bolsa,
    na_b3: l.company.naB3,
    tipo: l.tipo,
    elementos: l.elementos,
    detalhe: l.detalhe,
    fonte: l.fonte.url,
    data_fonte: l.fonte.data,
    a_conferir: !l.conferido,
  });
  if (code) {
    const c = data.companies.find((x) => x.ticker === code || x.id === code.toLowerCase());
    return c ? { empresa: c.nome, resumo: c.resumo, projeto: c.projeto, vinculos: c.links.map(link) } : { codigo: code, erro: "Sem vínculo com terras raras na base." };
  }
  if (el) {
    const e = data.elements.find((x) => x.symbol.toLowerCase() === el || x.name.toLowerCase() === el);
    if (!e) return { erro: `Elemento não encontrado: ${args.elemento}.` };
    return { elemento: `${e.symbol} · ${e.name}`, para_que_serve: e.summary, usos: e.uses, por_que_importa: e.why, empresas: e.links.map(link) };
  }
  return {
    base_verificada_em: data.verificadoEm,
    empresas: data.companies.map((c) => ({ nome: c.nome, ticker: c.ticker, bolsa: c.bolsa, na_b3: c.naB3, elementos: c.elementos, tipos: [...new Set(c.links.map((l) => l.tipo))] })),
    notas: data.notes,
  };
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

async function explicarTermo(args: Record<string, unknown>) {
  const ALIASES: Record<string, string> = { "g/r": "ganho risco", gr: "ganho risco", rr: "ganho risco", "risco/retorno": "ganho risco", pm: "preco medio" };
  const raw = norm(String(args.termo ?? "")).trim();
  const q = (ALIASES[raw] ?? raw).replace(/[^a-z0-9/ ]/g, " ").trim();
  if (!q) return { erro: "Informe o termo." };
  const words = q.split(/\s+/).filter((w) => w.length >= 2);
  const scored = Object.entries(GLOSSARY as Record<string, string>)
    .map(([k, text]) => {
      const hay = `${norm(k)} ${norm(text)}`;
      const score = (norm(k).includes(q.replace(/\s+/g, "")) ? 5 : 0) + words.filter((w) => hay.includes(w)).length;
      return { k, text, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  return scored.length ? { termo: args.termo, explicacoes: scored.map((x) => x.text) } : { termo: args.termo, erro: "Termo não encontrado no glossário do sistema." };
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
        "Carteira do usuário: posições, preço médio, resultado, stop/alvos, a orientação do plano (manter, realizar parcial, vender, reforço) e o caixa na corretora (saldo calculado, aportado, patrimônio, última conferência). Use quando ele perguntar sobre as ações que TEM ou sobre caixa/patrimônio (ex.: devo vender?, como está minha carteira?, quanto tenho de caixa?).",
      parameters: { type: "object", properties: { codigo: { type: "string", description: "Opcional: só esta ação" } } },
    },
  },
  {
    type: "function",
    function: {
      name: "mercado_hoje",
      description: "Ibovespa, dólar e Brent (fechamento e variação) e se o pregão está aberto.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "revisao_posicao",
      description:
        "Última revisão de uma posição da carteira do usuário: o que mudou desde a primeira compra (fotos técnicas na compra × hoje, aportes, período, tese do swing), sinais do sistema e risco de manter (baixo/moderado/alto). Use para 'é arriscado manter SLCE3?', 'o que mudou desde que comprei?'.",
      parameters: {
        type: "object",
        properties: { codigo: { type: "string", description: "Código da ação em carteira (ex.: SLCE3)" } },
        required: ["codigo"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "dividendos",
      description:
        "Melhores para receber dividendos (ranking semanal de ações e FIIs): nota de renda, DY 12m e médio de 5 anos, preço teto ligado ao CDI, margem e situação pelo preço de agora, pontos fortes, alertas e tese da IA. Use para 'melhores pagadoras de dividendos', 'quais FIIs pagam mais', 'TAEE11 está abaixo do preço teto?'.",
      parameters: {
        type: "object",
        properties: {
          tipo: { type: "string", enum: ["todos", "acoes", "fiis"], description: "Padrão: todos" },
          codigo: { type: "string", description: "Opcional: só este código (ex.: TAEE11, KNCR11)" },
          limite: { type: "integer", description: "Quantos de cada lista (padrão 10, máximo 30)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ranking_swing",
      description:
        "Ranking do swing trade (top 30) com nota, setup, veredito, preço de agora, entrada máxima, stop, alvo, gatilho e situação. Com tipo='fiis', o swing de fundos imobiliários (com P/VP, DY, pagamentos e segmento). Use para 'quais estão no momento de entrada?', 'quais a IA manda operar?', 'melhores do swing', 'quais FIIs o sistema indica?'.",
      parameters: {
        type: "object",
        properties: {
          tipo: { type: "string", enum: ["acoes", "fiis"], description: "acoes (padrão) ou fiis (swing de fundos imobiliários)" },
          filtro: { type: "string", enum: ["todos", "operar", "momento"], description: "momento = gatilho de entrada atingido agora" },
          limite: { type: "integer", description: "Quantas ações (padrão 10, máximo 30)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "painel_acoes",
      description: "Ações do painel (análise diária por IA): nota, recomendação e tendência de cada uma.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "terras_raras",
      description: "Base de terras raras: empresas (B3 e exterior) ligadas a cada elemento, tipo de vínculo, fontes e para que serve cada elemento.",
      parameters: {
        type: "object",
        properties: {
          elemento: { type: "string", description: "Símbolo ou nome, ex.: Dy, neodímio" },
          codigo: { type: "string", description: "Ticker da empresa, ex.: WEGE3" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "explicar_termo",
      description: "Definição de um termo do sistema (G/R, gatilho, entrada máxima, faixas, stop, ATR, RSI, preço médio...).",
      parameters: { type: "object", properties: { termo: { type: "string" } }, required: ["termo"] },
    },
  },
  {
    type: "function",
    function: {
      name: "cotacao_global",
      description:
        "Cotação de QUALQUER ativo fora do swing/painel: ações dos EUA e do mundo (AAPL, MSFT), ETFs (VNQ, SPY, BOVA11), REITs (O, PLD), FIIs (XPML11), índices (S&P 500, Nasdaq, Ibovespa, IFIX), moedas (dólar, euro), commodities (ouro, petróleo) e cripto (bitcoin). Traz preço, variação no dia, em 1 mês e 12 meses, e máxima/mínima de 52 semanas.",
      parameters: {
        type: "object",
        properties: { simbolo: { type: "string", description: "Ticker (AAPL, VNQ, XPML11, PETR4) ou nome comum (S&P 500, ouro, bitcoin, dólar)" } },
        required: ["simbolo"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "fii",
      description:
        "Raio-x de um fundo imobiliário (FII) da B3: preço, valor patrimonial da cota, P/VP, proventos e DY dos últimos 12 meses, segmento, gestão, administrador, cotistas, patrimônio, taxa de administração e rentabilidade mensal (CVM + Yahoo).",
      parameters: { type: "object", properties: { codigo: { type: "string", description: "Código do FII, ex.: XPML11, HGLG11" } }, required: ["codigo"] },
    },
  },
  {
    type: "function",
    function: {
      name: "comunicados",
      description:
        "Fatos relevantes, comunicados ao mercado, avisos aos acionistas (proventos) e relatórios de proventos enviados à CVM por uma ação da carteira ou do swing, com resumo e link do documento. Cobre as ações acompanhadas pelo sistema; atualiza uma vez por dia.",
      parameters: {
        type: "object",
        properties: {
          codigo: { type: "string", description: "Código da ação, ex.: PETR4" },
          dias: { type: "number", description: "Quantos dias para trás (padrão 30, máximo 180)" },
        },
        required: ["codigo"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "tesouro",
      description:
        "Títulos do Tesouro Direto do último dia (Tesouro Transparente, oficial): taxa de compra, preço, investimento mínimo, vencimento, mínima e máxima de 12 meses e se a taxa está acima ou abaixo da média de 12 meses.",
      parameters: {
        type: "object",
        properties: { tipo: { type: "string", enum: ["selic", "prefixado", "ipca", "renda", "educa"], description: "Filtra a família de títulos (opcional)" } },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "macro_brasil",
      description: "Juros e inflação oficiais do Brasil (Banco Central): Selic meta, CDI anualizado e IPCA de 12 meses. Use para comparar investimentos com a renda fixa (ex.: FII ou ação x CDI).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "macro_eua",
      description: "Juros e economia dos EUA (FRED, oficial): Fed Funds, Treasury de 10 anos, desemprego e inflação CPI de 12 meses.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "estudar",
      description:
        "Base de estudo curada: como funcionam FIIs (tipos, P/VP, DY, riscos), REITs, ETFs, BDRs, Selic/CDI, Tesouro Direto, FGC, imposto de renda (ações, FIIs, dividendos, exterior, come-cotas), diversificação e indicadores de ações. Use para perguntas conceituais e explique a partir dos trechos devolvidos.",
      parameters: { type: "object", properties: { tema: { type: "string", description: "Tema em poucas palavras, ex.: \"imposto FII\", \"P/VP\", \"Tesouro IPCA\"" } }, required: ["tema"] },
    },
  },
  {
    type: "function",
    function: {
      name: "noticias",
      description:
        "Busca notícias recentes (títulos, veículo, data e link) sobre uma empresa, ativo ou tema de mercado. Use quando o usuário perguntar o que aconteceu ou por que algo subiu/caiu. Cite sempre veículo e data.",
      parameters: {
        type: "object",
        properties: {
          consulta: { type: "string", description: "Assunto em poucas palavras, ex.: \"Vale minério de ferro\", \"Copom Selic\"" },
          dias: { type: "integer", description: "Janela em dias (padrão 7, máximo 30)" },
        },
        required: ["consulta"],
      },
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

/**
 * Oferecida à IA só quando "Usar memória" está ligado. NÃO grava nada: devolve a
 * proposta, e a tela mostra o cartão "Guardar isto?"; só o toque do usuário grava.
 */
export const MEMORY_TOOL_DEF = {
  type: "function",
  function: {
    name: "propor_memoria",
    description:
      "Propõe guardar um fato DURÁVEL que o usuário disse sobre si (perfil de risco, prazo das operações, objetivo, setores que evita, ativos que acompanha). Não use para fatos passageiros nem para números de mercado. Não grava: o usuário confirma na tela.",
    parameters: {
      type: "object",
      properties: {
        tipo: { type: "string", enum: [...MEMORY_TYPES] },
        texto: { type: "string", description: "O fato em uma frase curta, na 3ª pessoa. Ex.: \"Opera swing com prazo de 2 a 4 semanas.\"" },
      },
      required: ["tipo", "texto"],
    },
  },
} as const;

async function proporMemoria(args: Record<string, unknown>) {
  const texto = cleanFact(args.texto);
  if (!isMemoryType(args.tipo) || texto.length < 3) return { erro: "Proposta inválida: informe tipo e texto." };
  return {
    proposta: { tipo: args.tipo, texto },
    aviso: "Ainda NÃO foi guardado. Diga ao usuário que ele pode tocar em \"Guardar\" no cartão abaixo da resposta.",
  };
}

export type ToolContext = { userId: number };

const HANDLERS: Record<string, (args: Record<string, unknown>, ctx: ToolContext) => Promise<unknown>> = {
  minha_carteira: minhaCarteira,
  revisao_posicao: revisaoPosicao,
  mercado_hoje: mercadoHoje,
  ranking_swing: rankingSwing,
  dividendos,
  painel_acoes: painelAcoes,
  terras_raras: terrasRaras,
  explicar_termo: explicarTermo,
  verificar_entrada: verificarEntrada,
  plano_swing: planoSwing,
  cotacao_atual: cotacaoAtual,
  perfil_empresa: perfilEmpresa,
  analise_diaria: analiseDiaria,
  propor_memoria: proporMemoria,
  cotacao_global: (args) => globalQuote(args.simbolo),
  macro_brasil: () => macroBrasil(),
  fii: (args) => fiiReport(args.codigo),
  comunicados: async (args) => {
    const code = String(args.codigo ?? "").trim().toUpperCase().replace(/\.SA$/, "");
    if (!/^[A-Z]{4}\d{1,2}$/.test(code)) return { erro: "Código inválido. Use o código da B3 (ex.: PETR4)." };
    const dias = Math.min(180, Math.max(1, Number(args.dias) || 30));
    const docs = await getCvmDocuments([code], dias, 8);
    if (docs.length === 0) {
      return {
        documentos: [],
        aviso: `Nenhum documento de ${code} nos últimos ${dias} dias no sistema. O sistema só acompanha as ações da carteira e do swing; para outras, sugira o site da CVM (rad.cvm.gov.br).`,
      };
    }
    return {
      documentos: docs.map((d) => ({
        data_entrega: d.data_entrega,
        categoria: d.categoria,
        assunto: d.assunto,
        resumo: d.resumo ?? "sem resumo (PDF não lido)",
        link: d.link,
      })),
      fonte: "CVM (documentos da companhia); resumos da IA a partir do PDF.",
    };
  },
  tesouro: async (args) => {
    const all = await getTesouro();
    if (all.length === 0) return { erro: "Taxas do Tesouro ainda não carregadas no sistema." };
    const tipo = TESOURO_FAMILIES.some((f) => f.key === args.tipo) ? String(args.tipo) : null;
    const titles = all.filter((t) => !tipo || tesouroFamily(t.tipo) === tipo);
    return {
      data_das_taxas: all[0].data,
      titulos: titles.map((t) => ({
        titulo: `${t.tipo} ${t.vencimento.slice(0, 4)}`,
        vencimento: t.vencimento,
        taxa_compra: fmtTesouroRate(t.tipo, t.taxa_compra),
        preco_titulo: t.pu_compra,
        investimento_minimo: tesouroMinimum(t.pu_compra),
        taxa_12m_min_max: [t.min12m, t.max12m],
        taxa_media_12m: t.media12m != null ? Math.round(t.media12m * 100) / 100 : null,
        comparacao: tesouroSignal(t)?.label ?? null,
      })),
      fonte: "Tesouro Transparente (arquivo oficial, taxas da manhã do dia indicado; nem todo título listado está à venda).",
    };
  },
  macro_eua: () => macroEua(),
  noticias: (args) => searchNews(args.consulta, args.dias),
  estudar: async (args) => {
    const trechos = searchKnowledge(String(args.tema ?? ""));
    return trechos.length
      ? { trechos, aviso: "Explique a partir destes trechos e cite a fonte. Em imposto, sugira confirmar na Receita ou com um contador." }
      : { erro: "Nada na base de estudo sobre esse tema. Diga isso ao usuário em vez de responder de memória." };
  },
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
