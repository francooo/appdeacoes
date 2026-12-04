import "server-only";
import { cacheLife } from "next/cache";
import type { LiveQuote } from "./swing";

/**
 * Cotação do pregão atual pela API pública de gráficos do Yahoo Finance (com
 * cerca de 15 minutos de atraso). Cada ação fica 5 minutos em cache no servidor,
 * para não consultar o Yahoo a cada visita. Falha vira null: a tela segue só
 * com os dados da varredura.
 */
async function getLiveQuote(code: string): Promise<LiveQuote | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(code)}.SA?interval=1d&range=1d`,
      { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return null;
    const body = (await res.json()) as {
      chart?: { result?: { meta?: { regularMarketPrice?: number; regularMarketTime?: number; chartPreviousClose?: number } }[] };
    };
    const meta = body.chart?.result?.[0]?.meta;
    if (typeof meta?.regularMarketPrice !== "number" || typeof meta.regularMarketTime !== "number") return null;
    return {
      price: meta.regularMarketPrice,
      time: new Date(meta.regularMarketTime * 1000).toISOString(),
      prevClose: typeof meta.chartPreviousClose === "number" ? meta.chartPreviousClose : null,
    };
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
