/**
 * Melhores para dividendos (b3/dividends.py): tipos e regras de exibição, compartilhados
 * com o app. As notas, o preço teto e os alertas vêm prontos da rodada semanal; aqui só
 * se recalcula a situação contra o preço de agora.
 */
import type { Tone } from "./format";

export type DividendKind = "acao" | "fii";

export type DividendAI = {
  tese?: string;
  por_que_paga?: string;
  riscos?: string[];
  acompanhar?: string[];
  news?: string[];
  model?: string;
};

export type DividendPick = {
  kind: DividendKind;
  rank: number;
  code: string;
  name: string | null;
  score: number | null;
  price: number | null;
  dy12: number | null;
  /** Só ações: DY médio dos 5 últimos anos completos. */
  dy5: number | null;
  teto: number | null;
  /** Margem até o teto no preço da rodada, em %. */
  margem: number | null;
  fin_volume: number | null;
  why: string[] | null;
  alerts: string[] | null;
  metrics: Record<string, unknown> | null;
  ai: DividendAI | null;
};

export type DividendRun = {
  id: string;
  created_at: string;
  cdi: number | null;
  dy_req_acao: number | null;
  dy_req_fii: number | null;
  params: {
    acoes?: { universo?: number; passaram?: number };
    fiis?: { universo?: number; passaram?: number };
  } | null;
};

export type DividendsData = { run: DividendRun; acoes: DividendPick[]; fiis: DividendPick[] } | null;

/** Margem até o teto (% sobre o preço): teto ÷ preço − 1. */
export function ceilingMargin(price: number | null | undefined, teto: number | null | undefined): number | null {
  if (!price || !teto || price <= 0) return null;
  return (teto / price - 1) * 100;
}

/** Situação do preço contra o teto: abaixo (margem ≥ 0), perto (até −5%) ou acima. */
export function ceilingSituation(
  price: number | null | undefined,
  teto: number | null | undefined,
): { label: string; tone: Tone; detail: string } | null {
  const m = ceilingMargin(price, teto);
  if (m == null || !teto || !price) return null;
  const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (m >= 0) {
    return {
      label: "Abaixo do teto",
      tone: "up",
      detail: `Preço R$ ${fmt(price)} está ${fmt(m)}% abaixo do preço teto (R$ ${fmt(teto)}): o provento rende pelo menos o DY exigido.`,
    };
  }
  if (m >= -5) {
    return {
      label: "Perto do teto",
      tone: "ne",
      detail: `Preço R$ ${fmt(price)} passou ${fmt(-m)}% do preço teto (R$ ${fmt(teto)}): o provento rende um pouco menos que o DY exigido.`,
    };
  }
  return {
    label: "Acima do teto",
    tone: "dn",
    detail: `Preço R$ ${fmt(price)} está ${fmt(-m)}% acima do preço teto (R$ ${fmt(teto)}): pelo preço de hoje, o provento rende menos que o DY exigido.`,
  };
}

/** Proventos por período para o minigráfico (ações: por ano; FIIs: por mês). */
export function dividendSeries(p: DividendPick): { label: string; value: number }[] {
  const m = (p.metrics ?? {}) as { por_ano?: Record<string, number>; por_mes?: Record<string, number> };
  const src = p.kind === "acao" ? m.por_ano : m.por_mes;
  return Object.entries(src ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, value]) => ({ label: p.kind === "acao" ? label : `${label.slice(5, 7)}/${label.slice(2, 4)}`, value }));
}

/** Indicadores do cartão, já formatados (o que faltar vira "sem dado"). */
export function dividendFacts(p: DividendPick): { key: string; label: string; value: string }[] {
  const pct = (v: unknown, d = 1) => (typeof v === "number" ? `${v.toLocaleString("pt-BR", { maximumFractionDigits: d })}%` : "sem dado");
  const m = (p.metrics ?? {}) as Record<string, unknown>;
  if (p.kind === "acao") {
    return [
      { key: "divDy12", label: "DY 12m", value: pct(p.dy12) },
      { key: "divDy5", label: "DY médio 5 anos", value: pct(p.dy5) },
      { key: "divAnos", label: "Anos pagando", value: typeof m.anos_pagos === "number" ? `${m.anos_pagos}/5` : "sem dado" },
      { key: "divPayout", label: "Payout", value: pct(m.payout_pct, 0) },
      { key: "divRoe", label: "ROE", value: pct(m.roe_pct, 0) },
      {
        key: "divDivida",
        label: "Dív. líq./EBITDA",
        value: typeof m.div_liq_ebitda === "number" ? `${m.div_liq_ebitda.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}×` : m.setor === "Financial Services" ? "não se aplica" : "sem dado",
      },
    ];
  }
  const f = (m.fundamentos ?? {}) as Record<string, unknown>;
  const cv = typeof m.cv_proventos === "number" ? m.cv_proventos : null;
  return [
    { key: "divDy12", label: "DY 12m", value: pct(p.dy12) },
    { key: "fiiPagamentos", label: "Pagamentos", value: typeof f.pagamentos_12m === "number" ? `${f.pagamentos_12m}/12` : "sem dado" },
    { key: "divEstabilidade", label: "Estabilidade", value: cv == null ? "sem dado" : cv <= 0.05 ? "muito alta" : cv <= 0.1 ? "alta" : cv <= 0.2 ? "média" : "baixa" },
    { key: "fiiPvp", label: "P/VP", value: typeof f.p_vp === "number" ? f.p_vp.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "sem dado" },
    { key: "fiiVp12m", label: "VP 12m", value: pct(f.vp_12m_pct) },
    { key: "divSegmento", label: "Segmento", value: typeof f.segmento === "string" ? f.segmento : "sem dado" },
  ];
}

/** Posição da carteira que está no ranking de dividendos (etiqueta "Boa pagadora"). */
export type DividendPayer = { code: string; kind: DividendKind; rank: number; score: number | null; dy12: number | null; teto: number | null };

export function payerExplanation(p: DividendPayer, price: number | null | undefined): string {
  const st = ceilingSituation(price, p.teto);
  const dy = p.dy12 != null ? `${p.dy12.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "sem dado";
  const teto = p.teto != null ? `R$ ${p.teto.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "sem dado";
  return `${p.code} está em ${p.rank}º no ranking de dividendos (${p.kind === "acao" ? "ações" : "FIIs"}), nota ${p.score ?? "—"}: DY 12m ${dy}, preço teto ${teto}.${st ? ` ${st.label}.` : ""} Veja em Recomendações → Dividendos.`;
}
