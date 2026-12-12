import "server-only";
import { sql } from "@/lib/db";
import { dividends12m, globalQuote } from "@/lib/market-data";

/**
 * Raio-x de um FII para o assistente. As contas são do sistema:
 * - CVM (informe mensal, tabela fii_monthly): patrimônio, valor patrimonial da cota,
 *   cotistas, segmento, gestão, taxa de administração e rentabilidade do mês.
 * - Yahoo: preço e proventos pagos nos últimos 12 meses.
 * P/VP = preço ÷ valor patrimonial da cota; DY 12m = soma dos proventos ÷ preço.
 */

const r2 = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const num = (v: unknown) => (v == null ? null : Number(v));
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

export async function fiiReport(raw: unknown) {
  const code = String(raw ?? "").trim().toUpperCase().replace(/\.SA$/, "");
  if (!/^[A-Z]{4}11$/.test(code)) return { erro: "Código de FII inválido. Use o formato XXXX11 (ex.: XPML11)." };

  let rows: Record<string, unknown>[] = [];
  try {
    rows = await sql`SELECT * FROM fii_monthly WHERE ticker = ${code} ORDER BY ref_date DESC LIMIT 12`;
  } catch {
    rows = []; // tabela ainda não carregada: segue só com o mercado
  }
  const [quote, divs] = await Promise.all([globalQuote(code), dividends12m(code)]);
  const price = "preco" in quote ? (quote.preco as number | null) : null;

  if (rows.length === 0 && price == null) {
    return { erro: `${code} não encontrado no informe da CVM nem com cotação. Confira o código (ex.: XPML11, HGLG11).` };
  }

  const last = rows[0];
  const vp = num(last?.vp_cota);
  const sum12 = divs ? divs.reduce((a, d) => a + d.valor, 0) : null;
  return {
    codigo: code,
    nome: last?.nome ?? ("nome" in quote ? quote.nome : null),
    segmento: last?.segmento ?? null,
    gestao: last?.gestao ?? null,
    administrador: last?.administrador ?? null,
    publico_alvo: last?.publico_alvo ?? null,
    preco: price,
    variacao_12_meses_pct: "variacao_12_meses_pct" in quote ? quote.variacao_12_meses_pct : null,
    valor_patrimonial_cota: r2(vp),
    p_vp: price != null && vp ? r2(price / vp) : null,
    proventos_12_meses_por_cota: r2(sum12),
    dy_12_meses_pct: price && sum12 != null ? r2((sum12 / price) * 100) : null,
    pagamentos_12_meses: divs?.length ?? null,
    ultimos_proventos: divs?.slice(-3) ?? null,
    cotistas: num(last?.cotistas),
    patrimonio_liquido: r2(num(last?.patrimonio_liquido)),
    taxa_adm_mes_pct: r2(num(last?.taxa_adm_pct)),
    rentabilidade_efetiva_mensal_pct: rows.slice(0, 6).map((r) => ({ mes: day(r.ref_date).slice(0, 7), pct: r2(num(r.rent_efetiva_mes_pct)) })),
    informe_cvm_de: last ? day(last.ref_date).slice(0, 7) : null,
    fontes:
      "CVM (informe mensal estruturado; patrimônio, VP/cota, cotistas, segmento) e Yahoo Finance (preço e proventos, ~15 min de atraso). P/VP e DY calculados pelo sistema.",
    avisos: [
      ...(rows.length === 0 ? ["Sem informe da CVM carregado para este código: só dados de mercado."] : []),
      ...(divs == null ? ["Proventos indisponíveis agora."] : []),
    ],
  };
}
