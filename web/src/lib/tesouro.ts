/**
 * Tesouro Direto: agrupa os títulos, formata a taxa e compara com a média de 12
 * meses. Código puro (a web e o app usam via @shared). Dados de b3/tesouro_direto.py.
 */
import { fmtPrice } from "./format";

/** Selic meta, CDI e IPCA 12 meses (Banco Central); null quando o BCB não respondeu. */
export type MacroRates = { selic: number | null; cdi: number | null; ipca12m: number | null };

export type TesouroTitle = {
  tipo: string;
  /** "2035-05-15" */
  vencimento: string;
  /** Dia da taxa (pregão anterior à carga). */
  data: string;
  taxa_compra: number | null;
  taxa_venda: number | null;
  pu_compra: number | null;
  pu_venda: number | null;
  /** Média da taxa de compra nos últimos 30 e 365 dias; mínima e máxima de 12 meses. */
  media30: number | null;
  media12m: number | null;
  min12m: number | null;
  max12m: number | null;
};

export type TesouroFamily = "selic" | "prefixado" | "ipca" | "renda" | "educa" | "igpm";

export const TESOURO_FAMILIES: { key: TesouroFamily; label: string; hint: string }[] = [
  { key: "selic", label: "Tesouro Selic", hint: "Acompanha a Selic. É o título de menor oscilação: bom para reserva de emergência." },
  { key: "prefixado", label: "Tesouro Prefixado", hint: "Taxa fixa combinada na compra. Se os juros subirem depois, o preço cai antes do vencimento." },
  { key: "ipca", label: "Tesouro IPCA+", hint: "Paga a inflação (IPCA) mais uma taxa fixa. Protege o poder de compra no longo prazo; o preço oscila antes do vencimento." },
  { key: "renda", label: "Tesouro Renda+", hint: "Para a aposentadoria: depois da data de conversão, paga 240 parcelas mensais corrigidas pelo IPCA." },
  { key: "educa", label: "Tesouro Educa+", hint: "Para a educação: paga 60 parcelas mensais corrigidas pelo IPCA a partir do ano escolhido." },
  { key: "igpm", label: "Tesouro IGPM+", hint: "Título antigo corrigido pelo IGP-M, com juros semestrais. Não é mais vendido para novas compras." },
];

export function tesouroFamily(tipo: string): TesouroFamily {
  const t = tipo.toLowerCase();
  if (t.includes("selic")) return "selic";
  if (t.includes("prefixado")) return "prefixado";
  if (t.includes("renda+")) return "renda";
  if (t.includes("educa+")) return "educa";
  if (t.includes("igpm")) return "igpm";
  return "ipca";
}

const pct2 = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

/** "IPCA + 7,46%", "Selic + 0,06%", "14,23% ao ano". */
export function fmtTesouroRate(tipo: string, taxa: number | null): string {
  if (taxa == null) return "—";
  const f = tesouroFamily(tipo);
  if (f === "selic") return `Selic + ${pct2(taxa)}`;
  if (f === "prefixado") return `${pct2(taxa)} ao ano`;
  if (f === "igpm") return `IGP-M + ${pct2(taxa)}`;
  return `IPCA + ${pct2(taxa)}`;
}

/** Investimento mínimo do Tesouro Direto: 1% do preço do título, com piso de R$ 30. */
export function tesouroMinimum(pu: number | null): number | null {
  return pu == null ? null : Math.max(30, Math.ceil(pu) / 100);
}

/** Diferença (pontos percentuais) a partir da qual a taxa conta como acima/abaixo da média. */
export const TESOURO_SIGNAL_PP = 0.25;

/**
 * Sinal informativo: taxa de compra de hoje contra a média de 12 meses. Na renda
 * fixa, taxa mais alta é melhor para quem compra (e pior para quem já tem o título
 * e vende antes do vencimento). Tesouro Selic não tem sinal (a taxa extra é mínima).
 */
export function tesouroSignal(t: TesouroTitle): { label: string; tone: "up" | "dn" | "ne"; diff: number } | null {
  if (tesouroFamily(t.tipo) === "selic" || t.taxa_compra == null || t.media12m == null) return null;
  const diff = Math.round((t.taxa_compra - t.media12m) * 100) / 100;
  const pp = `${Math.abs(diff).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} p.p.`;
  if (diff >= TESOURO_SIGNAL_PP) return { label: `Taxa acima da média de 12 meses (+${pp})`, tone: "up", diff };
  if (diff <= -TESOURO_SIGNAL_PP) return { label: `Taxa abaixo da média de 12 meses (−${pp})`, tone: "dn", diff };
  return { label: "Taxa perto da média de 12 meses", tone: "ne", diff };
}

/** Texto do balão de cada título, com os números dele. */
export function tesouroExplanation(t: TesouroTitle): string {
  const parts = [`${t.tipo} ${t.vencimento.slice(0, 4)}: taxa de compra ${fmtTesouroRate(t.tipo, t.taxa_compra)}.`];
  if (t.min12m != null && t.max12m != null) {
    parts.push(`Nos últimos 12 meses a taxa variou de ${pct2(t.min12m)} a ${pct2(t.max12m)}${t.media12m != null ? `, com média de ${pct2(t.media12m)}` : ""}.`);
  }
  if (t.pu_compra != null) {
    parts.push(`Preço de 1 título: R$ ${fmtPrice(t.pu_compra)}; dá para comprar frações a partir de R$ ${fmtPrice(tesouroMinimum(t.pu_compra))}.`);
  }
  parts.push("Fonte: Tesouro Transparente (taxas da manhã do dia indicado). Não é recomendação de investimento.");
  return parts.join(" ");
}

/** Agrupa por família, cada grupo em ordem de vencimento. */
export function groupTesouro(titles: TesouroTitle[]) {
  return TESOURO_FAMILIES.map((f) => ({
    ...f,
    titles: titles.filter((t) => tesouroFamily(t.tipo) === f.key).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.tipo.localeCompare(b.tipo)),
  })).filter((g) => g.titles.length > 0);
}
