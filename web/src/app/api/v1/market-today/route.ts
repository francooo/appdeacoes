import { connection } from "next/server";
import { apiJson } from "@/lib/api-auth";
import { getLatestAnalyses, getMarket, getSparklines } from "@/lib/db";
import { pick, pickNum } from "@/lib/format";
import { tradingStatus } from "@/lib/market";

/**
 * "Mercado de hoje" da tela de login. Público, como na web: só cotações,
 * código, nome, preço e variação das ações acompanhadas (nada da análise).
 */
export async function GET() {
  await connection(); // usa a hora atual (status do pregão)
  const [market, analyses, sparks] = await Promise.all([getMarket(60), getLatestAnalyses(), getSparklines(30)]);
  const stocks = analyses.map((a) => ({
    code: a.code,
    name: a.name,
    price: pickNum(a.raw_result, "current_price"),
    change: pickNum(a.raw_result, "change_pct"),
    currency: pick(a.raw_result, "currency") ?? null,
    series: sparks[a.code] ?? [],
  }));
  return apiJson({ status: tradingStatus(), market, stocks });
}
