import type { Analysis, DividendPayer, PositionReview, RenewPreview, ReviewBadge, DividendsData, StockSheet, Ticker, SwingKind, CashCheck, CashMove, CashSummary, CompanyProfile, CvmDocument, DailyBar, PositionView, Trade, LiveQuote, MacroRates, MarketClose, MarketQuote, TesouroTitle, RareEarthData, SwingPick, SwingRun, TradingStatus } from "./shared";

/** URL do deploy da Vercel (mobile/.env). O app nunca fala direto com o banco. */
const BASE = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let currentToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

/** Chamado pela sessão: token atual e o que fazer quando ele expira (401). */
export function configureApi(token: string | null, handler: (() => void) | null) {
  currentToken = token;
  onUnauthorized = handler;
}

async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  if (!BASE) throw new ApiError(0, "Configure EXPO_PUBLIC_API_URL no arquivo mobile/.env.");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.body) headers["Content-Type"] = "application/json";
  if (auth && currentToken) headers.Authorization = `Bearer ${currentToken}`;

  let res: Response;
  try {
    res = await fetch(`${BASE}/api/v1${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "Sem conexão com o servidor. Verifique a internet.");
  }
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) {
    if (res.status === 401 && auth) onUnauthorized?.();
    throw new ApiError(res.status, body?.error ?? `Erro ${res.status} no servidor.`);
  }
  return body as T;
}

export type User = { email: string; name: string | null };

export type MarketTodayStock = {
  code: string;
  name: string | null;
  price: number | null;
  change: number | null;
  currency: string | null;
  series: number[];
};

export type MarketToday = { status: TradingStatus; market: MarketQuote[]; stocks: MarketTodayStock[] };
export type Dashboard = {
  status: TradingStatus;
  market: MarketQuote[];
  analyses: Analysis[];
  sparks: Record<string, number[]>;
  /** Fechamento do último pregão; null até o script rodar pela primeira vez. */
  close?: MarketClose | null;
};
/** `sheet` vem quando o código não tem análise da IA (history vazio): ficha com dados do Yahoo. */
export type StockDetail = { status: TradingStatus; market: MarketQuote[]; history: Analysis[]; bars: DailyBar[]; sheet?: StockSheet };
export type Swing = {
  status: TradingStatus;
  market: MarketQuote[];
  swing: { run: SwingRun; picks: SwingPick[] } | null;
  sparks: Record<string, number[]>;
  /** Cotação de agora por código (ausente em caches salvos antes desta versão). */
  live?: Record<string, LiveQuote>;
  /** Documentos à CVM dos últimos 3 dias das ações do swing. */
  docs?: CvmDocument[];
};

export type ChatTurn = { role: "user" | "assistant"; content: string };
/** Tela em que o usuário está (enviada junto com a pergunta ao assistente). */
export type ScreenContext = { tela: string; codigo?: string };
/** Memória do assistente: só fatos aprovados pelo usuário. */
export type MemoryType = "perfil" | "objetivo" | "preferencia" | "interesse";
export type MemoryProposal = { tipo: MemoryType; texto: string };
export type Memory = MemoryProposal & { id: number; criado_em: string };
export type TesouroData = { titles: TesouroTitle[]; rates: MacroRates };
export type MemoryState = { enabled: boolean; memories: Memory[]; limite: number };

export type AssistantReply = { reply: string; tools: { name: string; args: Record<string, unknown>; result: unknown }[] };

export type Portfolio = {
  open: PositionView[];
  closed: { code: string; realized: number; lastTradeAt: string | null }[];
  trades: Trade[];
  /** Fatos relevantes e comunicados à CVM das posições abertas (30 dias). */
  docs?: CvmDocument[];
  totals: { invested: number; marketValue: number | null; openResult: number | null; realized: number };
  /** Ausentes em servidor antigo (antes do caixa). */
  cash?: CashSummary & { patrimonio: number | null; resultadoTotal: number | null; lastCheck: CashCheck | null };
  moves?: CashMove[];
  /** Posições no ranking de dividendos (ausente em servidor antigo). */
  payers?: DividendPayer[];
  /** Última revisão de cada posição (ausente em servidor antigo). */
  reviews?: ReviewBadge[];
  marketOpen: boolean;
};
export type CashInput = { kind: "aporte" | "retirada" | "provento" | "taxa"; valor: number; moved_at: string; note?: string };
export type TradeInput = { code: string; side: "compra" | "venda"; qty: number; price: number; traded_at: string; note?: string };
export type PlanInput = { stop: number | null; alvo1: number | null; alvo2: number | null; prazo_pregoes: number };

/** Chamada com um token explícito (tarefa em segundo plano, fora da sessão em memória). */
export async function fetchPortfolioWithToken(token: string): Promise<Portfolio> {
  if (!BASE) throw new ApiError(0, "Configure EXPO_PUBLIC_API_URL.");
  const res = await fetch(`${BASE}/api/v1/portfolio`, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new ApiError(res.status, `Erro ${res.status}`);
  return (await res.json()) as Portfolio;
}

/**
 * Manda um erro de tela para o log do servidor (POST /api/v1/client-error).
 * Só mensagem, pilha e onde aconteceu; nunca conversa ou carteira. Falha em silêncio.
 */
export function reportClientError(error: unknown, where: string) {
  try {
    if (!BASE || !currentToken) return;
    const e = error instanceof Error ? error : new Error(String(error));
    void fetch(`${BASE}/api/v1/client-error`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${currentToken}` },
      body: JSON.stringify({ message: e.message.slice(0, 500), stack: (e.stack ?? "").slice(0, 2000), where, platform: "app" }),
    }).catch(() => {});
  } catch {
    /* nada */
  }
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }, false),
  me: () => request<{ user: User }>("/me"),
  marketToday: () => request<MarketToday>("/market-today", {}, false),
  dashboard: () => request<Dashboard>("/dashboard"),
  stock: (code: string) => request<StockDetail>(`/stocks/${encodeURIComponent(code)}`),
  tickers: () => request<{ tickers: Ticker[] }>("/tickers"),
  dividends: () => request<{ dividends: DividendsData; live?: Record<string, LiveQuote> }>("/dividends"),
  swing: (kind: SwingKind = "acoes") => request<Swing>(kind === "fiis" ? "/swing?tipo=fiis" : "/swing"),
  cvmDocs: (code: string) => request<{ docs: CvmDocument[] }>(`/cvm/documents?code=${encodeURIComponent(code)}&days=180`),
  company: (code: string) => request<{ profile: CompanyProfile }>(`/companies/${encodeURIComponent(code)}`),
  assistant: (messages: ChatTurn[], contexto?: ScreenContext) =>
    request<AssistantReply>("/assistant", { method: "POST", body: JSON.stringify({ messages, contexto }) }),
  tesouro: () => request<TesouroData>("/tesouro"),
  memories: () => request<MemoryState>("/assistant/memories"),
  addMemory: (p: MemoryProposal) => request<{ memory: Memory }>("/assistant/memories", { method: "POST", body: JSON.stringify(p) }),
  setMemoryEnabled: (enabled: boolean) =>
    request<{ enabled: boolean }>("/assistant/memories", { method: "PATCH", body: JSON.stringify({ enabled }) }),
  revokeMemory: (id: number) =>
    request<{ ok: true }>(`/assistant/memories/${id}/revoke`, { method: "POST", body: JSON.stringify({ motivo: "revogado pelo usuário" }) }),
  portfolio: () => request<Portfolio>("/portfolio"),
  addTrade: (t: TradeInput) => request<{ ok: true }>("/portfolio/trades", { method: "POST", body: JSON.stringify(t) }),
  revokeTrade: (id: number) => request<{ ok: true }>(`/portfolio/trades/${id}/revoke`, { method: "POST" }),
  addCash: (m: CashInput) => request<{ ok: true }>("/portfolio/cash", { method: "POST", body: JSON.stringify(m) }),
  revokeCash: (id: number) => request<{ ok: true }>(`/portfolio/cash/${id}/revoke`, { method: "POST" }),
  checkCash: (saldo: number, ajustar: boolean) =>
    request<{ ok: true; saldo_sistema: number; diferenca: number }>("/portfolio/cash/check", { method: "POST", body: JSON.stringify({ saldo, ajustar }) }),
  updatePlan: (code: string, p: PlanInput) =>
    request<{ ok: true }>(`/portfolio/plans/${encodeURIComponent(code)}`, { method: "PUT", body: JSON.stringify(p) }),
  /** Revisão da posição: a do dia (ou gera, com IA); `atualizar` revoga a do dia e gera outra. */
  positionReview: (code: string, atualizar = false) =>
    request<{ review: PositionReview }>(`/portfolio/reviews/${encodeURIComponent(code)}${atualizar ? "?atualizar=1" : ""}`, { method: "POST" }),
  refreshPlan: (code: string) => request<{ ok: true }>(`/portfolio/plans/${encodeURIComponent(code)}/refresh`, { method: "POST" }),
  /** Prazo vencido: prévia do plano renovado (não grava) e a gravação. */
  renewPreview: (code: string) => request<{ preview: RenewPreview }>(`/portfolio/plans/${encodeURIComponent(code)}/renew`),
  renewPlan: (code: string) => request<{ preview: RenewPreview }>(`/portfolio/plans/${encodeURIComponent(code)}/renew`, { method: "POST" }),
  rareEarths: () => request<RareEarthData>("/terras-raras"),
};
