/**
 * Ficha de uma ação ou fundo da B3 que NÃO está na análise diária da IA.
 * Tipos e textos puros (web e app via @shared); a coleta fica em stock-sheet-server.ts.
 */
import { fmtCompact, fmtDecimal, fmtPct, fmtPctAbs, fmtPrice, posNegClass } from "./format";
import type { TickerType } from "./ticker-search";
import type { CompanyInfo, CompanySummary, DailyBar } from "./types";

export type SheetDividend = { date: string; value: number };

export type StockSheet = {
  code: string;
  name: string | null;
  type: TickerType | null;
  currency: string;
  price: number | null;
  prevClose: number | null;
  /** Variação do dia em %. */
  change: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  volume: number | null;
  high52: number | null;
  low52: number | null;
  /** Momento da cotação (ISO). */
  asOf: string | null;
  /** Variações em % (5, 20 e 60 pregões, 12 meses). */
  chg: { d5: number | null; d20: number | null; d60: number | null; y1: number | null };
  /** Volume financeiro médio de 20 pregões, em R$. */
  liquidity: number | null;
  /** Proventos de 12 meses por ação/cota (R$), número de pagamentos e DY em %. */
  div12: number | null;
  divCount12: number;
  /** false = os pagamentos não vieram no histórico e o total é o de 12 meses do Yahoo. */
  divFromEvents: boolean;
  dy12: number | null;
  /** Proventos dos últimos 24 meses, mais recente primeiro. */
  dividends: SheetDividend[];
  /** Fundamentos do Yahoo (null em ETF e quando o Yahoo não responde). */
  info: CompanyInfo | null;
  /** Extras do Yahoo que o CompanyInfo não tem. */
  extra: { eps: number | null; bvps: number | null; payout: number | null; ebitdaMargin: number | null; beta: number | null };
  /** Resumo em pt-BR (company_profiles), quando a empresa já teve perfil gerado. */
  summary: CompanySummary | null;
  /** Pregões para o gráfico (até 1 ano). */
  bars: DailyBar[];
};

export type SheetRow = { label: string; value: string; hint?: string; cls?: string };

const money = (v: number | null) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};

/** Desempenho do papel (cotação e liquidez). */
export function sheetPerformance(s: StockSheet): SheetRow[] {
  return [
    { label: "Var. 5 pregões", value: fmtPct(s.chg.d5), cls: posNegClass(s.chg.d5) },
    { label: "Var. 20 pregões", value: fmtPct(s.chg.d20), cls: posNegClass(s.chg.d20) },
    { label: "Var. 60 pregões", value: fmtPct(s.chg.d60), cls: posNegClass(s.chg.d60) },
    { label: "Var. 12 meses", value: fmtPct(s.chg.y1), cls: posNegClass(s.chg.y1) },
    { label: "Máx. 52 sem.", value: fmtPrice(s.high52) },
    { label: "Mín. 52 sem.", value: fmtPrice(s.low52) },
    { label: "Volume do dia", value: fmtCompact(s.volume) },
    {
      label: "Liquidez média",
      value: s.liquidity == null ? "—" : `R$ ${fmtCompact(s.liquidity)}/dia`,
      hint: "Média do volume financeiro dos últimos 20 pregões. Abaixo de R$ 1 mi/dia, comprar e vender pode ser difícil.",
    },
  ].filter((r) => r.value !== "—");
}

/** Indicadores fundamentalistas que existirem (o Yahoo nem sempre traz todos). */
export function sheetIndicators(s: StockSheet): SheetRow[] {
  const i = s.info;
  const rows: SheetRow[] = [
    {
      label: "Dividend yield 12m",
      value: fmtPctAbs(s.dy12),
      hint: "Proventos pagos nos últimos 12 meses ÷ preço de agora (calculado com o histórico de proventos do Yahoo).",
    },
  ];
  const isFund = s.type != null && s.type !== "acao" && s.type !== "unit";
  if (i && isFund) {
    // Fundo não tem lucro por ação: P/L, LPA, ROE e margens do Yahoo não fazem sentido aqui.
    rows.push(
      { label: "P/VP", value: fmtDecimal(i.pb, 2), hint: "Preço da cota ÷ valor patrimonial da cota. Abaixo de 1, a cota sai por menos que o patrimônio." },
      { label: "VP por cota", value: money(s.extra.bvps), hint: "Valor patrimonial por cota informado ao Yahoo." },
    );
  } else if (i) {
    const cap = fmtCompact(i.market_cap);
    rows.push(
      { label: "Valor de mercado", value: cap === "—" ? cap : `R$ ${cap}`, hint: "Quanto a bolsa diz que a empresa inteira vale hoje." },
      { label: "P/L", value: fmtDecimal(i.pe, 1), hint: "Preço ÷ lucro por ação: quantos anos de lucro atual a ação custa." },
      { label: "P/VP", value: fmtDecimal(i.pb, 2), hint: "Preço ÷ patrimônio por ação. Abaixo de 1, vale menos que o patrimônio contábil." },
      { label: "LPA", value: money(s.extra.eps), hint: "Lucro por ação nos últimos 12 meses." },
      { label: "VPA", value: money(s.extra.bvps), hint: "Patrimônio (valor contábil) por ação." },
      { label: "ROE", value: fmtPctAbs(i.roe, 1), hint: "Lucro ÷ patrimônio em 12 meses: quanto rende o capital dos sócios." },
      { label: "Margem líquida", value: fmtPctAbs(i.net_margin, 1), hint: "Quanto sobra de lucro a cada R$ 100 de receita." },
      { label: "Margem EBITDA", value: fmtPctAbs(s.extra.ebitdaMargin, 1), hint: "Resultado operacional antes de juros, impostos e depreciação ÷ receita." },
      {
        label: "Dívida / patrimônio",
        value: i.debt_to_equity == null ? "—" : `${fmtDecimal(i.debt_to_equity, 2)}×`,
        hint: "Dívida total ÷ patrimônio. Acima de 1×, deve mais do que o capital dos sócios.",
        cls: i.debt_to_equity != null && i.debt_to_equity > 1.5 ? "neg" : undefined,
      },
      { label: "Payout", value: fmtPctAbs(s.extra.payout, 0), hint: "Parte do lucro paga como proventos." },
      {
        label: "Cresc. da receita",
        value: fmtPct(i.revenue_growth, 1),
        hint: "Receita do último trimestre contra o mesmo trimestre do ano anterior.",
        cls: posNegClass(i.revenue_growth),
      },
      { label: "Beta", value: fmtDecimal(s.extra.beta, 2), hint: "Quanto a ação oscila em relação ao mercado: acima de 1, oscila mais." },
      { label: "Preço-alvo médio", value: money(i.target_mean), hint: "Média dos preços-alvo dos analistas (Yahoo Finance)." },
    );
  }
  return rows.filter((r) => r.value !== "—");
}

/** Aviso sobre a qualidade dos números conforme o tipo do papel. */
export function sheetCaveat(s: StockSheet): string | null {
  if (s.type === "unit") return "Em units, o Yahoo pode misturar valores por ação e por unit: confira P/L e LPA no RI da empresa.";
  if (s.type && s.type !== "acao") return "Fundos não têm lucro por ação nem P/L: veja o DY, os proventos e o relatório gerencial do fundo.";
  return null;
}
