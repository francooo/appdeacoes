import "server-only";
import { getCvmDocuments, getLatestSwing, sql } from "./db";
import { macroRates } from "./market-data";
import { searchNews } from "./news";
import { position, prazoStart, tradingDaysBetween, type PortfolioPlan, type Trade, type TradeSide } from "./portfolio";
import { reviewWithAI } from "./position-review-ai";
import {
  aporteRows,
  maxDrawdownSince,
  reviewSignals,
  riskFloor,
  snapshotAt,
  type PositionReview,
  type ReviewBadge,
  type ReviewFundamentals,
  type ReviewPeriod,
  type ReviewThesis,
  type RiskLevel,
} from "./position-review";
import { getStockSheet, yahooHistory } from "./stock-sheet-server";
import type { SwingAI } from "./types";

/**
 * Revisão da posição (sob demanda). Dado pessoal: toda consulta filtra por user_id,
 * que vem sempre da sessão. Nada é apagado: "Atualizar" revoga a revisão do dia
 * (revoked_at) e grava outra.
 */

export class ReviewError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const todayBRT = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const r2 = (v: number) => Math.round(v * 100) / 100;

let schemaReady: Promise<void> | null = null;
function ensureSchema() {
  schemaReady ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS portfolio_reviews (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      code TEXT NOT NULL,
      review_date DATE NOT NULL,
      opened_at DATE NOT NULL,
      risk TEXT NOT NULL CHECK (risk IN ('baixo', 'moderado', 'alto')),
      risk_floor TEXT NOT NULL CHECK (risk_floor IN ('baixo', 'moderado', 'alto')),
      data JSONB NOT NULL,
      model TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      revoked_at TIMESTAMPTZ
    )`;
    await sql`CREATE INDEX IF NOT EXISTS ix_portfolio_reviews_user ON portfolio_reviews (user_id, code, review_date)`;
  })().catch((e) => {
    schemaReady = null;
    throw e;
  });
  return schemaReady;
}

type Row = Record<string, unknown>;

function fromRow(r: Row): PositionReview {
  const data = r.data as Omit<PositionReview, "id" | "code" | "reviewDate" | "createdAt" | "openedAt" | "risk" | "riskFloor" | "model">;
  return {
    ...data,
    id: Number(r.id),
    code: r.code as string,
    reviewDate: day(r.review_date),
    createdAt: new Date(r.created_at as string).toISOString(),
    openedAt: day(r.opened_at),
    risk: r.risk as RiskLevel,
    riskFloor: r.risk_floor as RiskLevel,
    model: (r.model as string | null) ?? null,
  };
}

/** Última revisão válida de cada código (etiqueta na Carteira). */
export async function getReviewBadges(userId: number): Promise<ReviewBadge[]> {
  try {
    const rows = await sql`
      SELECT DISTINCT ON (code) code, risk, review_date, data->'ai'->>'resumo' AS resumo
      FROM portfolio_reviews WHERE user_id = ${userId} AND revoked_at IS NULL
      ORDER BY code, review_date DESC, id DESC`;
    return rows.map((r) => ({
      code: r.code as string,
      risk: r.risk as RiskLevel,
      reviewDate: day(r.review_date),
      resumo: (r.resumo as string | null) ?? null,
    }));
  } catch {
    return []; // tabela ainda não criada (nenhuma revisão gerada)
  }
}

/** Última revisão válida da posição (de qualquer dia), ou null. */
export async function getLatestReview(userId: number, code: string): Promise<PositionReview | null> {
  await ensureSchema();
  const [row] = await sql`
    SELECT * FROM portfolio_reviews WHERE user_id = ${userId} AND code = ${code} AND revoked_at IS NULL
    ORDER BY review_date DESC, id DESC LIMIT 1`;
  return row ? fromRow(row) : null;
}

async function openPosition(userId: number, code: string) {
  const [trades, [planRow]] = await Promise.all([
    sql`SELECT * FROM portfolio_trades WHERE user_id = ${userId} AND code = ${code} ORDER BY traded_at, id`,
    sql`SELECT * FROM portfolio_plans WHERE user_id = ${userId} AND code = ${code}`,
  ]);
  const list: Trade[] = trades.map((r) => ({
    id: Number(r.id),
    code: r.code as string,
    side: r.side as TradeSide,
    qty: Number(r.qty),
    price: Number(r.price),
    traded_at: day(r.traded_at),
    note: (r.note as string | null) ?? null,
    revoked_at: r.revoked_at ? String(r.revoked_at) : null,
  }));
  const pos = position(code, list);
  const n = (v: unknown) => (v == null ? null : Number(v));
  const plan: PortfolioPlan | null = planRow
    ? {
        code,
        stop: n(planRow.stop),
        alvo1: n(planRow.alvo1),
        alvo2: n(planRow.alvo2),
        gatilho_reforco: n(planRow.gatilho_reforco),
        prazo_pregoes: Number(planRow.prazo_pregoes),
        origem: planRow.origem as PortfolioPlan["origem"],
        plano_de: planRow.plano_de ? day(planRow.plano_de) : null,
        prazo_desde: planRow.prazo_desde ? day(planRow.prazo_desde) : null,
      }
    : null;
  return { pos, plan };
}

/** Tese do swing usada no plano (ou a da rodada mais próxima antes da primeira compra) e a situação de hoje. */
async function thesisFor(code: string, plan: PortfolioPlan | null, openedAt: string): Promise<ReviewThesis | null> {
  const rows =
    plan?.origem === "swing" && plan.plano_de
      ? await sql`
          SELECT p.setup, p.score, p.ai, (p.metrics->>'date') AS d FROM swing_picks p
          WHERE p.code = ${code} AND p.metrics->>'date' = ${plan.plano_de}
          ORDER BY p.id DESC LIMIT 1`
      : await sql`
          SELECT p.setup, p.score, p.ai, r.created_at::date::text AS d FROM swing_picks p JOIN swing_runs r ON r.id = p.run_id
          WHERE p.code = ${code} AND r.created_at::date BETWEEN ${openedAt}::date - 7 AND ${openedAt}::date
          ORDER BY r.created_at DESC LIMIT 1`;
  const r = rows[0];
  if (!r) return null;
  const ai = (r.ai as SwingAI | null) ?? null;
  const now = await getLatestSwing().catch(() => null);
  const pick = now?.picks.find((p) => p.code === code);
  return {
    date: String(r.d ?? openedAt),
    setup: (r.setup as string | null) ?? null,
    score: r.score == null ? null : Number(r.score),
    tese: ai?.tese ?? null,
    gatilho: ai?.gatilho_entrada ?? null,
    riscos: ai?.riscos ?? [],
    nowScore: pick?.score ?? null,
    nowInRanking: Boolean(pick),
  };
}

/** Selic meta (% a.a.) vigente na data (BCB SGS 432); null se o BCB não responder. */
async function selicOn(date: string): Promise<number | null> {
  const br = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
  const end = new Date(`${date}T12:00:00Z`);
  const start = new Date(end.getTime() - 10 * 86400 * 1000);
  try {
    const res = await fetch(
      `https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados?formato=json&dataInicial=${br(start)}&dataFinal=${br(end)}`,
      { cache: "no-store", signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { valor?: string }[];
    const v = Number(String(rows.at(-1)?.valor ?? "").replace(",", "."));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/**
 * Gera (ou devolve a do dia) a revisão da posição. `force` revoga a do dia e gera outra.
 * Lança ReviewError(404) sem posição aberta e (502) sem cotação no Yahoo.
 */
export async function reviewPosition(userId: number, rawCode: string, force = false): Promise<PositionReview> {
  await ensureSchema();
  const code = rawCode.toUpperCase();
  const today = todayBRT();
  const { pos, plan } = await openPosition(userId, code);
  if (pos.qty <= 0 || !pos.openedAt || pos.avgPrice == null) throw new ReviewError(404, `Não há posição aberta em ${code}.`);

  const [current] = await sql`
    SELECT * FROM portfolio_reviews
    WHERE user_id = ${userId} AND code = ${code} AND review_date = ${today} AND revoked_at IS NULL
    ORDER BY id DESC LIMIT 1`;
  if (current && !force) return fromRow(current);

  const openedAt = pos.openedAt;
  const [hist, ibov, sheet, thesis, macro, selicThen, selicNow, prevRow] = await Promise.all([
    yahooHistory(`${code}.SA`),
    yahooHistory("^BVSP"),
    getStockSheet(code),
    thesisFor(code, plan, openedAt).catch(() => null),
    macroRates().catch(() => null),
    selicOn(openedAt),
    selicOn(today),
    sql`SELECT data, review_date FROM portfolio_reviews
        WHERE user_id = ${userId} AND code = ${code} AND revoked_at IS NULL AND review_date < ${today}
        ORDER BY review_date DESC, id DESC LIMIT 1`.then((r) => r[0] ?? null),
  ]);
  if (!hist) throw new ReviewError(502, "O Yahoo Finance não respondeu com a cotação agora. Tente de novo em alguns minutos.");

  const compra = snapshotAt(hist, ibov, openedAt);
  const hoje = snapshotAt(hist, ibov, today);
  if (!compra || !hoje) throw new ReviewError(502, "Sem histórico de preços suficiente para comparar.");
  const price = sheet?.price ?? hoje.price;
  const tradingDays = tradingDaysBetween(openedAt, today);

  const days = Math.max(1, Math.round((Date.parse(today) - Date.parse(openedAt)) / 86400000));
  const [docs, news] = await Promise.all([
    getCvmDocuments([code], days + 1, 20),
    searchNews(`${sheet?.name ?? code} ${code}`, Math.min(30, days + 1)),
  ]);
  const ibovThen = ibov ? ibov.close[Math.max(0, ibov.dates.findLastIndex((d) => d <= compra.date))] : null;
  const ibovNow = ibov?.close.at(-1) ?? null;
  const period: ReviewPeriod = {
    from: openedAt,
    to: today,
    stockChg: r2((price / compra.price - 1) * 100),
    ibovChg: ibovThen && ibovNow ? r2((ibovNow / ibovThen - 1) * 100) : null,
    cdiChg: macro?.cdi != null ? r2((Math.pow(1 + macro.cdi / 100, tradingDays / 252) - 1) * 100) : null,
    maxDrawdown: maxDrawdownSince(hist, openedAt),
    selicThen,
    selicNow,
    dividends: hist.dividends.filter((d) => d.date >= openedAt),
    docs: docs.map((d) => ({ data: d.data_entrega, categoria: d.categoria, assunto: d.assunto, link: d.link, resumo: d.resumo })),
    news: "noticias" in news && Array.isArray(news.noticias) ? news.noticias.slice(0, 5) : [],
  };

  const pStart = prazoStart(openedAt, plan) ?? openedAt;
  const prazoDays = tradingDaysBetween(pStart, today);
  const signals = reviewSignals({ compra, hoje, price, avgPrice: pos.avgPrice, plan, tradingDays, prazoDays, thesis });
  const floor = riskFloor(signals);
  const snapOf = (d: string) => snapshotAt(hist, ibov, d);
  const aportes = aporteRows(pos.buys, price, snapOf);
  const fundamentals: ReviewFundamentals | null = sheet?.info
    ? {
        date: today,
        pe: sheet.info.pe,
        pb: sheet.info.pb,
        roe: sheet.info.roe,
        netMargin: sheet.info.net_margin,
        debtToEquity: sheet.info.debt_to_equity,
        dy12: sheet.dy12,
        targetMean: sheet.info.target_mean,
      }
    : null;
  const prevFundamentals = ((prevRow?.data as PositionReview | undefined)?.fundamentals ?? null) as ReviewFundamentals | null;

  const result = await reviewWithAI(
    {
      codigo: code,
      nome: sheet?.name ?? null,
      hoje: today,
      preco_agora: price,
      preco_medio: r2(pos.avgPrice),
      quantidade: pos.qty,
      primeira_compra: openedAt,
      pregoes_na_posicao: tradingDays,
      plano: plan
        ? { stop: plan.stop, alvo1: plan.alvo1, alvo2: plan.alvo2, prazo_pregoes: plan.prazo_pregoes, origem: plan.origem, prazo_desde: pStart, pregoes_no_prazo: prazoDays }
        : null,
      foto_na_compra: compra,
      foto_hoje: hoje,
      aportes,
      periodo: period,
      tese_do_swing_na_compra: thesis,
      fundamentos_hoje: fundamentals,
      fundamentos_revisao_anterior: prevFundamentals,
      sinais_do_sistema: signals,
      risk_floor: floor,
    },
    floor,
  );
  const risk = result?.ai.risco ?? floor;

  const data = {
    price,
    avgPrice: r2(pos.avgPrice),
    compra,
    hoje,
    period,
    aportes,
    thesis,
    signals,
    fundamentals,
    prevFundamentals,
    ai: result?.ai ?? null,
  };
  if (current) await sql`UPDATE portfolio_reviews SET revoked_at = now() WHERE id = ${current.id} AND user_id = ${userId}`;
  const [row] = await sql`
    INSERT INTO portfolio_reviews (user_id, code, review_date, opened_at, risk, risk_floor, data, model)
    VALUES (${userId}, ${code}, ${today}, ${openedAt}, ${risk}, ${floor}, ${JSON.stringify(data)}::jsonb, ${result?.model ?? null})
    RETURNING *`;
  return fromRow(row);
}

/**
 * Reavaliação automática: gera a revisão do dia das posições com o prazo do plano
 * vencido que ainda não têm uma. Roda depois da resposta (after()), no máximo
 * `limit` por vez; erros de uma posição não param as outras.
 */
export async function autoReviewExpired(userId: number, codes: string[], have: ReviewBadge[], limit = 3): Promise<void> {
  const today = todayBRT();
  const todo = codes.filter((c) => !have.some((b) => b.code === c && b.reviewDate === today)).slice(0, limit);
  for (const code of todo) {
    try {
      await reviewPosition(userId, code, false);
    } catch (e) {
      console.error(`[revisao-auto] ${code}:`, e instanceof Error ? e.message : e);
    }
  }
}
