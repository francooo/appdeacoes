import "server-only";
import { cacheLife } from "next/cache";
import type { LiveQuote } from "./swing";

/**
 * Cotação do pregão atual pela API pública de gráficos do Yahoo Finance (com
 * cerca de 15 minutos de atraso), com o volume do dia e a média dos 20 pregões
 * anteriores para conferir o gatilho de entrada. Cada ação fica 5 minutos em
 * cache no servidor. Falha vira null: a tela segue só com os dados da varredura.
 */

/** Dia do pregão em São Paulo: "2026-12-04". */
const dayBRT = (unix: number) =>
  new Date(unix * 1000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

type ChartResult = {
  meta?: { regularMarketPrice?: number; regularMarketTime?: number };
  timestamp?: number[];
  indicators?: { quote?: { volume?: (number | null)[]; close?: (number | null)[] }[] };
};

async function getLiveQuote(code: string): Promise<LiveQuote | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(code)}.SA?interval=1d&range=1mo`,
      { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return null;
    const body = (await res.json()) as { chart?: { result?: ChartResult[] } };
    const r = body.chart?.result?.[0];
    const meta = r?.meta;
    if (typeof meta?.regularMarketPrice !== "number" || typeof meta.regularMarketTime !== "number") return null;

    const date = dayBRT(meta.regularMarketTime);
    // Volume do dia = último candle diário, se for do mesmo pregão da cotação.
    const ts = r?.timestamp ?? [];
    const vols = r?.indicators?.quote?.[0]?.volume ?? [];
    const closes = r?.indicators?.quote?.[0]?.close ?? [];
    const last = ts.length - 1;
    const isToday = last >= 0 && dayBRT(ts[last]) === date;
    const volume = isToday && typeof vols[last] === "number" ? vols[last] : null;
    const prev = vols.slice(Math.max(0, (isToday ? last : ts.length) - 20), isToday ? last : ts.length);
    const valid = prev.filter((v): v is number => typeof v === "number" && v > 0);
    const avgVolume20 = valid.length >= 10 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;

    return {
      price: meta.regularMarketPrice,
      time: new Date(meta.regularMarketTime * 1000).toISOString(),
      date,
      // Fechamento anterior: o candle de antes do de hoje (chartPreviousClose é o de antes do mês).
      prevClose: (() => {
        const v = closes[isToday ? last - 1 : last];
        return typeof v === "number" ? v : null;
      })(),
      volume,
      avgVolume20,
    };
  } catch {
    return null;
  }
}

/**
 * A ação existe na B3? true: o Yahoo tem cotação; false: o Yahoo responde 404
 * (código inexistente, ex.: SLEC3 no lugar de SLCE3); null: não deu para
 * conferir agora (rede ou Yahoo fora), e quem chama decide não barrar.
 */
export async function b3SymbolExists(code: string): Promise<boolean | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(code)}.SA?interval=1d&range=5d`,
      { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(5000) },
    );
    if (res.status === 404) return false;
    if (!res.ok) return null;
    const body = (await res.json()) as { chart?: { result?: ChartResult[] } };
    return typeof body.chart?.result?.[0]?.meta?.regularMarketPrice === "number" ? true : null;
  } catch {
    return null;
  }
}

/** Cotações das ações pedidas, por código. Ações sem cotação ficam de fora. */
export async function getLiveQuotes(codes: string[]): Promise<Record<string, LiveQuote>> {
  const unique = [...new Set(codes)];
  const quotes = await Promise.all(unique.map((c) => getLiveQuote(c)));
  const out: Record<string, LiveQuote> = {};
  unique.forEach((c, i) => {
    const q = quotes[i];
    if (q) out[c] = q;
  });
  return out;
}

/**
 * Velas diárias dos últimos 3 meses (Yahoo), para sugerir faixas pela volatilidade
 * (ATR) de ações fora do swing. 1 hora de cache por ação. Falha vira lista vazia.
 */
export async function getDailyCandles(code: string): Promise<{ high: number; low: number; close: number }[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(code)}.SA?interval=1d&range=3mo`,
      { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return [];
    const body = (await res.json()) as { chart?: { result?: ChartResult[] } };
    const q = body.chart?.result?.[0]?.indicators?.quote?.[0] as
      | { high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[] }
      | undefined;
    const out: { high: number; low: number; close: number }[] = [];
    (q?.close ?? []).forEach((c, i) => {
      const h = q?.high?.[i];
      const l = q?.low?.[i];
      if (typeof c === "number" && typeof h === "number" && typeof l === "number") out.push({ high: h, low: l, close: c });
    });
    return out;
  } catch {
    return [];
  }
}
