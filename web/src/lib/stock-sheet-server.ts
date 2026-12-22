import "server-only";
import { getCompanyProfile } from "./db";
import type { SheetDividend, StockSheet } from "./stock-sheet";
import { asB3Code } from "./ticker-search";
import { findTicker } from "./tickers";
import type { CompanyInfo, DailyBar } from "./types";

/**
 * Coleta da ficha (Yahoo Finance, sem chave; ~15 min de atraso):
 * - gráfico público de 1 ano com proventos → preço, variações, liquidez, DY e pregões;
 * - quoteSummary (precisa de cookie + crumb) → fundamentos e perfil.
 * Falha nos fundamentos não derruba a ficha; sem cotação, a ficha não existe (404).
 * Cache em memória de 10 minutos por código.
 */

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; value: StockSheet | null }>();

type Num = number | null;
const num = (v: unknown): Num => (typeof v === "number" && Number.isFinite(v) ? v : null);
const raw = (v: unknown): Num => num((v as { raw?: unknown } | null | undefined)?.raw ?? v);
const r2 = (v: Num) => (v == null ? null : Math.round(v * 100) / 100);
const pct = (v: Num) => (v == null ? null : r2(v * 100));
const change = (a: Num, b: Num) => (a != null && b != null && b !== 0 ? r2((a / b - 1) * 100) : null);

// ---------------------------------------------------------------- gráfico
type ChartResult = {
  meta?: {
    currency?: string;
    shortName?: string;
    longName?: string;
    regularMarketPrice?: number;
    regularMarketTime?: number;
    regularMarketDayHigh?: number;
    regularMarketDayLow?: number;
    regularMarketVolume?: number;
    fiftyTwoWeekHigh?: number;
    fiftyTwoWeekLow?: number;
  };
  timestamp?: number[];
  indicators?: { quote?: { close?: Num[]; volume?: Num[]; high?: Num[]; low?: Num[] }[] };
  events?: { dividends?: Record<string, { amount?: number; date?: number }> };
};

/** Pregões válidos (fechamento não nulo) de 2 anos, com máxima, mínima, volume e proventos. */
export type YahooHistory = {
  dates: string[];
  close: number[];
  high: Num[];
  low: Num[];
  volume: Num[];
  dividends: SheetDividend[];
};

/** Histórico de 2 anos de um símbolo do Yahoo (ex.: "SLCE3.SA", "^BVSP"); null sem dados. */
export async function yahooHistory(symbol: string): Promise<YahooHistory | null> {
  const ch = await chart(symbol);
  const q = ch?.indicators?.quote?.[0];
  const ts = ch?.timestamp ?? [];
  if (!q?.close || !ts.length) return null;
  const h: YahooHistory = { dates: [], close: [], high: [], low: [], volume: [], dividends: [] };
  ts.forEach((t, i) => {
    const c = num(q.close?.[i]);
    if (c == null) return;
    h.dates.push(new Date(t * 1000).toISOString().slice(0, 10));
    h.close.push(c);
    h.high.push(num(q.high?.[i]));
    h.low.push(num(q.low?.[i]));
    h.volume.push(num(q.volume?.[i]));
  });
  h.dividends = Object.values(ch?.events?.dividends ?? {})
    .filter((d) => num(d.amount) != null && d.date)
    .map((d) => ({ date: new Date((d.date as number) * 1000).toISOString().slice(0, 10), value: r2(d.amount as number) as number }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return h.close.length ? h : null;
}

async function chart(symbol: string): Promise<ChartResult | null> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=2y&events=div`,
      { headers: { "User-Agent": UA }, cache: "no-store", signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { chart?: { result?: ChartResult[] } };
    return data.chart?.result?.[0] ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- quoteSummary
let session: { cookie: string; crumb: string; at: number } | null = null;

async function yahooSession(force = false) {
  if (!force && session && Date.now() - session.at < 6 * 60 * 60 * 1000) return session;
  const first = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(8000) });
  const cookie = first.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  if (!cookie) return null;
  const res = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", {
    headers: { "User-Agent": UA, Cookie: cookie },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const crumb = res.ok ? (await res.text()).trim() : "";
  if (!crumb || crumb.includes("<")) return null;
  session = { cookie, crumb, at: Date.now() };
  return session;
}

type Summary = Record<string, Record<string, unknown> | undefined>;

async function quoteSummary(symbol: string): Promise<Summary | null> {
  const modules = "summaryDetail,defaultKeyStatistics,financialData,assetProfile,price";
  for (const force of [false, true]) {
    try {
      const s = await yahooSession(force);
      if (!s) return null;
      const res = await fetch(
        `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=${modules}&crumb=${encodeURIComponent(s.crumb)}`,
        { headers: { "User-Agent": UA, Cookie: s.cookie }, cache: "no-store", signal: AbortSignal.timeout(8000) },
      );
      if (res.status === 401 || res.status === 403) continue; // crumb vencido: renova uma vez
      if (!res.ok) return null;
      const data = (await res.json()) as { quoteSummary?: { result?: Summary[] } };
      return data.quoteSummary?.result?.[0] ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

// ---------------------------------------------------------------- montagem
function buildBars(dates: string[], closes: number[], volumes: Num[]): DailyBar[] {
  const ma = (i: number, n: number) => (i + 1 >= n ? r2(closes.slice(i + 1 - n, i + 1).reduce((a, b) => a + b, 0) / n) : null);
  return closes.map((close, i) => ({
    date: dates[i],
    close: r2(close),
    pct_chg: i ? change(close, closes[i - 1]) : null,
    ma5: ma(i, 5),
    ma10: ma(i, 10),
    ma20: ma(i, 20),
    volume: volumes[i],
  }));
}

function buildInfo(s: Summary, name: string | null, dy12: Num): CompanyInfo | null {
  const sd = s.summaryDetail ?? {};
  const ks = s.defaultKeyStatistics ?? {};
  const fd = s.financialData ?? {};
  const ap = s.assetProfile ?? {};
  const pr = s.price ?? {};
  const dte = raw(fd.debtToEquity);
  const info: CompanyInfo = {
    name: (typeof pr.longName === "string" && pr.longName) || name || "",
    sector: typeof ap.sector === "string" ? ap.sector : null,
    industry: typeof ap.industry === "string" ? ap.industry : null,
    description: typeof ap.longBusinessSummary === "string" ? ap.longBusinessSummary.trim() || null : null,
    website: typeof ap.website === "string" ? ap.website : null,
    employees: num(ap.fullTimeEmployees),
    city: typeof ap.city === "string" ? ap.city : null,
    state: typeof ap.state === "string" ? ap.state : null,
    market_cap: raw(sd.marketCap) ?? raw(pr.marketCap),
    pe: r2(raw(sd.trailingPE)),
    pb: r2(raw(ks.priceToBook)),
    roe: pct(raw(fd.returnOnEquity)),
    net_margin: pct(raw(fd.profitMargins)),
    dividend_yield: dy12,
    debt_to_equity: dte == null ? null : r2(dte / 100), // Yahoo: em %; aqui em vezes
    revenue_growth: pct(raw(fd.revenueGrowth)),
    recommendation: typeof fd.recommendationKey === "string" && fd.recommendationKey !== "none" ? fd.recommendationKey : null,
    analysts: num(raw(fd.numberOfAnalystOpinions)),
    target_mean: r2(raw(fd.targetMeanPrice)),
    currency: typeof pr.currency === "string" ? pr.currency : "BRL",
  };
  const has = [info.market_cap, info.pe, info.pb, info.roe, info.net_margin, info.debt_to_equity].some((v) => v != null) || info.description;
  return has ? info : null;
}

async function load(code: string): Promise<StockSheet | null> {
  const symbol = `${code}.SA`;
  const [ch, qs, profile] = await Promise.all([chart(symbol), quoteSummary(symbol), getCompanyProfile(code)]);
  const meta = ch?.meta;
  const q = ch?.indicators?.quote?.[0];
  const ts = ch?.timestamp ?? [];
  if (!ch || !meta || !q?.close || ts.length === 0) return null;

  // pregões válidos (o Yahoo às vezes devolve null no dia sem negócio)
  const dates: string[] = [];
  const closes: number[] = [];
  const volumes: Num[] = [];
  ts.forEach((t, i) => {
    const c = num(q.close?.[i]);
    if (c == null) return;
    dates.push(new Date(t * 1000).toISOString().slice(0, 10));
    closes.push(c);
    volumes.push(num(q.volume?.[i]));
  });
  if (closes.length === 0) return null;

  const last = closes.length - 1;
  const price = num(meta.regularMarketPrice) ?? closes[last];
  const quoteDay = meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString().slice(0, 10) : dates[last];
  const prevClose = dates[last] === quoteDay ? (closes[last - 1] ?? null) : closes[last];
  const back = (n: number) => closes[last - n] ?? null;
  const yearAgo = (() => {
    const limit = Date.now() / 1000 - 365 * 86400;
    const i = ts.findIndex((t) => t >= limit);
    return i >= 0 ? num(q.close?.[i]) : null;
  })();
  const recent = closes.slice(-20).map((c, i) => c * (volumes.slice(-20)[i] ?? 0));

  // proventos
  const divs: SheetDividend[] = Object.values(ch.events?.dividends ?? {})
    .filter((d) => num(d.amount) != null && d.date)
    .map((d) => ({ date: new Date((d.date as number) * 1000).toISOString().slice(0, 10), value: r2(d.amount as number) as number }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const since = new Date(Date.now() - 365 * 86400 * 1000).toISOString().slice(0, 10);
  const last12 = divs.filter((d) => d.date >= since);
  const fd = qs?.financialData ?? {};
  const ks = qs?.defaultKeyStatistics ?? {};
  const sd = qs?.summaryDetail ?? {};
  // O histórico de proventos do gráfico às vezes vem vazio (ex.: SLCE3): usa a soma de 12 meses do Yahoo.
  const div12 = last12.length ? r2(last12.reduce((a, d) => a + d.value, 0)) : r2(raw(sd.trailingAnnualDividendRate) || null);
  const dy12 = div12 != null && price ? r2((div12 / price) * 100) : null;

  const ticker = findTicker(code);
  const isFund = ticker != null && ticker.t !== "acao" && ticker.t !== "unit";
  const yahooName = (typeof qs?.price?.longName === "string" && qs.price.longName) || meta.longName || meta.shortName || null;
  // Fundos: o nome limpo do catálogo; empresas: o do Yahoo, que vem com acentos.
  const name = profile?.info.name || (isFund ? ticker?.n : yahooName) || ticker?.n || yahooName;

  return {
    code,
    name,
    type: ticker?.t ?? null,
    currency: meta.currency ?? "BRL",
    price: r2(price),
    prevClose: r2(prevClose),
    change: change(price, prevClose),
    dayHigh: r2(num(meta.regularMarketDayHigh)),
    dayLow: r2(num(meta.regularMarketDayLow)),
    volume: num(meta.regularMarketVolume),
    high52: r2(num(meta.fiftyTwoWeekHigh)),
    low52: r2(num(meta.fiftyTwoWeekLow)),
    asOf: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
    chg: { d5: change(price, back(5)), d20: change(price, back(20)), d60: change(price, back(60)), y1: change(price, yearAgo) },
    liquidity: recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : null,
    div12,
    divCount12: last12.length,
    divFromEvents: last12.length > 0,
    dy12,
    dividends: divs.filter((d) => d.date >= new Date(Date.now() - 730 * 86400 * 1000).toISOString().slice(0, 10)),
    info: qs ? buildInfo(qs, name, dy12) : null,
    extra: {
      eps: r2(raw(ks.trailingEps)),
      bvps: r2(raw(ks.bookValue)),
      payout: pct(raw(sd.payoutRatio)),
      ebitdaMargin: pct(raw(fd.ebitdaMargins)),
      beta: r2(raw(sd.beta) ?? raw(ks.beta)),
    },
    summary: profile?.summary ?? null,
    bars: buildBars(dates, closes, volumes).slice(-250),
  };
}

/** Ficha de qualquer código da B3; null se o código não existe ou o Yahoo não tem cotação. */
export async function getStockSheet(input: string): Promise<StockSheet | null> {
  const code = asB3Code(input);
  if (!code) return null;
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = await load(code);
  if (value) cache.set(code, { at: Date.now(), value });
  return value;
}
