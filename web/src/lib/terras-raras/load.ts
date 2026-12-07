import "server-only";
import { getLatestAnalyses } from "@/lib/db";
import { getLiveQuotes } from "@/lib/live-quotes";
import { buildViews, RARE_EARTH_NOTES, validateBase, type Quote, type RareEarthBase } from "./index";
import raw from "./vinculos.json";

/**
 * Carrega a base curada (vinculos.json) e falha alto se ela estiver inválida:
 * a validação roda quando o módulo é carregado, então um vínculo sem fonte
 * derruba o `next build` antes de chegar à Vercel.
 */
const base = raw as RareEarthBase;
const errors = validateBase(base);
if (errors.length) {
  throw new Error(`Base de terras raras inválida:\n- ${errors.join("\n- ")}`);
}

/** Tickers da B3 com vínculo ativo, para buscar nota e preço. */
export const rareEarthTickers = [
  ...new Set(
    base.empresas
      .filter((c) => c.naB3 && c.ticker && base.vinculos.some((v) => v.empresa === c.id && !v.revogadoEm))
      .map((c) => c.ticker!),
  ),
];

/**
 * Base + cotação de agora (Yahoo, ~15 min de atraso, 5 min de cache) e a nota da
 * análise diária, quando a ação está nela. Falha nas cotações não derruba a tela.
 */
export async function getRareEarths() {
  const [live, analyses] = await Promise.all([
    getLiveQuotes(rareEarthTickers).catch(() => ({}) as Awaited<ReturnType<typeof getLiveQuotes>>),
    getLatestAnalyses().catch(() => []),
  ]);
  const quotes: Record<string, Quote> = {};
  for (const t of rareEarthTickers) {
    const q = live[t];
    const a = analyses.find((x) => x.code === t);
    if (!q && !a) continue;
    quotes[t] = {
      price: q?.price ?? null,
      changePct: q?.price != null && q.prevClose ? (q.price / q.prevClose - 1) * 100 : null,
      score: a?.sentiment_score ?? null,
    };
  }
  return buildViews(base, quotes, RARE_EARTH_NOTES);
}

/** Vínculos ativos de uma ação da B3 (para o cartão na página da ação). */
export function rareEarthLinksFor(ticker: string) {
  return buildViews(base, {}, RARE_EARTH_NOTES).companies.find((c) => c.naB3 && c.ticker === ticker) ?? null;
}
