import "server-only";
import { neon } from "@neondatabase/serverless";
import type {
  Analysis,
  CompanyProfile,
  DailyBar,
  MarketClose,
  MarketKey,
  MarketQuote,
  SwingKind,
  SwingPick,
  SwingRun,
} from "./types";

import type { CvmDocument } from "./cvm";
import type { DividendPick, DividendRun, DividendsData } from "./dividends";
import type { TesouroTitle } from "./tesouro";

export type * from "./types";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL não definida. Configure em web/.env.local ou na Vercel.");
}

export const sql = neon(url);

/** Última análise de cada ação. */
export async function getLatestAnalyses(): Promise<Analysis[]> {
  const rows = await sql`
    SELECT DISTINCT ON (code) *
    FROM analyses
    ORDER BY code, created_at DESC
  `;
  return (rows as Analysis[]).sort(
    (a, b) => (b.sentiment_score ?? -1) - (a.sentiment_score ?? -1),
  );
}

export async function getAnalysesForCode(code: string, limit = 30): Promise<Analysis[]> {
  const rows = await sql`
    SELECT * FROM analyses WHERE code = ${code}
    ORDER BY created_at DESC LIMIT ${limit}
  `;
  return rows as Analysis[];
}

export async function getDailyBars(code: string, limit = 60): Promise<DailyBar[]> {
  const rows = await sql`
    SELECT date::text AS date, close, pct_chg, ma5, ma10, ma20, volume
    FROM stock_daily WHERE code = ${code}
    ORDER BY date DESC LIMIT ${limit}
  `;
  return (rows as DailyBar[]).reverse();
}

export async function findUserByEmail(email: string) {
  const rows = await sql`
    SELECT id, email, name, password_hash FROM users WHERE email = ${email.toLowerCase()}
  `;
  return rows[0] as
    | { id: number; email: string; name: string | null; password_hash: string }
    | undefined;
}

/** Últimos N fechamentos por ação, para os minigráficos do painel. */
export async function getSparklines(days = 30): Promise<Record<string, number[]>> {
  const rows = (await sql`
    SELECT code, close FROM (
      SELECT code, date, close,
             row_number() OVER (PARTITION BY code ORDER BY date DESC) AS rn
      FROM stock_daily
    ) t
    WHERE rn <= ${days} AND close IS NOT NULL
    ORDER BY code, date
  `) as { code: string; close: number }[];
  const out: Record<string, number[]> = {};
  for (const r of rows) (out[r.code] ??= []).push(r.close);
  return out;
}

/** Última varredura do swing de ações ou, com kind "fiis", do swing de FIIs (b3/fii_swing.py). */
export async function getLatestSwing(kind: SwingKind = "acoes"): Promise<{ run: SwingRun; picks: SwingPick[] } | null> {
  let run: SwingRun | undefined;
  try {
    [run] = (
      kind === "fiis"
        ? await sql`SELECT * FROM fii_swing_runs ORDER BY created_at DESC LIMIT 1`
        : await sql`SELECT * FROM swing_runs ORDER BY created_at DESC LIMIT 1`
    ) as SwingRun[];
  } catch {
    return null; // tabela ainda não criada (screener nunca rodou)
  }
  if (!run) return null;
  const picks = (
    kind === "fiis"
      ? await sql`SELECT * FROM fii_swing_picks WHERE run_id = ${run.id} ORDER BY rank`
      : await sql`SELECT * FROM swing_picks WHERE run_id = ${run.id} ORDER BY rank`
  ) as SwingPick[];
  return { run, picks };
}

/** Última rodada de "Melhores para dividendos" (b3/dividends.py), com ações e FIIs. */
export async function getLatestDividends(): Promise<DividendsData> {
  let run: DividendRun | undefined;
  try {
    [run] = (await sql`SELECT * FROM dividend_runs ORDER BY created_at DESC LIMIT 1`) as DividendRun[];
  } catch {
    return null; // tabela ainda não criada (o script nunca rodou)
  }
  if (!run) return null;
  const picks = (await sql`SELECT * FROM dividend_picks WHERE run_id = ${run.id} ORDER BY kind, rank`) as DividendPick[];
  return { run, acoes: picks.filter((p) => p.kind === "acao"), fiis: picks.filter((p) => p.kind === "fii") };
}

/** Perfil da empresa para o modal "Sobre a empresa". Null se ainda não foi gerado. */
export async function getCompanyProfile(code: string): Promise<CompanyProfile | null> {
  try {
    const [row] = (await sql`SELECT * FROM company_profiles WHERE code = ${code}`) as CompanyProfile[];
    return row ?? null;
  } catch {
    return null; // tabela ainda não criada (o script nunca rodou)
  }
}

const MARKET_SYMBOLS: { key: MarketKey; symbol: string; label: string }[] = [
  { key: "ibov", symbol: "^BVSP", label: "Ibovespa" },
  { key: "usd", symbol: "BRL=X", label: "Dólar" },
  { key: "brent", symbol: "BZ=F", label: "Brent" },
];

/**
 * Indicadores de mercado (b3/market_snapshot.py): último fechamento, variação contra o
 * pregão anterior e os últimos N fechamentos. Vazio se a tabela ainda não existe.
 */
export async function getMarket(days = 30): Promise<MarketQuote[]> {
  let rows: { symbol: string; date: string; close: number; high: number | null; low: number | null }[];
  try {
    rows = (await sql`
      SELECT symbol, date::text AS date, close, high, low FROM (
        SELECT symbol, date, close, high, low,
               row_number() OVER (PARTITION BY symbol ORDER BY date DESC) AS rn
        FROM market_daily
        WHERE close IS NOT NULL
      ) t
      WHERE rn <= ${days}
      ORDER BY symbol, date
    `) as typeof rows;
  } catch {
    return []; // tabela ainda não criada (script de mercado nunca rodou)
  }
  const bySymbol = new Map<string, typeof rows>();
  for (const r of rows) bySymbol.set(r.symbol, [...(bySymbol.get(r.symbol) ?? []), r]);

  return MARKET_SYMBOLS.flatMap(({ key, symbol, label }) => {
    const s = bySymbol.get(symbol);
    if (!s?.length) return [];
    const last = s[s.length - 1];
    const prev = s.length > 1 ? s[s.length - 2].close : null;
    return [{
      key,
      label,
      date: last.date,
      close: last.close,
      changePct: prev ? ((last.close - prev) / prev) * 100 : null,
      high: last.high,
      low: last.low,
      series: s.map((r) => r.close),
    }];
  });
}

/** Último fechamento do mercado (b3/market_close.py). null sem tabela ou sem registro. */
export async function getMarketClose(): Promise<MarketClose | null> {
  try {
    const rows = (await sql`SELECT date::text AS date, texto, model, data FROM market_close ORDER BY date DESC LIMIT 1`) as MarketClose[];
    return rows[0] ?? null;
  } catch {
    return null; // tabela ainda não criada
  }
}

/**
 * Títulos do Tesouro Direto no último dia carregado (b3/tesouro_direto.py), com a
 * média de 30 dias e a média, mínima e máxima de 12 meses da taxa de compra.
 * Lista vazia sem tabela ou sem dados.
 */
export async function getTesouro(): Promise<TesouroTitle[]> {
  try {
    return (await sql`
      WITH last AS (SELECT max(data) AS d FROM tesouro_daily),
      stats AS (
        SELECT tipo, vencimento,
               avg(taxa_compra) FILTER (WHERE data > (SELECT d FROM last) - 30) AS media30,
               avg(taxa_compra) AS media12m, min(taxa_compra) AS min12m, max(taxa_compra) AS max12m
        FROM tesouro_daily
        WHERE data > (SELECT d FROM last) - 365
        GROUP BY tipo, vencimento
      )
      SELECT t.tipo, t.vencimento::text AS vencimento, t.data::text AS data,
             t.taxa_compra, t.taxa_venda, t.pu_compra, t.pu_venda,
             s.media30, s.media12m, s.min12m, s.max12m
      FROM tesouro_daily t
      JOIN stats s ON s.tipo = t.tipo AND s.vencimento = t.vencimento
      WHERE t.data = (SELECT d FROM last)
      ORDER BY t.tipo, t.vencimento
    `) as TesouroTitle[];
  } catch {
    return []; // tabela ainda não criada
  }
}

/**
 * Documentos da CVM (b3/cvm_documents.py) das ações pedidas, nos últimos `days` dias,
 * do mais novo para o mais antigo. Lista vazia sem tabela.
 */
export async function getCvmDocuments(codes: string[], days = 30, limit = 100): Promise<CvmDocument[]> {
  if (codes.length === 0) return [];
  let rows: CvmDocument[];
  try {
    rows = (await sql`
      SELECT DISTINCT ON (protocolo) protocolo, versao, codigos, empresa, categoria, assunto,
             data_entrega::text AS data_entrega, link, resumo
      FROM cvm_documents
      WHERE codigos && ${codes}::text[] AND data_entrega >= current_date - ${days}::int
      ORDER BY protocolo, versao DESC
    `) as CvmDocument[];
  } catch {
    return []; // tabela ainda não criada
  }
  return rows.sort((a, b) => b.data_entrega.localeCompare(a.data_entrega)).slice(0, limit);
}
