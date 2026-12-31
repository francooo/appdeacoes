import "server-only";
import { getCvmDocuments, getLatestDividends, getLatestSwing, sql } from "@/lib/db";
import type { DividendPayer } from "@/lib/dividends";
import type { CvmDocument } from "@/lib/cvm";
import { b3SymbolExists, getDailyCandles, getLiveQuotes } from "@/lib/live-quotes";
import { previous52w } from "@/lib/market-data";
import { getReviewBadges } from "@/lib/position-review-server";
import type { ReviewBadge } from "@/lib/position-review";
import { tradingStatus } from "@/lib/market";
import {
  cashDifference,
  cashSummary,
  CASH_KINDS,
  DEFAULT_PRAZO,
  position,
  sizeAction,
  prazoDue,
  swingPlan,
  viewPosition,
  volatilityPlan,
  type CashCheck,
  type CashKind,
  type CashMove,
  type CashSummary,
  type PortfolioPlan,
  type PositionView,
  type RenewPreview,
  type Trade,
  type TradeSide,
} from "@/lib/portfolio";
import { hasPlan, maxEntry, parseTrigger, triggerState } from "@/lib/swing";

/**
 * Carteira no banco. Dado financeiro pessoal: TODA consulta filtra por user_id,
 * que vem sempre da sessão (nunca do corpo da requisição). Nada é apagado:
 * anular um lançamento grava revoked_at.
 */

export class PortfolioError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const todayBRT = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const CODE_RE = /^[A-Z0-9]{4,7}$/;

let schemaReady: Promise<void> | null = null;
/** Cria as tabelas na primeira vez (mesmo DDL de db/schema.sql; idempotente). */
function ensureSchema() {
  schemaReady ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS portfolio_trades (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      code TEXT NOT NULL,
      side TEXT NOT NULL CHECK (side IN ('compra', 'venda')),
      qty INTEGER NOT NULL CHECK (qty > 0),
      price DOUBLE PRECISION NOT NULL CHECK (price > 0),
      traded_at DATE NOT NULL,
      note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      revoked_at TIMESTAMPTZ
    )`;
    await sql`CREATE INDEX IF NOT EXISTS ix_portfolio_trades_user ON portfolio_trades (user_id, code, traded_at)`;
    await sql`CREATE TABLE IF NOT EXISTS portfolio_plans (
      user_id INTEGER NOT NULL REFERENCES users(id),
      code TEXT NOT NULL,
      stop DOUBLE PRECISION,
      alvo1 DOUBLE PRECISION,
      alvo2 DOUBLE PRECISION,
      gatilho_reforco DOUBLE PRECISION,
      prazo_pregoes INTEGER NOT NULL DEFAULT 15,
      origem TEXT NOT NULL CHECK (origem IN ('swing', 'volatilidade', 'manual')),
      plano_de DATE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, code)
    )`;
    // Início do prazo depois de uma renovação (nulo = desde a 1ª compra do ciclo).
    await sql`ALTER TABLE portfolio_plans ADD COLUMN IF NOT EXISTS prazo_desde DATE`;
    await sql`CREATE TABLE IF NOT EXISTS portfolio_cash (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL CHECK (kind IN ('aporte', 'retirada', 'provento', 'taxa', 'ajuste')),
      valor DOUBLE PRECISION NOT NULL CHECK (valor <> 0),
      moved_at DATE NOT NULL,
      note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      revoked_at TIMESTAMPTZ
    )`;
    await sql`CREATE INDEX IF NOT EXISTS ix_portfolio_cash_user ON portfolio_cash (user_id, moved_at)`;
    await sql`CREATE TABLE IF NOT EXISTS portfolio_cash_checks (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      saldo_corretora DOUBLE PRECISION NOT NULL,
      saldo_sistema DOUBLE PRECISION NOT NULL,
      diferenca DOUBLE PRECISION NOT NULL
    )`;
    await sql`CREATE INDEX IF NOT EXISTS ix_portfolio_cash_checks_user ON portfolio_cash_checks (user_id, checked_at)`;
  })().catch((e) => {
    schemaReady = null;
    throw e;
  });
  return schemaReady;
}

const num = (v: unknown) => (v == null ? null : Number(v));
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

async function listTrades(userId: number, code?: string): Promise<Trade[]> {
  await ensureSchema();
  const rows = code
    ? await sql`SELECT * FROM portfolio_trades WHERE user_id = ${userId} AND code = ${code} ORDER BY traded_at, id`
    : await sql`SELECT * FROM portfolio_trades WHERE user_id = ${userId} ORDER BY traded_at, id`;
  return rows.map((r) => ({
    id: Number(r.id),
    code: r.code as string,
    side: r.side as TradeSide,
    qty: Number(r.qty),
    price: Number(r.price),
    traded_at: day(r.traded_at),
    note: (r.note as string | null) ?? null,
    revoked_at: r.revoked_at ? new Date(r.revoked_at as string).toISOString() : null,
  }));
}

async function listPlans(userId: number): Promise<Record<string, PortfolioPlan>> {
  await ensureSchema();
  const rows = await sql`SELECT * FROM portfolio_plans WHERE user_id = ${userId}`;
  const out: Record<string, PortfolioPlan> = {};
  for (const r of rows) {
    out[r.code as string] = {
      code: r.code as string,
      stop: num(r.stop),
      alvo1: num(r.alvo1),
      alvo2: num(r.alvo2),
      gatilho_reforco: num(r.gatilho_reforco),
      prazo_pregoes: Number(r.prazo_pregoes),
      origem: r.origem as PortfolioPlan["origem"],
      plano_de: r.plano_de ? day(r.plano_de) : null,
      prazo_desde: r.prazo_desde ? day(r.prazo_desde) : null,
      updated_at: new Date(r.updated_at as string).toISOString(),
    };
  }
  return out;
}

async function savePlan(userId: number, p: PortfolioPlan) {
  await sql`INSERT INTO portfolio_plans (user_id, code, stop, alvo1, alvo2, gatilho_reforco, prazo_pregoes, origem, plano_de, prazo_desde, updated_at)
            VALUES (${userId}, ${p.code}, ${p.stop}, ${p.alvo1}, ${p.alvo2}, ${p.gatilho_reforco}, ${p.prazo_pregoes}, ${p.origem}, ${p.plano_de}, ${p.prazo_desde ?? null}, now())
            ON CONFLICT (user_id, code) DO UPDATE SET
              stop = EXCLUDED.stop, alvo1 = EXCLUDED.alvo1, alvo2 = EXCLUDED.alvo2,
              gatilho_reforco = EXCLUDED.gatilho_reforco, prazo_pregoes = EXCLUDED.prazo_pregoes,
              origem = EXCLUDED.origem, plano_de = EXCLUDED.plano_de, prazo_desde = EXCLUDED.prazo_desde, updated_at = now()`;
}

/** Plano sugerido: o do swing do dia, se a ação estiver nele; senão pela volatilidade. */
export async function suggestPlan(code: string, refPrice: number): Promise<PortfolioPlan | null> {
  // FII (XXXX11) usa o swing de FIIs; ações, o swing de ações. Units (ex.: TAEE11) não
  // estão no swing de FIIs, então caem no de ações ou na volatilidade, como antes.
  const fii = /^[A-Z]{4}11$/.test(code) ? await getLatestSwing("fiis") : null;
  const swing = fii?.picks.some((p) => p.code === code) ? fii : await getLatestSwing();
  const pick = swing?.picks.find((p) => p.code === code);
  if (pick && hasPlan(pick)) {
    const plan = swingPlan(code, pick, parseTrigger(pick.ai)?.price ?? null);
    if (plan) return plan;
  }
  return volatilityPlan(code, refPrice, await getDailyCandles(code), todayBRT());
}

// ----------------------------------------------------------------------------- escrita

export type TradeInput = { code: string; side: TradeSide; qty: number; price: number; traded_at: string; note?: string | null };

export function parseTradeInput(raw: Record<string, unknown>): TradeInput {
  const code = String(raw.code ?? "").trim().toUpperCase().replace(/\.SA$/, "");
  const side = raw.side === "venda" ? "venda" : raw.side === "compra" ? "compra" : null;
  const qty = Number(raw.qty);
  const price = Number(String(raw.price ?? "").replace(",", "."));
  const traded_at = String(raw.traded_at ?? "").slice(0, 10);
  const note = raw.note == null ? null : String(raw.note).trim().slice(0, 300) || null;
  if (!CODE_RE.test(code)) throw new PortfolioError(400, "Código da ação inválido (ex.: PETR4).");
  if (!side) throw new PortfolioError(400, "Informe se é compra ou venda.");
  if (!Number.isInteger(qty) || qty <= 0 || qty > 10_000_000) throw new PortfolioError(400, "Quantidade deve ser um número inteiro maior que zero.");
  if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) throw new PortfolioError(400, "Preço deve ser maior que zero.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(traded_at) || Number.isNaN(Date.parse(traded_at))) throw new PortfolioError(400, "Data inválida.");
  if (traded_at > todayBRT()) throw new PortfolioError(400, "A data não pode ser no futuro.");
  return { code, side, qty, price, traded_at, note };
}

/** Lança uma compra ou venda. Na primeira compra do ciclo, cria o plano sugerido. */
export async function addTrade(userId: number, input: TradeInput) {
  const existing = await listTrades(userId, input.code);
  // Código novo na carteira: confere se existe na B3, para um erro de digitação
  // (SLEC3 no lugar de SLCE3) não virar uma posição separada e sem cotação.
  if (existing.length === 0 && (await b3SymbolExists(input.code)) === false) {
    throw new PortfolioError(400, `Não encontrei a ação ${input.code} na B3. Confira o código (ex.: PETR4).`);
  }
  const before = position(input.code, existing);
  const candidate: Trade = { id: Number.MAX_SAFE_INTEGER, ...input, note: input.note ?? null, revoked_at: null };
  try {
    position(input.code, [...existing, candidate]); // valida a sequência (venda maior que a posição)
  } catch (e) {
    throw new PortfolioError(400, e instanceof Error ? e.message : "Operação inválida.");
  }
  await sql`INSERT INTO portfolio_trades (user_id, code, side, qty, price, traded_at, note)
            VALUES (${userId}, ${input.code}, ${input.side}, ${input.qty}, ${input.price}, ${input.traded_at}, ${input.note ?? null})`;
  if (input.side === "compra" && before.qty === 0) {
    const plans = await listPlans(userId);
    // Ciclo novo: substitui um plano antigo que não seja manual.
    if (!plans[input.code] || plans[input.code].origem !== "manual") {
      const plan = await suggestPlan(input.code, input.price);
      if (plan) await savePlan(userId, plan);
    }
  }
}

/** Anula um lançamento (grava revoked_at). Recusa se deixar uma venda maior que a posição. */
export async function revokeTrade(userId: number, id: number) {
  const trades = await listTrades(userId);
  const t = trades.find((x) => x.id === id);
  if (!t) throw new PortfolioError(404, "Lançamento não encontrado.");
  if (t.revoked_at) throw new PortfolioError(400, "Lançamento já anulado.");
  try {
    position(t.code, trades.map((x) => (x.id === id ? { ...x, revoked_at: "agora" } : x)));
  } catch {
    throw new PortfolioError(400, "Não dá para anular: uma venda posterior ficaria maior que a posição. Anule a venda antes.");
  }
  await sql`UPDATE portfolio_trades SET revoked_at = now() WHERE id = ${id} AND user_id = ${userId} AND revoked_at IS NULL`;
}

// ── Caixa na corretora ──────────────────────────────────────────────────────

async function listCash(userId: number): Promise<CashMove[]> {
  await ensureSchema();
  const rows = await sql`SELECT * FROM portfolio_cash WHERE user_id = ${userId} ORDER BY moved_at, id`;
  return rows.map((r) => ({
    id: Number(r.id),
    kind: r.kind as CashKind,
    valor: Number(r.valor),
    moved_at: day(r.moved_at),
    note: (r.note as string | null) ?? null,
    revoked_at: r.revoked_at ? new Date(r.revoked_at as string).toISOString() : null,
  }));
}

async function lastCashCheck(userId: number): Promise<CashCheck | null> {
  await ensureSchema();
  const rows = await sql`SELECT * FROM portfolio_cash_checks WHERE user_id = ${userId} ORDER BY checked_at DESC, id DESC LIMIT 1`;
  const r = rows[0];
  if (!r) return null;
  return {
    checked_at: new Date(r.checked_at as string).toISOString(),
    saldo_corretora: Number(r.saldo_corretora),
    saldo_sistema: Number(r.saldo_sistema),
    diferenca: Number(r.diferenca),
  };
}

/** Movimentos que a pessoa lança à mão (o ajuste só nasce na conferência). */
const MANUAL_KINDS = CASH_KINDS.filter((k) => k !== "ajuste");
const MAX_VALOR = 100_000_000;
const money = (v: unknown) => Number(String(v ?? "").replace(",", "."));

export type CashInput = { kind: CashKind; valor: number; moved_at: string; note?: string | null };

export function parseCashInput(raw: Record<string, unknown>): CashInput {
  const kind = MANUAL_KINDS.find((k) => k === raw.kind);
  const valor = money(raw.valor);
  const moved_at = String(raw.moved_at ?? "").slice(0, 10);
  const note = raw.note == null ? null : String(raw.note).trim().slice(0, 300) || null;
  if (!kind) throw new PortfolioError(400, "Escolha o tipo: aporte, retirada, proventos ou taxas.");
  if (!Number.isFinite(valor) || valor <= 0 || valor > MAX_VALOR) throw new PortfolioError(400, "Valor deve ser maior que zero.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(moved_at) || Number.isNaN(Date.parse(moved_at))) throw new PortfolioError(400, "Data inválida.");
  if (moved_at > todayBRT()) throw new PortfolioError(400, "A data não pode ser no futuro.");
  return { kind, valor: Math.round(valor * 100) / 100, moved_at, note };
}

/** Lança aporte, retirada, proventos ou taxas. Retirada maior que o caixa é recusada. */
export async function addCashMove(userId: number, input: CashInput) {
  if (input.kind === "retirada") {
    const [trades, moves] = await Promise.all([listTrades(userId), listCash(userId)]);
    const { saldo } = cashSummary(trades, moves);
    if (input.valor > saldo + 0.005) {
      throw new PortfolioError(400, `A retirada é maior que o caixa do sistema (R$ ${saldo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}). Lance antes os aportes ou vendas que faltam.`);
    }
  }
  await sql`INSERT INTO portfolio_cash (user_id, kind, valor, moved_at, note)
            VALUES (${userId}, ${input.kind}, ${input.valor}, ${input.moved_at}, ${input.note ?? null})`;
}

/** Anula um movimento de caixa (grava revoked_at; fica no histórico). */
export async function revokeCashMove(userId: number, id: number) {
  await ensureSchema();
  const rows = await sql`UPDATE portfolio_cash SET revoked_at = now()
                         WHERE id = ${id} AND user_id = ${userId} AND revoked_at IS NULL RETURNING id`;
  if (rows.length === 0) throw new PortfolioError(404, "Movimento não encontrado ou já anulado.");
}

export function parseCashCheck(raw: Record<string, unknown>): { saldo: number; ajustar: boolean } {
  const saldo = money(raw.saldo);
  if (!Number.isFinite(saldo) || saldo < 0 || saldo > MAX_VALOR) throw new PortfolioError(400, "Informe o saldo disponível da corretora.");
  const ajustar = raw.ajustar === true || raw.ajustar === "true" || raw.ajustar === "1";
  return { saldo: Math.round(saldo * 100) / 100, ajustar };
}

/**
 * Registra a conferência com o saldo da corretora. Com `ajustar`, a diferença
 * vira um movimento de ajuste, e o caixa do sistema passa a bater.
 */
export async function checkCash(userId: number, saldoCorretora: number, ajustar: boolean) {
  const [trades, moves] = await Promise.all([listTrades(userId), listCash(userId)]);
  const sistema = cashSummary(trades, moves).saldo;
  const diferenca = cashDifference(sistema, saldoCorretora);
  await sql`INSERT INTO portfolio_cash_checks (user_id, saldo_corretora, saldo_sistema, diferenca)
            VALUES (${userId}, ${saldoCorretora}, ${sistema}, ${diferenca})`;
  if (ajustar && diferenca !== 0) {
    const hoje = todayBRT();
    const note = `Conferência com a corretora em ${hoje.slice(8, 10)}/${hoje.slice(5, 7)}`;
    await sql`INSERT INTO portfolio_cash (user_id, kind, valor, moved_at, note)
              VALUES (${userId}, 'ajuste', ${diferenca}, ${hoje}, ${note})`;
  }
  return { saldo_sistema: sistema, diferenca };
}

export type PlanInput = { stop: number | null; alvo1: number | null; alvo2: number | null; prazo_pregoes: number };

export function parsePlanInput(raw: Record<string, unknown>): PlanInput {
  const n = (v: unknown) => (v == null || v === "" ? null : Number(String(v).replace(",", ".")));
  const stop = n(raw.stop);
  const alvo1 = n(raw.alvo1);
  const alvo2 = n(raw.alvo2);
  const prazo = raw.prazo_pregoes == null || raw.prazo_pregoes === "" ? DEFAULT_PRAZO : Number(raw.prazo_pregoes);
  for (const [k, v] of [["Stop", stop], ["Alvo 1", alvo1], ["Alvo 2", alvo2]] as const) {
    if (v != null && (!Number.isFinite(v) || v <= 0)) throw new PortfolioError(400, `${k} deve ser maior que zero.`);
  }
  if (stop != null && alvo1 != null && stop >= alvo1) throw new PortfolioError(400, "O stop precisa ficar abaixo do alvo 1.");
  if (alvo1 != null && alvo2 != null && alvo2 <= alvo1) throw new PortfolioError(400, "O alvo 2 precisa ficar acima do alvo 1.");
  if (!Number.isInteger(prazo) || prazo < 1 || prazo > 250) throw new PortfolioError(400, "Prazo deve ser de 1 a 250 pregões.");
  return { stop, alvo1, alvo2, prazo_pregoes: prazo };
}

export async function updatePlan(userId: number, code: string, input: PlanInput) {
  const plans = await listPlans(userId);
  const current = plans[code];
  if (!current && position(code, await listTrades(userId, code)).qty === 0) {
    throw new PortfolioError(404, "Você não tem essa ação em carteira.");
  }
  await savePlan(userId, {
    code,
    ...input,
    gatilho_reforco: current?.gatilho_reforco ?? null,
    origem: "manual",
    plano_de: todayBRT(),
    // Editar não reinicia o prazo: continua contando de onde estava.
    prazo_desde: current?.prazo_desde ?? null,
  });
}

export async function refreshPlan(userId: number, code: string) {
  const pos = position(code, await listTrades(userId, code));
  if (pos.qty === 0 || pos.avgPrice == null) throw new PortfolioError(404, "Você não tem essa ação em carteira.");
  const plan = await suggestPlan(code, pos.avgPrice);
  if (!plan) throw new PortfolioError(503, "Não foi possível calcular o plano agora (sem dados de preço).");
  await savePlan(userId, { ...plan, prazo_desde: todayBRT() });
}


/**
 * Plano renovado para uma posição com o prazo vencido: faixas novas a partir do
 * preço de hoje (swing de hoje ou volatilidade) e prazo recomeçando hoje. Plano
 * manual mantém as distâncias em % sobre o preço médio e só reinicia o prazo.
 */
export async function previewRenewPlan(userId: number, code: string): Promise<RenewPreview> {
  const [trades, plans] = await Promise.all([listTrades(userId, code), listPlans(userId)]);
  const pos = position(code, trades);
  if (pos.qty === 0 || pos.avgPrice == null) throw new PortfolioError(404, "Você não tem essa ação em carteira.");
  const quote = (await getLiveQuotes([code]))[code];
  if (!quote?.price) throw new PortfolioError(503, "Sem cotação agora para calcular o plano novo. Tente de novo em alguns minutos.");
  const price = quote.price;
  const today = todayBRT();
  const current = plans[code] ?? null;
  const r2 = (v: number) => Math.round(v * 100) / 100;

  let plan: PortfolioPlan | null = null;
  let base: RenewPreview["base"];
  let note: string;
  if (current?.origem === "manual" && current.stop != null && current.alvo1 != null) {
    const avg = pos.avgPrice;
    const rel = (v: number | null) => (v == null ? null : r2(price * (v / avg)));
    plan = {
      ...current,
      stop: rel(current.stop),
      alvo1: rel(current.alvo1),
      alvo2: rel(current.alvo2),
      plano_de: today,
      prazo_desde: today,
    };
    base = "manual";
    note = "Seu plano é manual: as faixas mantêm a mesma distância em % que tinham do preço médio, agora a partir do preço de hoje, e o prazo recomeça.";
  } else {
    const s = await suggestPlan(code, price);
    if (s) {
      plan = { ...s, prazo_pregoes: current?.prazo_pregoes ?? s.prazo_pregoes, prazo_desde: today };
      base = s.origem === "swing" ? "swing" : "volatilidade";
      note =
        base === "swing"
          ? "A ação está no swing de hoje: as faixas novas são as do plano do swing, e o prazo recomeça."
          : "Faixas novas pela volatilidade (stop pela oscilação dos últimos dias, alvos de 2× e 3× o risco), a partir do preço de hoje; o prazo recomeça.";
    } else {
      base = "volatilidade";
      note = "";
    }
  }
  if (!plan || plan.stop == null || plan.alvo1 == null) {
    throw new PortfolioError(503, "Não foi possível calcular o plano novo agora (sem dados de preço).");
  }
  if (plan.stop >= price) {
    throw new PortfolioError(400, `O stop novo (R$ ${plan.stop.toFixed(2).replace(".", ",")}) ficaria acima do preço de hoje: renovar não faz sentido. Avalie encerrar.`);
  }
  return { code, price, plan, due: prazoDue(today, plan.prazo_pregoes), base, note };
}

/** Grava o plano renovado (o mesmo da prévia, recalculado agora). */
export async function renewPlan(userId: number, code: string): Promise<RenewPreview> {
  const preview = await previewRenewPlan(userId, code);
  await savePlan(userId, preview.plan);
  return preview;
}

// ----------------------------------------------------------------------------- leitura

export type Portfolio = {
  open: PositionView[];
  closed: { code: string; realized: number; lastTradeAt: string | null }[];
  trades: Trade[];
  /** Fatos relevantes e comunicados à CVM das posições abertas (30 dias). */
  docs: CvmDocument[];
  totals: { invested: number; marketValue: number | null; openResult: number | null; realized: number };
  /** Caixa calculado; patrimônio e resultado total só com cotação de todas as posições. */
  cash: CashSummary & { patrimonio: number | null; resultadoTotal: number | null; lastCheck: CashCheck | null };
  /** Movimentos de caixa, inclusive anulados (histórico). */
  moves: CashMove[];
  /** Posições abertas que estão no ranking de dividendos (etiqueta "Boa pagadora"). */
  payers: DividendPayer[];
  /** Última revisão da posição de cada código aberto (etiqueta de risco). */
  reviews: ReviewBadge[];
  marketOpen: boolean;
};

export async function getPortfolio(userId: number): Promise<Portfolio> {
  const [trades, plans, swing, moves, lastCheck] = await Promise.all([
    listTrades(userId),
    listPlans(userId),
    getLatestSwing(),
    listCash(userId),
    lastCashCheck(userId),
  ]);
  const codes = [...new Set(trades.map((t) => t.code))];
  const positions = codes.map((c) => position(c, trades));
  const openCodes = positions.filter((p) => p.qty > 0).map((p) => p.code);
  const [quotes, prev52, docs, dividends, reviews] = await Promise.all([
    openCodes.length ? getLiveQuotes(openCodes) : Promise.resolve({} as Awaited<ReturnType<typeof getLiveQuotes>>),
    Promise.all(openCodes.map((c) => previous52w(c))).then((r) => Object.fromEntries(openCodes.map((c, i) => [c, r[i]]))),
    getCvmDocuments(openCodes, 30),
    getLatestDividends().catch(() => null),
    getReviewBadges(userId),
  ]);
  const payers: DividendPayer[] = dividends
    ? [...dividends.acoes, ...dividends.fiis]
        .filter((d) => openCodes.includes(d.code))
        .map((d) => ({ code: d.code, kind: d.kind, rank: d.rank, score: d.score, dy12: d.dy12, teto: d.teto }))
    : [];
  const status = tradingStatus();
  const today = todayBRT();

  const open = positions
    .filter((p) => p.qty > 0)
    .map((p) => {
      const q = quotes[p.code];
      const pick = swing?.picks.find((x) => x.code === p.code);
      let reinforce = false;
      if (pick && q && hasPlan(pick)) {
        const tg = triggerState(pick, q, (pick.metrics as { date?: string } | null)?.date ?? null, status.open);
        const limit = maxEntry(pick.stop, pick.target);
        reinforce = tg?.key === "momento" && limit != null && q.price <= limit;
      }
      return viewPosition(p, plans[p.code] ?? null, q ? { price: q.price, time: q.time } : null, { today, reinforce, prev52: prev52[p.code] });
    })
    .sort((a, b) => a.code.localeCompare(b.code));

  const closed = positions
    .filter((p) => p.qty === 0 && p.realized !== 0)
    .map((p) => ({ code: p.code, realized: p.realized, lastTradeAt: p.lastTradeAt }));

  const invested = open.reduce((s, p) => s + p.invested, 0);
  const allPriced = open.every((p) => p.marketValue != null);
  const marketValue = allPriced ? open.reduce((s, p) => s + (p.marketValue ?? 0), 0) : null;
  const cash = cashSummary(trades, moves);
  const patrimonio = cash.started && marketValue != null ? cash.saldo + marketValue : null;
  const sizingCtx = { capital: patrimonio, cash: cash.started ? cash.saldo : null };
  return {
    open: open.map((v) => ({ ...v, sizing: sizeAction(v, sizingCtx) })),
    closed,
    trades,
    docs,
    totals: {
      invested,
      marketValue,
      openResult: marketValue != null ? marketValue - invested : null,
      realized: positions.reduce((s, p) => s + p.realized, 0),
    },
    cash: { ...cash, patrimonio, resultadoTotal: patrimonio != null ? patrimonio - cash.aportado : null, lastCheck },
    moves: [...moves].reverse(),
    payers,
    reviews: reviews.filter((r) => openCodes.includes(r.code)),
    marketOpen: status.open,
  };
}
