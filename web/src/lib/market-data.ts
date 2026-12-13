import "server-only";
import type { MacroRates } from "./tesouro";

/**
 * Dados de mercado para o assistente (fontes gratuitas):
 * - Yahoo Finance (gráfico público): ações do mundo, ETFs, REITs, FIIs, índices,
 *   moedas, commodities e cripto. Não é API oficial; ~15 min de atraso.
 * - Banco Central (SGS): Selic meta, CDI e IPCA 12 meses (dados oficiais).
 * Cache em memória (o mesmo processo reaproveita); falha vira { erro } sem inventar.
 */

const cache = new Map<string, { at: number; value: unknown }>();

/** Guarda só resultados completos (`keep` decide); erros e respostas parciais são buscados de novo. */
async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, keep: (v: T) => boolean = () => true): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await load();
  if (keep(value)) cache.set(key, { at: Date.now(), value });
  return value;
}

const r2 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const pct = (a: number | null, b: number | null) => (a != null && b != null && b !== 0 ? r2(((a - b) / b) * 100) : null);

/** Nomes comuns → símbolo do Yahoo. */
const ALIASES: Record<string, string> = {
  "s&p 500": "^GSPC", "s&p500": "^GSPC", sp500: "^GSPC", "s&p": "^GSPC",
  nasdaq: "^IXIC", dow: "^DJI", "dow jones": "^DJI", ibovespa: "^BVSP", ibov: "^BVSP",
  ifix: "XFIX11.SA", "nikkei": "^N225", dax: "^GDAXI", "ftse": "^FTSE", "stoxx 600": "^STOXX",
  ouro: "GC=F", gold: "GC=F", prata: "SI=F", "petróleo": "BZ=F", petroleo: "BZ=F", brent: "BZ=F", wti: "CL=F",
  bitcoin: "BTC-USD", btc: "BTC-USD", ethereum: "ETH-USD", eth: "ETH-USD",
  "dólar": "BRL=X", dolar: "BRL=X", usd: "BRL=X", euro: "EURBRL=X", eur: "EURBRL=X",
  "treasury 10 anos": "^TNX", "juros eua 10 anos": "^TNX", vix: "^VIX",
};

/** Normaliza o que o usuário/IA mandou: alias, ou ticker da B3 (vira .SA), ou símbolo do Yahoo. */
export function normalizeSymbol(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const alias = ALIASES[s.toLowerCase()];
  if (alias) return alias;
  const up = s.toUpperCase();
  if (/^[A-Z]{4}\d{1,2}$/.test(up)) return `${up}.SA`; // PETR4, XPML11, BOVA11
  return /^[A-Z0-9.^=\-]{1,15}$/.test(up) ? up : null;
}

type Chart = {
  meta?: {
    symbol?: string; shortName?: string; longName?: string; currency?: string; exchangeName?: string; fullExchangeName?: string;
    instrumentType?: string; regularMarketPrice?: number; regularMarketTime?: number; fiftyTwoWeekHigh?: number; fiftyTwoWeekLow?: number;
  };
  timestamp?: number[];
  indicators?: { quote?: { close?: (number | null)[] }[] };
};

const TYPE_LABEL: Record<string, string> = {
  EQUITY: "ação/fundo listado", ETF: "ETF", INDEX: "índice", CURRENCY: "moeda", FUTURE: "contrato futuro", CRYPTOCURRENCY: "cripto", MUTUALFUND: "fundo",
};

type Series = { meta: NonNullable<Chart["meta"]>; closes: number[] } | { erro: string };

/** 1 ano de fechamentos diários (Yahoo), sem pontos absurdos. 5 min de cache. */
async function yearSeries(symbol: string): Promise<Series> {
  return cached(`q:${symbol}`, 5 * 60_000, async (): Promise<Series> => {
    const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1y`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(6000),
    });
    if (res.status === 404) return { erro: `Símbolo ${symbol} não encontrado no Yahoo.` };
    if (!res.ok) throw new Error(`Yahoo ${res.status}`);
    const r = ((await res.json()) as { chart?: { result?: Chart[] } }).chart?.result?.[0];
    const m = r?.meta;
    if (!m || typeof m.regularMarketPrice !== "number") return { erro: `Sem cotação para ${symbol}.` };
    const all = (r?.indicators?.quote?.[0]?.close ?? []).filter((v): v is number => typeof v === "number" && v > 0);
    // O Yahoo às vezes traz pontos absurdos (ex.: FII a R$ 1,06): descarta o que foge
    // muito da mediana antes de calcular variações e máxima/mínima.
    const median = [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;
    return { meta: m, closes: all.filter((v) => v > median * 0.4 && v < median * 2.5) };
  }, (v) => !("erro" in v));
}

export async function globalQuote(rawSymbol: unknown) {
  const symbol = normalizeSymbol(rawSymbol);
  if (!symbol) return { erro: "Símbolo inválido. Use o ticker (ex.: AAPL, VNQ, PETR4, XPML11) ou um nome como S&P 500, ouro, bitcoin." };
  try {
    const s = await yearSeries(symbol);
    if ("erro" in s) return s;
    const { meta: m, closes } = s;
    const price = m.regularMarketPrice as number;
    const back = (n: number) => (closes.length > n ? closes[closes.length - 1 - n] : null);
    return {
      simbolo: m.symbol ?? symbol,
      nome: m.longName ?? m.shortName ?? null,
      tipo: TYPE_LABEL[m.instrumentType ?? ""] ?? m.instrumentType ?? null,
      bolsa: m.fullExchangeName ?? m.exchangeName ?? null,
      moeda: m.currency ?? null,
      preco: r2(price),
      variacao_dia_pct: pct(price, back(1)),
      variacao_1_mes_pct: pct(price, back(21)),
      variacao_12_meses_pct: pct(price, closes[0] ?? null),
      maxima_52_semanas: closes.length ? r2(Math.max(...closes, price)) : null,
      minima_52_semanas: closes.length ? r2(Math.min(...closes, price)) : null,
      horario: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null,
      fonte: "Yahoo Finance (cerca de 15 min de atraso; não é fonte oficial)",
    };
  } catch {
    return { erro: "Fonte de cotações indisponível agora. Tente de novo em instantes." };
  }
}

/**
 * Máxima e mínima dos fechamentos dos 12 meses ANTERIORES ao pregão atual (sem o
 * último ponto, que é o de hoje), para saber se o preço de agora renovou o ano.
 * null quando a fonte falha ou há menos de 60 pregões.
 */
export async function previous52w(code: string): Promise<{ min: number; max: number } | null> {
  const symbol = normalizeSymbol(code);
  if (!symbol) return null;
  try {
    const s = await yearSeries(symbol);
    if ("erro" in s || s.closes.length < 61) return null;
    const prev = s.closes.slice(0, -1);
    return { min: Math.min(...prev), max: Math.max(...prev) };
  } catch {
    return null;
  }
}

/** Séries do Banco Central (SGS). */
const SGS = [
  { key: "selic_meta_aa", serie: 432, nome: "Selic meta (% ao ano)" },
  { key: "cdi_aa", serie: 4389, nome: "CDI anualizado (% ao ano)" },
  { key: "ipca_12_meses", serie: 13522, nome: "IPCA acumulado em 12 meses (%)" },
] as const;

async function sgsLast(serie: number) {
  const res = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados/ultimos/1?formato=json`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`BCB ${res.status}`);
  const rows = (await res.json()) as { data: string; valor: string }[];
  const last = rows[rows.length - 1];
  const valor = Number(String(last?.valor).replace(",", "."));
  if (!last || !Number.isFinite(valor)) throw new Error("BCB sem dado");
  return { valor, data: last.data };
}

export async function macroBrasil() {
  try {
    return await cached("macro-br", 60 * 60_000, async () => {
      const out: Record<string, unknown> = {};
      const results = await Promise.allSettled(SGS.map((s) => sgsLast(s.serie)));
      let ok = 0;
      SGS.forEach((s, i) => {
        const r = results[i];
        if (r.status === "fulfilled") {
          ok++;
          out[s.key] = { valor: r2(r.value.valor), referencia: r.value.data, descricao: s.nome };
        } else {
          out[s.key] = { erro: "indisponível agora" };
        }
      });
      if (ok === 0) throw new Error("BCB fora");
      out.fonte = "Banco Central do Brasil (SGS), dados oficiais. A Selic meta vale até a próxima reunião do Copom.";
      return { out, complete: ok === SGS.length };
    }, (v) => v.complete).then((v) => v.out);
  } catch {
    return { erro: "Banco Central indisponível agora. Tente de novo em alguns minutos." };
  }
}

/** Proventos pagos nos últimos 12 meses (Yahoo, eventos de dividendos), por cota. */
export async function dividends12m(rawSymbol: unknown): Promise<{ data: string; valor: number }[] | null> {
  const symbol = normalizeSymbol(rawSymbol);
  if (!symbol) return null;
  try {
    return await cached(`div:${symbol}`, 60 * 60_000, async () => {
      const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1y&events=div`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw new Error(`Yahoo ${res.status}`);
      const r = ((await res.json()) as { chart?: { result?: { events?: { dividends?: Record<string, { date: number; amount: number }> } }[] } }).chart
        ?.result?.[0];
      return Object.values(r?.events?.dividends ?? {})
        .filter((d) => typeof d.amount === "number" && d.amount > 0)
        .sort((a, b) => a.date - b.date)
        .map((d) => ({ data: new Date(d.date * 1000).toISOString().slice(0, 10), valor: Math.round(d.amount * 10000) / 10000 }));
    });
  } catch {
    return null;
  }
}

/** Séries do FRED (Federal Reserve de St. Louis). Precisa de FRED_API_KEY (gratuita). */
const FRED = [
  { key: "fed_funds_pct", serie: "DFF", nome: "Fed Funds efetivo (% ao ano)" },
  { key: "treasury_10_anos_pct", serie: "DGS10", nome: "Título do Tesouro dos EUA de 10 anos (% ao ano)" },
  { key: "desemprego_pct", serie: "UNRATE", nome: "Taxa de desemprego dos EUA (%)" },
] as const;

async function fredLast(serie: string, key: string) {
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${serie}&api_key=${encodeURIComponent(key)}&file_type=json&sort_order=desc&limit=10`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`FRED ${res.status}`);
  const obs = ((await res.json()) as { observations?: { date: string; value: string }[] }).observations ?? [];
  const last = obs.find((o) => o.value !== "." && Number.isFinite(Number(o.value)));
  if (!last) throw new Error("FRED sem dado");
  return { valor: Number(last.value), data: last.date };
}

/** Inflação ao consumidor dos EUA em 12 meses, calculada pelo sistema a partir do índice CPI. */
async function fredCpiYoY(key: string) {
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=CPIAUCSL&api_key=${encodeURIComponent(key)}&file_type=json&sort_order=desc&limit=13`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`FRED ${res.status}`);
  const obs = (((await res.json()) as { observations?: { date: string; value: string }[] }).observations ?? []).filter((o) => o.value !== ".");
  if (obs.length < 13) throw new Error("FRED sem 13 meses");
  return { valor: ((Number(obs[0].value) / Number(obs[12].value)) - 1) * 100, data: obs[0].date };
}

export async function macroEua() {
  const key = process.env.FRED_API_KEY?.trim();
  if (!key) return { erro: "Dados macro dos EUA não configurados (falta a chave gratuita FRED_API_KEY no servidor)." };
  try {
    return await cached("macro-us", 60 * 60_000, async () => {
      const tasks = [...FRED.map((f) => fredLast(f.serie, key)), fredCpiYoY(key)];
      const results = await Promise.allSettled(tasks);
      const out: Record<string, unknown> = {};
      const names = [...FRED.map((f) => ({ k: f.key, n: f.nome })), { k: "inflacao_cpi_12_meses_pct", n: "Inflação ao consumidor dos EUA (CPI) em 12 meses (%), calculada pelo sistema" }];
      let ok = 0;
      names.forEach(({ k, n }, i) => {
        const r = results[i];
        if (r.status === "fulfilled") {
          ok++;
          out[k] = { valor: r2(r.value.valor), referencia: r.value.data, descricao: n };
        } else out[k] = { erro: "indisponível agora" };
      });
      if (ok === 0) throw new Error("FRED fora");
      out.fonte = "FRED (Federal Reserve Bank of St. Louis), dados oficiais.";
      return { out, complete: ok === names.length };
    }, (v) => v.complete).then((v) => v.out);
  } catch {
    return { erro: "FRED indisponível agora. Tente de novo em alguns minutos." };
  }
}

/** Selic meta, CDI e IPCA 12 meses só com os números (null quando o BCB não respondeu). */
export async function macroRates(): Promise<MacroRates> {
  const m = (await macroBrasil()) as Record<string, { valor?: number } | string | undefined>;
  const v = (k: string) => {
    const x = m[k];
    return typeof x === "object" && typeof x.valor === "number" ? x.valor : null;
  };
  return { selic: v("selic_meta_aa"), cdi: v("cdi_aa"), ipca12m: v("ipca_12_meses") };
}
