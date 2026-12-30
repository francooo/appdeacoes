/**
 * Revisão da posição: "o que mudou desde a sua compra". Código puro (web e app via @shared).
 *
 * As duas fotos (dia da primeira compra × hoje) saem do mesmo histórico de preços,
 * calculadas do mesmo jeito. Os sinais e o risco mínimo são regras fixas: a IA pode
 * subir o risco, nunca baixar.
 */
import type { Tone } from "./format";
import type { SheetDividend } from "./stock-sheet";

// ----------------------------------------------------------------------------- tipos

/** Série diária (pregões válidos, em ordem de data). */
export type PriceSeries = { dates: string[]; close: number[]; high: (number | null)[]; low: (number | null)[]; volume: (number | null)[] };

export type Snapshot = {
  /** Pregão usado (o último até a data pedida). */
  date: string;
  price: number;
  ma20: number | null;
  ma50: number | null;
  ma200: number | null;
  above20: boolean | null;
  above50: boolean | null;
  above200: boolean | null;
  rsi14: number | null;
  /** ATR de 14 pregões em % do preço. */
  atrPct: number | null;
  /** Distância da máxima de 52 semanas, em % (0 = na máxima). */
  fromHigh52: number | null;
  /** Variação de 20 pregões da ação e do Ibovespa, em %, e a diferença (força relativa). */
  chg20: number | null;
  ibovChg20: number | null;
  rs20: number | null;
  /** Volume financeiro médio de 20 pregões, em R$. */
  liquidity: number | null;
};

export type RiskLevel = "baixo" | "moderado" | "alto";
export type SignalLevel = "alto" | "medio" | "positivo";
export type ReviewSignal = { key: string; level: SignalLevel; text: string };

export type ReviewAI = {
  risco: RiskLevel;
  resumo: string;
  mudou_para_pior: string[];
  mudou_para_melhor: string[];
  seguiu_igual: string[];
  tese_original_vale: "sim" | "parcialmente" | "nao" | "sem_tese";
  o_que_vigiar: string[];
};

export type ReviewAporte = { date: string; qty: number; price: number; resultPct: number | null; result: number | null; trendThen: string | null; rsiThen: number | null };

export type ReviewPeriod = {
  from: string;
  to: string;
  stockChg: number | null;
  ibovChg: number | null;
  /** CDI acumulado no período (estimado com a taxa diária do CDI atual). */
  cdiChg: number | null;
  /** Maior queda de um topo até um fundo desde a primeira compra, em %. */
  maxDrawdown: number | null;
  selicThen: number | null;
  selicNow: number | null;
  dividends: SheetDividend[];
  docs: { data: string; categoria: string; assunto: string | null; link: string; resumo: string | null }[];
  news: { titulo: string; veiculo: string | null; data: string | null; link: string }[];
};

export type ReviewThesis = {
  date: string;
  setup: string | null;
  score: number | null;
  tese: string | null;
  gatilho: string | null;
  riscos: string[];
  /** Situação hoje no swing: nota se está no ranking, null se saiu. */
  nowScore: number | null;
  nowInRanking: boolean;
};

export type ReviewFundamentals = {
  date: string;
  pe: number | null;
  pb: number | null;
  roe: number | null;
  netMargin: number | null;
  debtToEquity: number | null;
  dy12: number | null;
  targetMean: number | null;
};

export type PositionReview = {
  id: number;
  code: string;
  reviewDate: string;
  createdAt: string;
  openedAt: string;
  risk: RiskLevel;
  riskFloor: RiskLevel;
  price: number;
  avgPrice: number;
  compra: Snapshot;
  hoje: Snapshot;
  period: ReviewPeriod;
  aportes: ReviewAporte[];
  thesis: ReviewThesis | null;
  signals: ReviewSignal[];
  fundamentals: ReviewFundamentals | null;
  /** Fundamentos da revisão anterior (base de comparação), se houver. */
  prevFundamentals: ReviewFundamentals | null;
  ai: ReviewAI | null;
  model: string | null;
};

/** Resumo para a lista da Carteira (etiqueta da última revisão). */
export type ReviewBadge = { code: string; risk: RiskLevel; reviewDate: string; resumo?: string | null };

// ----------------------------------------------------------------------------- textos

export const RISK_INFO: Record<RiskLevel, { label: string; tone: Tone }> = {
  baixo: { label: "Risco baixo", tone: "su" },
  moderado: { label: "Risco moderado", tone: "ne" },
  alto: { label: "Risco alto", tone: "dn" },
};

export const THESIS_LABEL: Record<ReviewAI["tese_original_vale"], string> = {
  sim: "A tese da compra continua valendo",
  parcialmente: "A tese da compra vale em parte",
  nao: "A tese da compra não vale mais",
  sem_tese: "Compra sem tese registrada",
};

const ORDER: RiskLevel[] = ["baixo", "moderado", "alto"];
export const maxRisk = (a: RiskLevel, b: RiskLevel): RiskLevel => (ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b);

/** "acima da MM20 e MM50, abaixo da MM200". */
export function trendText(s: Snapshot): string | null {
  const parts: [string, boolean | null][] = [
    ["MM20", s.above20],
    ["MM50", s.above50],
    ["MM200", s.above200],
  ];
  const up = parts.filter(([, v]) => v === true).map(([k]) => k);
  const down = parts.filter(([, v]) => v === false).map(([k]) => k);
  if (!up.length && !down.length) return null;
  const join = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : l[0]);
  return [up.length ? `acima da ${join(up)}` : null, down.length ? `abaixo da ${join(down)}` : null].filter(Boolean).join(", ");
}

// ----------------------------------------------------------------------------- cálculo

const r2 = (v: number) => Math.round(v * 100) / 100;
const avg = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const pctChange = (a: number | null | undefined, b: number | null | undefined) => (a != null && b != null && b !== 0 ? r2((a / b - 1) * 100) : null);

/** Índice do último pregão até a data (inclusive); -1 se não houver. */
export function indexAt(dates: string[], date: string): number {
  let i = -1;
  for (let k = 0; k < dates.length && dates[k] <= date; k++) i = k;
  return i;
}

/** Foto técnica no último pregão até `date`. */
export function snapshotAt(h: PriceSeries, ibov: PriceSeries | null, date: string): Snapshot | null {
  const i = indexAt(h.dates, date);
  if (i < 0) return null;
  const c = h.close;
  const price = c[i];
  const ma = (n: number) => (i + 1 >= n ? r2(avg(c.slice(i + 1 - n, i + 1)) as number) : null);
  const ma20 = ma(20);
  const ma50 = ma(50);
  const ma200 = ma(200);

  let rsi14: number | null = null;
  if (i >= 14) {
    let up = 0;
    let down = 0;
    for (let k = i - 13; k <= i; k++) {
      const d = c[k] - c[k - 1];
      if (d > 0) up += d;
      else down -= d;
    }
    rsi14 = down === 0 ? 100 : r2(100 - 100 / (1 + up / down));
  }

  let atrPct: number | null = null;
  if (i >= 14) {
    const trs: number[] = [];
    for (let k = i - 13; k <= i; k++) {
      const hi = h.high[k] ?? c[k];
      const lo = h.low[k] ?? c[k];
      const pc = c[k - 1];
      trs.push(Math.max(hi - lo, Math.abs(hi - pc), Math.abs(lo - pc)));
    }
    atrPct = r2(((avg(trs) as number) / price) * 100);
  }

  const high52 = Math.max(...c.slice(Math.max(0, i - 251), i + 1));
  const chg20 = i >= 20 ? pctChange(price, c[i - 20]) : null;
  let ibovChg20: number | null = null;
  if (ibov) {
    const j = indexAt(ibov.dates, h.dates[i]);
    if (j >= 20) ibovChg20 = pctChange(ibov.close[j], ibov.close[j - 20]);
  }
  const fin = c
    .slice(Math.max(0, i - 19), i + 1)
    .map((x, k) => x * (h.volume[Math.max(0, i - 19) + k] ?? 0))
    .filter((x) => x > 0);

  return {
    date: h.dates[i],
    price: r2(price),
    ma20,
    ma50,
    ma200,
    above20: ma20 == null ? null : price >= ma20,
    above50: ma50 == null ? null : price >= ma50,
    above200: ma200 == null ? null : price >= ma200,
    rsi14,
    atrPct,
    fromHigh52: pctChange(price, high52),
    chg20,
    ibovChg20,
    rs20: chg20 != null && ibovChg20 != null ? r2(chg20 - ibovChg20) : null,
    liquidity: fin.length ? Math.round(avg(fin) as number) : null,
  };
}

/** Maior queda (topo → fundo) desde a data, em % (negativo). */
export function maxDrawdownSince(h: PriceSeries, from: string): number | null {
  const start = indexAt(h.dates, from);
  if (start < 0) return null;
  let peak = h.close[start];
  let worst = 0;
  for (let k = start; k < h.close.length; k++) {
    peak = Math.max(peak, h.close[k]);
    worst = Math.min(worst, h.close[k] / peak - 1);
  }
  return r2(worst * 100);
}

export type SignalInput = {
  compra: Snapshot;
  hoje: Snapshot;
  price: number;
  avgPrice: number;
  plan: { stop: number | null; alvo1: number | null; prazo_pregoes: number } | null;
  tradingDays: number | null;
  /** Pregões desde o início do prazo (renovação do plano); sem isso, usa tradingDays. */
  prazoDays?: number | null;
  thesis: ReviewThesis | null;
};

const brl = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`;
const pct = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")}%`;

/** Sinais objetivos, do mais grave ao positivo. */
export function reviewSignals(x: SignalInput): ReviewSignal[] {
  const out: ReviewSignal[] = [];
  const { compra, hoje, plan } = x;
  const fromAvg = pctChange(x.price, x.avgPrice);

  if (plan?.stop != null && x.price <= plan.stop) {
    out.push({ key: "stop", level: "alto", text: `Preço (${brl(x.price)}) no stop do plano ou abaixo dele (${brl(plan.stop)}).` });
  }
  if (fromAvg != null && compra.atrPct != null && fromAvg < -2 * compra.atrPct) {
    out.push({
      key: "queda_atr",
      level: "alto",
      text: `Queda de ${pct(fromAvg)} sobre o preço médio, mais que 2× a oscilação diária normal na compra (ATR ${compra.atrPct.toFixed(1).replace(".", ",")}%).`,
    });
  }
  if (compra.above200 === true && hoje.above200 === false) {
    out.push({ key: "mm200", level: "alto", text: "Perdeu a média de 200 pregões (tendência de longo prazo), que estava acima na compra." });
  }
  if (compra.above50 === true && hoje.above50 === false) {
    out.push({ key: "mm50", level: "medio", text: "Perdeu a média de 50 pregões, que estava acima na compra." });
  }
  if (compra.rs20 != null && hoje.rs20 != null && compra.rs20 >= 0 && hoje.rs20 < 0) {
    out.push({ key: "rs", level: "medio", text: `Passou a render menos que o Ibovespa em 20 pregões (${pct(hoje.rs20)}; na compra, ${pct(compra.rs20)}).` });
  }
  if (x.thesis && !x.thesis.nowInRanking) {
    out.push({ key: "swing_saiu", level: "medio", text: "Saiu do ranking do swing, onde estava quando o plano foi feito." });
  }
  if (compra.liquidity != null && hoje.liquidity != null && hoje.liquidity < compra.liquidity * 0.5) {
    out.push({ key: "liquidez", level: "medio", text: "A liquidez caiu para menos da metade da que havia na compra." });
  }
  const alvo1 = plan?.alvo1 != null && x.price >= plan.alvo1;
  const prazoDays = x.prazoDays ?? x.tradingDays;
  if (plan && prazoDays != null && prazoDays > plan.prazo_pregoes && !alvo1) {
    out.push({ key: "prazo", level: "medio", text: `Prazo do plano (${plan.prazo_pregoes} pregões) passou sem chegar ao alvo 1.` });
  }

  if (alvo1 && plan?.alvo1 != null) out.push({ key: "alvo1", level: "positivo", text: `Alvo 1 do plano (${brl(plan.alvo1)}) atingido.` });
  if (compra.above50 === false && hoje.above50 === true) out.push({ key: "mm50_volta", level: "positivo", text: "Voltou para cima da média de 50 pregões." });
  if (compra.rs20 != null && hoje.rs20 != null && hoje.rs20 > compra.rs20 + 2 && hoje.rs20 >= 0) {
    out.push({ key: "rs_melhor", level: "positivo", text: `Rendendo mais que o Ibovespa em 20 pregões (${pct(hoje.rs20)}).` });
  }
  if (fromAvg != null && fromAvg > 0) out.push({ key: "lucro", level: "positivo", text: `Acima do preço médio (${pct(fromAvg)}).` });
  return out;
}

/** Risco mínimo pelas regras: algum sinal alto → alto; algum médio → moderado; senão baixo. */
export function riskFloor(signals: ReviewSignal[]): RiskLevel {
  if (signals.some((s) => s.level === "alto")) return "alto";
  if (signals.some((s) => s.level === "medio")) return "moderado";
  return "baixo";
}

/** Linhas "na compra × hoje" (melhor = verde, pior = vermelho). */
export type CompareRow = { key: string; label: string; then: string; now: string; better: boolean | null };

export function compareRows(a: Snapshot, b: Snapshot): CompareRow[] {
  const f = (v: number | null, d = 2) => (v == null ? "—" : v.toFixed(d).replace(".", ","));
  const p = (v: number | null) => (v == null ? "—" : pct(v));
  const cmp = (x: number | null, y: number | null, higherIsBetter: boolean) =>
    x == null || y == null || Math.abs(y - x) < 1e-9 ? null : higherIsBetter ? y > x : y < x;
  const trendScore = (s: Snapshot) => [s.above20, s.above50, s.above200].filter((v) => v === true).length;
  return [
    { key: "preco", label: "Preço", then: `R$ ${f(a.price)}`, now: `R$ ${f(b.price)}`, better: cmp(a.price, b.price, true) },
    { key: "tendencia", label: "Tendência (médias)", then: trendText(a) ?? "—", now: trendText(b) ?? "—", better: cmp(trendScore(a), trendScore(b), true) },
    { key: "rsi", label: "RSI 14", then: f(a.rsi14, 0), now: f(b.rsi14, 0), better: null },
    { key: "atr", label: "Volatilidade (ATR)", then: a.atrPct == null ? "—" : `${f(a.atrPct, 1)}%`, now: b.atrPct == null ? "—" : `${f(b.atrPct, 1)}%`, better: cmp(a.atrPct, b.atrPct, false) },
    { key: "rs", label: "Força relativa 20d", then: p(a.rs20), now: p(b.rs20), better: cmp(a.rs20, b.rs20, true) },
    { key: "max52", label: "Distância da máx. 52 sem.", then: p(a.fromHigh52), now: p(b.fromHigh52), better: cmp(a.fromHigh52, b.fromHigh52, true) },
    {
      key: "liquidez",
      label: "Liquidez média",
      then: a.liquidity == null ? "—" : `R$ ${(a.liquidity / 1e6).toFixed(1).replace(".", ",")} mi`,
      now: b.liquidity == null ? "—" : `R$ ${(b.liquidity / 1e6).toFixed(1).replace(".", ",")} mi`,
      better: cmp(a.liquidity, b.liquidity, true),
    },
  ];
}

/** Resultado de cada aporte com o preço de agora e o contexto técnico do dia. */
export function aporteRows(
  buys: { qty: number; price: number; traded_at: string }[],
  price: number,
  snapshotOf: (date: string) => Snapshot | null,
): ReviewAporte[] {
  return buys.map((b) => {
    const s = snapshotOf(b.traded_at);
    return {
      date: b.traded_at,
      qty: b.qty,
      price: b.price,
      resultPct: pctChange(price, b.price),
      result: r2((price - b.price) * b.qty),
      trendThen: s ? trendText(s) : null,
      rsiThen: s?.rsi14 ?? null,
    };
  });
}

/** Lê o JSON da IA, garantindo que o risco não fique abaixo do mínimo das regras. */
export function parseReviewAI(raw: unknown, floor: RiskLevel): ReviewAI | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, 6) : []);
  const risco = (["baixo", "moderado", "alto"] as const).find((r) => r === o.risco) ?? floor;
  const tese = (["sim", "parcialmente", "nao", "sem_tese"] as const).find((t) => t === o.tese_original_vale) ?? "sem_tese";
  const resumo = typeof o.resumo === "string" ? o.resumo.trim() : "";
  if (!resumo) return null;
  return {
    risco: maxRisk(risco, floor),
    resumo,
    mudou_para_pior: list(o.mudou_para_pior),
    mudou_para_melhor: list(o.mudou_para_melhor),
    seguiu_igual: list(o.seguiu_igual),
    tese_original_vale: tese,
    o_que_vigiar: list(o.o_que_vigiar),
  };
}
