/**
 * Busca de ações e fundos da B3 (web e app via @shared). Código puro.
 *
 * O catálogo (b3-tickers.json, ~1.000 códigos da brapi) chega pela API /api/v1/tickers;
 * as ações com análise diária da IA entram primeiro na lista e ganham a etiqueta "Análise IA".
 */

export type TickerType = "acao" | "unit" | "fii" | "fiagro" | "fiinfra" | "etf" | "fundo";
/** Formato compacto do catálogo: código, nome e tipo. */
export type Ticker = { c: string; n: string | null; t: TickerType };
export type SearchHit = { code: string; name: string | null; type: TickerType | null; analyzed: boolean };

export const TICKER_TYPE_LABEL: Record<TickerType, string> = {
  acao: "Ação",
  unit: "Unit",
  fii: "FII",
  fiagro: "Fiagro",
  fiinfra: "FI-Infra",
  etf: "ETF",
  fundo: "Fundo",
};

/** "Ação" → "acao": sem acento e sem diferença de maiúsculas. */
export const normText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Código da B3 digitado (PETR4, KNCR11, petr4.sa) ou null. */
export function asB3Code(input: string): string | null {
  const c = input.trim().toUpperCase().replace(/\.SA$/, "");
  return /^[A-Z0-9]{4}\d{1,2}$/.test(c) ? c : null;
}

/**
 * Sugestões para o texto digitado: código exato, depois código que começa com o texto,
 * depois nome que tem uma palavra começando com o texto, depois o resto. Empate: ações
 * com análise da IA primeiro, depois ordem alfabética.
 */
export function searchTickers(
  query: string,
  catalog: Ticker[],
  analyzed: { code: string; name: string | null }[] = [],
  limit = 8,
): SearchHit[] {
  const q = normText(query.trim()).replace(/\.sa$/, "");
  if (!q) return [];
  const hits = new Map<string, SearchHit>();
  for (const a of analyzed) hits.set(a.code, { code: a.code, name: a.name, type: null, analyzed: true });
  for (const t of catalog) {
    const prev = hits.get(t.c);
    if (prev) {
      prev.type = t.t;
      prev.name ??= t.n;
    } else hits.set(t.c, { code: t.c, name: t.n, type: t.t, analyzed: false });
  }
  const rank = (h: SearchHit) => {
    const code = h.code.toLowerCase();
    const name = normText(h.name ?? "");
    if (code === q) return 0;
    if (code.startsWith(q)) return 1;
    if (name.split(/[^a-z0-9]+/).some((w) => w.startsWith(q))) return 2;
    if (code.includes(q) || name.includes(q)) return 3;
    return -1;
  };
  return [...hits.values()]
    .map((h) => ({ h, r: rank(h) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || Number(b.h.analyzed) - Number(a.h.analyzed) || a.h.code.localeCompare(b.h.code))
    .slice(0, limit)
    .map((x) => x.h);
}
