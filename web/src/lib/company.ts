/**
 * Perfil da empresa (modal "Sobre a empresa"): números-chave e rótulos.
 * Código puro: a web e o app usam o mesmo arquivo via @shared.
 */
import { fmtCompact, fmtDecimal, fmtPct, fmtPctAbs, fmtPrice, recommendationLabel, type Tone } from "./format";
import type { CompanyInfo, CompanyProfile } from "./types";

export type KeyNumber = { label: string; value: string; hint: string; tone?: Tone };

const money = (v: number | null) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};

/** Números-chave na ordem do modal, com uma linha explicando cada um. */
export function keyNumbers(info: CompanyInfo): KeyNumber[] {
  const cap = fmtCompact(info.market_cap);
  return [
    { label: "Valor de mercado", value: cap === "—" ? cap : `R$ ${cap}`, hint: "Quanto a bolsa diz que a empresa inteira vale hoje." },
    { label: "P/L", value: fmtDecimal(info.pe, 1), hint: "Preço ÷ lucro por ação: quantos anos de lucro atual a ação custa. Negativo ou vazio = prejuízo." },
    { label: "P/VP", value: fmtDecimal(info.pb, 2), hint: "Preço ÷ patrimônio por ação. Abaixo de 1, a ação vale menos que o patrimônio contábil." },
    { label: "ROE", value: fmtPctAbs(info.roe, 1), hint: "Lucro ÷ patrimônio, em 12 meses: quanto a empresa rende sobre o capital dos sócios." },
    { label: "Margem líquida", value: fmtPctAbs(info.net_margin, 1), hint: "Quanto sobra de lucro a cada R$ 100 de receita." },
    { label: "Dividend yield", value: fmtPctAbs(info.dividend_yield), hint: "Dividendos pagos em 12 meses ÷ preço da ação." },
    {
      label: "Dívida / patrimônio",
      value: info.debt_to_equity == null ? "—" : `${fmtDecimal(info.debt_to_equity, 2)}×`,
      hint: "Dívida total ÷ patrimônio. Acima de 1×, deve mais do que o capital dos sócios.",
      tone: info.debt_to_equity != null && info.debt_to_equity > 1.5 ? "dn" : undefined,
    },
    {
      label: "Crescimento da receita",
      value: fmtPct(info.revenue_growth, 1),
      hint: "Receita do último trimestre contra o mesmo trimestre do ano anterior.",
      tone: info.revenue_growth == null ? undefined : info.revenue_growth >= 0 ? "su" : "dn",
    },
    {
      label: "Consenso",
      value: `${recommendationLabel(info.recommendation)}${info.analysts ? ` · ${info.analysts} analistas` : ""}`,
      hint: "Média das recomendações dos analistas que cobrem a ação (Yahoo Finance).",
    },
    { label: "Preço-alvo médio", value: money(info.target_mean), hint: "Média dos preços-alvo dos analistas para os próximos 12 meses." },
  ];
}

/** "Indústria · Aeroespacial e defesa" (da IA) ou o setor do Yahoo, em inglês. */
export function sectorLabel(p: CompanyProfile) {
  return p.summary?.setor || [p.info.sector, p.info.industry].filter(Boolean).join(" · ") || null;
}

/** "São Paulo (SP) · 21.122 funcionários". */
export function companyFacts(info: CompanyInfo) {
  const place = info.city ? `${info.city}${info.state ? ` (${info.state})` : ""}` : null;
  const staff = info.employees ? `${info.employees.toLocaleString("pt-BR")} funcionários` : null;
  return [place, staff].filter(Boolean).join(" · ") || null;
}
