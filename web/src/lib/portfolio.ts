/**
 * Carteira (playbook): posição, plano de faixas e orientação de cada ação.
 * Regras fixas, sem IA. Código puro: a web e o app usam o mesmo arquivo via @shared.
 */
import { fmtPrice, type Tone } from "./format";

export type TradeSide = "compra" | "venda";

export type Trade = {
  id: number;
  code: string;
  side: TradeSide;
  qty: number;
  price: number;
  /** Dia do pregão da operação ("2026-12-08"). */
  traded_at: string;
  note: string | null;
  revoked_at: string | null;
};

export type PlanOrigin = "swing" | "volatilidade" | "manual";

export type PortfolioPlan = {
  code: string;
  stop: number | null;
  alvo1: number | null;
  alvo2: number | null;
  /** Preço do gatilho de reforço (do swing), quando houver. */
  gatilho_reforco: number | null;
  prazo_pregoes: number;
  origem: PlanOrigin;
  plano_de: string | null;
  /** Início da contagem do prazo (renovação do plano); null = desde a 1ª compra do ciclo. */
  prazo_desde?: string | null;
  updated_at?: string;
};

export const DEFAULT_PRAZO = 15;
export const PLAN_ORIGIN_LABELS: Record<PlanOrigin, string> = {
  swing: "Plano do swing",
  volatilidade: "Sugerido pela volatilidade",
  manual: "Definido por você",
};

const ok = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
const round2 = (v: number) => Math.round(v * 100) / 100;

// ----------------------------------------------------------------------------- posição

export type Position = {
  code: string;
  /** Quantidade em carteira agora. */
  qty: number;
  /** Preço médio das compras do ciclo atual (vendas não mudam o médio). */
  avgPrice: number | null;
  /** qty × preço médio. */
  invested: number;
  /** Lucro (ou prejuízo) já realizado nas vendas, em R$. */
  realized: number;
  /** Primeira compra do ciclo atual (para contar os dias na operação). */
  openedAt: string | null;
  /** Data da última operação. */
  lastTradeAt: string | null;
  /** Compras do ciclo atual, em ordem de data (cada lote com o seu preço). */
  buys: { qty: number; price: number; traded_at: string }[];
  /** Ações já vendidas no ciclo atual (realização parcial). */
  soldInCycle: number;
};

/**
 * Consolida os lançamentos válidos (sem revoked_at), em ordem de data.
 * Quando a quantidade volta a zero o ciclo fecha: a próxima compra começa um
 * preço médio novo. Lança erro se uma venda passar da quantidade em carteira.
 */
export function position(code: string, trades: Trade[]): Position {
  const valid = trades
    .filter((t) => !t.revoked_at && t.code === code)
    .sort((a, b) => a.traded_at.localeCompare(b.traded_at) || a.id - b.id);
  let qty = 0;
  let avg = 0;
  let realized = 0;
  let openedAt: string | null = null;
  let buys: Position["buys"] = [];
  let sold = 0;
  for (const t of valid) {
    if (t.side === "compra") {
      if (qty === 0) {
        openedAt = t.traded_at;
        buys = [];
        sold = 0;
      }
      buys.push({ qty: t.qty, price: t.price, traded_at: t.traded_at });
      avg = (avg * qty + t.price * t.qty) / (qty + t.qty);
      qty += t.qty;
    } else {
      if (t.qty > qty) throw new Error(`Venda de ${t.qty} ${code} em ${t.traded_at} maior que a posição (${qty}).`);
      realized += (t.price - avg) * t.qty;
      qty -= t.qty;
      sold += t.qty;
      if (qty === 0) {
        avg = 0;
        openedAt = null;
      }
    }
  }
  return {
    code,
    qty,
    avgPrice: qty > 0 ? avg : null,
    invested: qty * avg,
    realized: round2(realized),
    openedAt,
    lastTradeAt: valid.at(-1)?.traded_at ?? null,
    buys: qty > 0 ? buys : [],
    soldInCycle: qty > 0 ? sold : 0,
  };
}

/** "1 × R$ 17,55 em 08/12 · 1 × R$ 17,27 em 11/12": as compras que formam o preço médio. */
export function buysSummary(buys: Position["buys"]): string {
  return buys
    .map((b) => `${b.qty.toLocaleString("pt-BR")} × R$ ${fmtPrice(b.price)} em ${b.traded_at.slice(8, 10)}/${b.traded_at.slice(5, 7)}`)
    .join(" · ");
}

/** Pregões (dias úteis, sem contar feriados) entre duas datas "AAAA-MM-DD", sem o primeiro dia. */
export function tradingDaysBetween(from: string, to: string): number {
  const d = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  let n = 0;
  while (d < end) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}

/** Dia em que o prazo do plano começou a contar: a renovação, se houver, senão a 1ª compra do ciclo. */
export function prazoStart(openedAt: string | null, plan: Pick<PortfolioPlan, "prazo_desde"> | null): string | null {
  if (!openedAt) return null;
  const desde = plan?.prazo_desde ?? null;
  return desde && desde > openedAt ? desde : openedAt;
}

/** Data (dd/mm) em que o prazo vence, contando dias úteis (sem feriados) a partir do início. */
export function prazoDue(start: string, prazo: number): string {
  const d = new Date(`${start}T12:00:00Z`);
  let n = 0;
  while (n < prazo) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Prévia do plano renovado (prazo vencido), igual na web e no app. */
export type RenewPreview = {
  code: string;
  /** Preço de hoje usado no cálculo. */
  price: number;
  plan: PortfolioPlan;
  /** Dia (dd/mm) em que o prazo novo vence. */
  due: string;
  /** De onde vêm as faixas novas. */
  base: "swing" | "volatilidade" | "manual";
  note: string;
};

// ----------------------------------------------------------------------------- plano sugerido

export type Candle = { high: number; low: number; close: number };

/** ATR de 14 dias no mesmo cálculo do screener (média de Wilder, alpha 1/14). */
export function atr14(candles: Candle[]): number | null {
  if (candles.length < 15) return null;
  let atr: number | null = null;
  candles.forEach((c, i) => {
    const prev = i > 0 ? candles[i - 1].close : null;
    const tr = prev == null ? c.high - c.low : Math.max(c.high - c.low, Math.abs(c.high - prev), Math.abs(c.low - prev));
    atr = atr == null ? tr : atr + (tr - atr) / 14;
  });
  return atr;
}

/**
 * Faixas pela volatilidade, com a regra do screener (b3/swing_screener.py):
 * stop = maior entre a mínima de 10 dias e preço − 2×ATR (mínimo de 1,5% de
 * distância; senão preço − 1,5×ATR); alvos de 2R e 3R.
 */
export function volatilityPlan(code: string, price: number, candles: Candle[], today: string): PortfolioPlan | null {
  const atr = atr14(candles);
  if (atr == null || !(price > 0)) return null;
  const low10 = Math.min(...candles.slice(-10).map((c) => c.low));
  let stop = Math.max(low10, price - 2 * atr);
  if ((price - stop) / price < 0.015) stop = price - 1.5 * atr;
  const risk = price - stop;
  if (!(risk > 0)) return null;
  return {
    code,
    stop: round2(stop),
    alvo1: round2(price + 2 * risk),
    alvo2: round2(price + 3 * risk),
    gatilho_reforco: null,
    prazo_pregoes: DEFAULT_PRAZO,
    origem: "volatilidade",
    plano_de: today,
  };
}

/** Plano copiado do swing do dia (stop, alvos e gatilho). */
export function swingPlan(
  code: string,
  pick: { stop: number | null; target: number | null; target2: number | null; metrics?: unknown },
  trigger: number | null,
): PortfolioPlan | null {
  if (!ok(pick.stop) || !ok(pick.target)) return null;
  return {
    code,
    stop: round2(pick.stop),
    alvo1: round2(pick.target),
    alvo2: ok(pick.target2) ? round2(pick.target2) : null,
    gatilho_reforco: ok(trigger) ? round2(trigger) : null,
    prazo_pregoes: DEFAULT_PRAZO,
    origem: "swing",
    plano_de: (pick.metrics as { date?: string } | null)?.date ?? null,
  };
}

// ----------------------------------------------------------------------------- orientação

export type StatusKey = "stop" | "alvo2" | "alvo1" | "reforco" | "prazo" | "manter" | "sem_preco";

export type PositionStatus = {
  key: StatusKey;
  label: string;
  tone: Tone;
  detail: string;
  /** Próxima faixa acima do preço (alvo 1 ou alvo 2) e quanto falta. */
  next: { label: string; price: number; distPct: number } | null;
  /** Distância até o stop, em % (negativo = abaixo). */
  stopDistPct: number | null;
  /** Posição do preço entre o stop (0) e o alvo 2 (1), para a barra. */
  progress: number | null;
};

/** Estados que geram aviso no celular quando a orientação muda para eles. */
export const ALERT_KEYS: StatusKey[] = ["stop", "alvo1", "alvo2", "reforco", "prazo"];

const brl = (v: number) => `R$ ${fmtPrice(v)}`;
const pct = (v: number) => `${v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/**
 * Orientação da posição ao preço de agora, na ordem de prioridade:
 * stop → alvo 2 → alvo 1 → momento de reforço → prazo vencido → manter.
 * `reinforce` = a ação está no swing de hoje com gatilho "Momento de entrada"
 * e abaixo da entrada máxima (calculado com triggerState/maxEntry de swing.ts).
 */
export function positionStatus(
  pos: Position,
  plan: PortfolioPlan | null,
  price: number | null | undefined,
  opts: { today: string; reinforce?: boolean } ,
): PositionStatus {
  const base = { next: null, stopDistPct: null, progress: null } as const;
  if (!ok(price) || pos.qty <= 0) {
    return { ...base, key: "sem_preco", label: "Sem cotação", tone: "ne", detail: "Cotação indisponível agora: não dá para conferir as faixas." };
  }
  const stop = plan?.stop ?? null;
  const a1 = plan?.alvo1 ?? null;
  const a2 = plan?.alvo2 ?? null;
  const stopDistPct = ok(stop) ? ((price - stop) / price) * 100 : null;
  const nextLevel = ok(a1) && price < a1 ? { label: "Alvo 1", price: a1 } : ok(a2) && price < a2 ? { label: "Alvo 2", price: a2 } : null;
  const next = nextLevel ? { ...nextLevel, distPct: ((nextLevel.price - price) / price) * 100 } : null;
  const top = ok(a2) ? a2 : a1;
  const progress = ok(stop) && ok(top) && top > stop ? Math.min(1, Math.max(0, (price - stop) / (top - stop))) : null;
  const common = { next, stopDistPct, progress };
  const avg = pos.avgPrice ?? price;
  const result = ((price - avg) / avg) * 100;

  if (ok(stop) && price <= stop) {
    return {
      ...common,
      key: "stop",
      label: "Stop atingido: vender",
      tone: "dn",
      detail: `O preço (${brl(price)}) chegou ao stop de ${brl(stop)}. O plano manda encerrar para limitar a perda (${pct(result)} sobre o preço médio).`,
    };
  }
  if (ok(a2) && price >= a2) {
    return {
      ...common,
      key: "alvo2",
      label: "Alvo 2 atingido: vender o restante",
      tone: "su",
      detail: `O preço (${brl(price)}) passou do alvo 2 de ${brl(a2)}: o plano completo foi cumprido (${pct(result)} sobre o preço médio).`,
    };
  }
  if (ok(a1) && price >= a1) {
    return {
      ...common,
      key: "alvo1",
      label: "Alvo 1 atingido: realizar parcial",
      tone: "su",
      detail: `O preço (${brl(price)}) passou do alvo 1 de ${brl(a1)}. Venda parte (ex.: metade) e suba o stop para o preço médio (${brl(avg)}) para não devolver o ganho.${ok(a2) ? ` Próxima faixa: alvo 2 em ${brl(a2)}.` : ""}`,
    };
  }
  if (opts.reinforce) {
    return {
      ...common,
      key: "reforco",
      label: "Momento de reforço",
      tone: "up",
      detail: "A ação está no swing de hoje com o gatilho de entrada atingido e ainda abaixo da entrada máxima. Se quiser aumentar a posição, este é o ponto do plano; o gatilho é de fechamento, confirme perto das 17h.",
    };
  }
  const start = prazoStart(pos.openedAt, plan);
  const elapsed = start ? tradingDaysBetween(start, opts.today) : null;
  if (plan && elapsed != null && elapsed > plan.prazo_pregoes) {
    return {
      ...common,
      key: "prazo",
      label: "Prazo vencido: reavaliar",
      tone: "ne",
      detail: `Passaram ${elapsed} pregões (o plano previa ${plan.prazo_pregoes}) sem atingir o stop nem o alvo: a tese não se confirmou no prazo. Decida entre renovar o plano (novas faixas a partir do preço de hoje) ou encerrar a posição.`,
    };
  }
  const parts = [
    next ? `faltam ${brl(next.price - price)} (${pct(next.distPct)}) para o ${next.label.toLowerCase()} em ${brl(next.price)}` : null,
    ok(stop) ? `o stop está ${Math.abs(stopDistPct ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% abaixo, em ${brl(stop)}` : "sem stop definido",
  ].filter(Boolean);
  return { ...common, key: "manter", label: "Manter", tone: "ne", detail: `Dentro do plano: ${parts.join("; ")}.` };
}

// ----------------------------------------------------------------------------- 52 semanas

export type Range52Event = "nova_maxima" | "nova_minima" | "perto_maxima" | "perto_minima";

export type Range52 = {
  /** Mínima e máxima do ano, já contando o preço de agora. */
  min: number;
  max: number;
  evento: Range52Event | null;
};

/** Distância (em %) para contar como "perto" da máxima ou da mínima do ano. */
export const RANGE52_NEAR_PCT = 2;

export const RANGE52_LABELS: Record<Range52Event, string> = {
  nova_maxima: "Nova máxima do ano",
  nova_minima: "Nova mínima do ano",
  perto_maxima: "Perto da máxima do ano",
  perto_minima: "Perto da mínima do ano",
};

/**
 * Compara o preço de agora com a máxima e a mínima dos 12 meses anteriores
 * (sem o pregão de hoje). Passou da máxima: nova máxima; a até 2% dela: perto.
 */
export function range52Event(price: number | null, prev: { min: number; max: number } | null): Range52 | null {
  if (!ok(price) || !prev || !ok(prev.min) || !ok(prev.max) || prev.min <= 0) return null;
  const min = Math.min(prev.min, price);
  const max = Math.max(prev.max, price);
  let evento: Range52Event | null = null;
  if (price > prev.max) evento = "nova_maxima";
  else if (price < prev.min) evento = "nova_minima";
  else if (price >= prev.max * (1 - RANGE52_NEAR_PCT / 100)) evento = "perto_maxima";
  else if (price <= prev.min * (1 + RANGE52_NEAR_PCT / 100)) evento = "perto_minima";
  return { min: round2(min), max: round2(max), evento };
}

export const RANGE52_TONES: Record<Range52Event, Tone> = {
  nova_maxima: "up",
  nova_minima: "dn",
  perto_maxima: "ne",
  perto_minima: "ne",
};

/** Texto do balão das 52 semanas, com os números da própria ação. */
export function range52Explanation(code: string, price: number | null, r: Range52 | null): string {
  if (!r || !ok(price)) return "Sem histórico de 12 meses ou sem cotação agora: não dá para comparar com a máxima e a mínima do ano.";
  const pos = r.max > r.min ? Math.round(((price - r.min) / (r.max - r.min)) * 100) : 50;
  const base = `Nos últimos 12 meses, ${code} fechou entre R$ ${fmtPrice(r.min)} e R$ ${fmtPrice(r.max)}. Agora está em R$ ${fmtPrice(price)}, a ${pos}% do caminho entre a mínima e a máxima.`;
  const extra: Record<Range52Event, string> = {
    nova_maxima: " Passou da maior cotação do ano: sinal de força, mas também de preço esticado. Confira se o plano manda realizar.",
    nova_minima: " Caiu abaixo da menor cotação do ano: sinal de fraqueza. Confira o stop do plano.",
    perto_maxima: ` Está a menos de ${RANGE52_NEAR_PCT}% da máxima do ano.`,
    perto_minima: ` Está a menos de ${RANGE52_NEAR_PCT}% da mínima do ano.`,
  };
  return base + (r.evento ? extra[r.evento] : "") + " Fonte: Yahoo Finance; não é recomendação.";
}

// ----------------------------------------------------------------------------- resumo

export type PositionView = Position & {
  plan: PortfolioPlan | null;
  price: number | null;
  /** Momento da cotação (ISO). */
  quoteTime: string | null;
  marketValue: number | null;
  /** Resultado em aberto, em R$ e %. */
  openResult: number | null;
  openResultPct: number | null;
  /** Pregões e semanas desde a primeira compra do ciclo. */
  tradingDays: number | null;
  weeks: number | null;
  /** Início do prazo do plano e pregões contados desde ele. */
  prazoStart: string | null;
  prazoDays: number | null;
  status: PositionStatus;
  /** Máxima e mínima de 52 semanas; null sem cotação ou sem histórico. */
  range52: Range52 | null;
  /** Quanto vender ou comprar agora (regra do 1% de risco); calculado com o capital da carteira. */
  sizing?: SizeAction | null;
};

export function viewPosition(
  pos: Position,
  plan: PortfolioPlan | null,
  quote: { price: number; time: string } | null,
  opts: { today: string; reinforce?: boolean; prev52?: { min: number; max: number } | null },
): PositionView {
  const price = quote?.price ?? null;
  const days = pos.openedAt ? tradingDaysBetween(pos.openedAt, opts.today) : null;
  const marketValue = ok(price) ? price * pos.qty : null;
  const openResult = marketValue != null ? marketValue - pos.invested : null;
  return {
    ...pos,
    plan,
    price,
    quoteTime: quote?.time ?? null,
    marketValue,
    openResult,
    openResultPct: openResult != null && pos.invested > 0 ? (openResult / pos.invested) * 100 : null,
    tradingDays: days,
    weeks: days != null ? Math.round((days / 5) * 10) / 10 : null,
    prazoStart: prazoStart(pos.openedAt, plan),
    prazoDays: (() => {
      const st = prazoStart(pos.openedAt, plan);
      return st ? tradingDaysBetween(st, opts.today) : null;
    })(),
    status: positionStatus(pos, plan, price, opts),
    range52: range52Event(price, opts.prev52 ?? null),
  };
}

// ----------------------------------------------------------------------------- quanto vender ou comprar

/** Risco máximo por ação: 1% do capital (mesma regra da aba Recomendações). */
export const RISK_PER_TRADE_PCT = 1;
/** Só sugere reduzir quando o risco passa de 1,5× o limite (folga para a oscilação). */
export const RISK_TOLERANCE = 1.5;

export type SizeKind = "vender" | "comprar" | "reduzir" | "manter";

export type SizeAction = {
  kind: SizeKind;
  /** Ações a vender ou comprar (0 em "manter"). */
  qty: number;
  /** Valor aproximado da operação ao preço de agora. */
  value: number | null;
  /** % da quantidade em carteira (vendas). */
  pct: number | null;
  /** Frase curta para o card: "Vender 57% (4 de 7 ações) ≈ R$ 72,82". */
  label: string;
  /** Explicação com as contas. */
  detail: string;
  tone: Tone;
  /** Tamanho da posição pelo limite de 1% de risco (null sem capital ou sem stop). */
  idealQty: number | null;
};

const qtyWord = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "ação" : "ações"}`;
const pct0 = (v: number) => `${Math.round(v).toLocaleString("pt-BR")}%`;

/**
 * O que fazer com a QUANTIDADE da posição agora, a partir da orientação do plano:
 * stop e alvo 2 → vender tudo; alvo 1 → vender metade (uma vez por ciclo);
 * reforço → comprar até o tamanho do limite de 1% de risco, dentro do caixa;
 * risco acima de 1,5× o limite → reduzir até o limite; senão, manter.
 * `capital` = patrimônio (ações + caixa); `cash` = caixa livre. Ambos null sem caixa lançado.
 */
export function sizeAction(
  v: Pick<PositionView, "qty" | "price" | "avgPrice" | "plan" | "status" | "soldInCycle">,
  ctx: { capital: number | null; cash: number | null },
): SizeAction {
  const { qty, price, plan, status } = v;
  const stop = plan?.stop ?? null;
  const riskPerShare = ok(price) && ok(stop) && price > stop ? price - stop : null;
  const limit = ok(ctx.capital) && ctx.capital > 0 ? (ctx.capital * RISK_PER_TRADE_PCT) / 100 : null;
  const idealQty = limit != null && riskPerShare != null ? Math.floor(limit / riskPerShare) : null;
  const keep = (label: string, detail: string, tone: Tone = "ne"): SizeAction => ({ kind: "manter", qty: 0, value: null, pct: null, label, detail, tone, idealQty });
  const sell = (n: number, kind: "vender" | "reduzir", label: string, detail: string, tone: Tone): SizeAction => ({
    kind,
    qty: n,
    value: ok(price) ? round2(n * price) : null,
    pct: (n / qty) * 100,
    label,
    detail,
    tone,
    idealQty,
  });
  const approx = (n: number) => (ok(price) ? ` ≈ ${brl(n * price)}` : "");
  const sizeText =
    idealQty != null && limit != null && riskPerShare != null
      ? `Pelo limite de ${RISK_PER_TRADE_PCT}% de risco (perda máxima de ${brl(limit)} com patrimônio de ${brl(ctx.capital ?? 0)}) e ${brl(riskPerShare)} de risco por ação até o stop, o tamanho da posição é de até ${qtyWord(idealQty)}; você tem ${qtyWord(qty)}.`
      : null;
  const noCapital = "Lance o caixa (aportes) na Carteira para o sistema calcular o tamanho ideal pelo limite de 1% de risco.";

  if (!ok(price) || qty <= 0) return keep("Sem cotação: sem ajuste de quantidade", "Cotação indisponível agora.");

  if (status.key === "stop" || status.key === "alvo2") {
    const why = status.key === "stop" ? "O preço chegou ao stop: o plano manda encerrar para limitar a perda." : "O preço passou do alvo 2: o plano foi cumprido e manda vender o restante.";
    return sell(qty, "vender", `Vender 100% (${qtyWord(qty)})${approx(qty)}`, why, status.key === "stop" ? "dn" : "su");
  }

  if (status.key === "alvo1") {
    if (v.soldInCycle > 0) {
      return keep(
        `Parcial já realizada: manter ${qtyWord(qty)}`,
        `Você já vendeu ${qtyWord(v.soldInCycle)} neste ciclo. Mantenha o restante com o stop no preço médio (${brl(v.avgPrice ?? price)}) e venda tudo no alvo 2${ok(plan?.alvo2) ? ` (${brl(plan.alvo2)})` : ""} ou no stop.`,
        "su",
      );
    }
    const n = qty === 1 ? 1 : Math.ceil(qty / 2);
    const single = qty === 1 ? " Com 1 ação não dá para dividir: a parcial é a posição inteira." : "";
    return sell(
      n,
      "vender",
      `Vender ${pct0((n / qty) * 100)} (${n} de ${qtyWord(qty)})${approx(n)}`,
      `Alvo 1 atingido: realize cerca de metade (${qtyWord(n)}) e suba o stop do restante para o preço médio (${brl(v.avgPrice ?? price)}), para não devolver o ganho.${single}`,
      "su",
    );
  }

  if (status.key === "reforco") {
    if (idealQty == null) return keep("Momento de reforço: falta o caixa para calcular", riskPerShare == null ? "Sem stop no plano: não dá para medir o risco por ação." : noCapital, "up");
    const room = idealQty - qty;
    if (room <= 0) return keep(`Momento de reforço, mas a posição já ${room < 0 ? "passa do" : "está no"} tamanho máximo`, `${sizeText} Aumentar passaria do limite de risco.`, "ne");
    const byCash = ok(ctx.cash) ? Math.floor(Math.max(0, ctx.cash) / price) : room;
    const n = Math.min(room, byCash);
    if (n <= 0) return keep("Momento de reforço, mas sem caixa livre", `${sizeText} O caixa livre (${brl(Math.max(0, ctx.cash ?? 0))}) não paga nem 1 ação a ${brl(price)}.`, "ne");
    const capped = n < room ? ` O caixa livre limita a ${qtyWord(n)} (caberiam ${qtyWord(room)}).` : "";
    return {
      kind: "comprar",
      qty: n,
      value: round2(n * price),
      pct: null,
      label: `Comprar mais ${qtyWord(n)}${approx(n)}`,
      detail: `A ação está no swing de hoje com o gatilho de entrada atingido. ${sizeText}${capped} Com a compra, a perda até o stop fica em cerca de ${brl((qty + n) * riskPerShare!)}. O gatilho é de fechamento: confirme perto das 17h.`,
      tone: "up",
      idealQty,
    };
  }

  if (status.key === "prazo") return keep("Sem ajuste de quantidade até a reavaliação", "Decida primeiro entre renovar o plano ou encerrar (veja a Reavaliação).");

  // manter
  if (idealQty != null && limit != null && riskPerShare != null && qty * riskPerShare > limit * RISK_TOLERANCE && idealQty >= 1) {
    const n = qty - idealQty;
    return sell(
      n,
      "reduzir",
      `Reduzir: vender ${pct0((n / qty) * 100)} (${n} de ${qtyWord(qty)})${approx(n)}`,
      `Se o preço for ao stop, a perda seria de ${brl(qty * riskPerShare)}, acima do limite de ${brl(limit)}. ${sizeText} Vender ${qtyWord(n)} traz o risco de volta ao limite.`,
      "ne",
    );
  }
  if (idealQty == null) return keep(`Manter as ${qtyWord(qty)}`, riskPerShare == null ? "Sem stop no plano: não dá para medir o tamanho pelo risco." : noCapital);
  const room = idealQty - qty;
  const roomText = room > 0 ? ` Cabem mais ${qtyWord(room)}, mas o plano só manda aumentar no momento de reforço (gatilho do swing).` : "";
  return keep(`Manter as ${qtyWord(qty)}${room > 0 ? ` · cabem +${room} no reforço` : ""}`, `Sem venda nem compra agora: o preço está entre o stop e o alvo 1. ${sizeText}${roomText}`);
}

// ----------------------------------------------------------------------------- explicações

const money = (v: number) => `R$ ${fmtPrice(v)}`;
const pct1 = (v: number) => `${Math.abs(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/**
 * Explica a barra de faixas com os números da própria posição: onde o preço está
 * entre o stop e o alvo 2, quanto falta para a próxima faixa e o que o plano manda.
 */
export function rangeExplanation(v: Pick<PositionView, "price" | "plan" | "status">): string {
  const { price, plan } = v;
  if (!ok(price)) return "Sem cotação agora: não dá para mostrar onde o preço está entre as faixas.";
  if (!plan || !ok(plan.stop) || !ok(plan.alvo1)) {
    return "Esta posição não tem plano completo (stop e alvo 1). Use \"Editar plano\" ou \"Recalcular sugerido\" para criar as faixas.";
  }
  const { stop, alvo1, alvo2 } = plan;
  const top = ok(alvo2) ? alvo2 : alvo1;
  const how =
    "A barra vai do stop (esquerda, vermelho) ao " +
    (ok(alvo2) ? "alvo 2" : "alvo 1") +
    " (direita, verde); a bolinha é o preço de agora (~15 min de atraso).";
  const where = v.status.progress != null ? ` Ela está a ${Math.round(v.status.progress * 100)}% do caminho.` : "";

  if (price <= stop) {
    return `Agora: ${money(price)}, abaixo do stop de ${money(stop)} (${pct1(((stop - price) / price) * 100)} abaixo). O plano manda encerrar a posição para limitar a perda. ${how}`;
  }
  if (ok(alvo2) && price >= alvo2) {
    return `Agora: ${money(price)}, acima do alvo 2 de ${money(alvo2)}: o plano inteiro foi cumprido e manda vender o restante. ${how}`;
  }
  const aboveStop = `Está ${money(price - stop)} (${pct1(((price - stop) / price) * 100)}) acima do stop de ${money(stop)}`;
  if (price >= alvo1) {
    const rest = ok(alvo2) ? ` Faltam ${money(alvo2 - price)} (${pct1(((alvo2 - price) / price) * 100)}) para o alvo 2 de ${money(alvo2)}.` : "";
    return `Agora: ${money(price)}, já acima do alvo 1 de ${money(alvo1)}. ${aboveStop}.${rest} O plano manda realizar parte e subir o stop para o preço médio. ${how}${where}`;
  }
  const next = ` e faltam ${money(alvo1 - price)} (${pct1(((alvo1 - price) / price) * 100)}) para o alvo 1 de ${money(alvo1)}.`;
  const then = ok(alvo2) && top !== alvo1 ? ` Depois vem o alvo 2, em ${money(alvo2)}.` : "";
  return `Agora: ${money(price)}. ${aboveStop}${next}${then} ${how}${where} Perto da esquerda o risco de bater o stop é maior; ao passar o alvo 1, o plano manda realizar parte.`;
}

/** "1 de 15 pregões do prazo; vence por volta de 29/12" (dias úteis, sem feriados). */
export function holdingExplanation(v: Pick<PositionView, "tradingDays" | "weeks" | "plan" | "openedAt" | "prazoStart" | "prazoDays">): string {
  if (v.tradingDays == null || !v.openedAt) return "Sem data de entrada.";
  const prazo = v.plan?.prazo_pregoes;
  const br = (d: string) => d.split("-").reverse().join("/");
  const base = `Desde a primeira compra (${br(v.openedAt)}): ${v.tradingDays} ${v.tradingDays === 1 ? "pregão" : "pregões"}, cerca de ${(v.weeks ?? 0).toLocaleString("pt-BR")} semanas.`;
  if (!prazo) return base;
  const start = v.prazoStart ?? v.openedAt;
  const used = v.prazoDays ?? v.tradingDays;
  const renewed = start !== v.openedAt ? ` O plano foi renovado em ${br(start)}: o prazo conta a partir daí (${used} ${used === 1 ? "pregão" : "pregões"}).` : "";
  const left = prazo - used;
  return `${base}${renewed} O prazo do plano é de ${prazo} pregões e vence por volta de ${prazoDue(start, prazo)} (dias úteis, sem contar feriados)${left > 0 ? `: faltam ${left}` : ": já venceu"}. Se nem o stop nem o alvo vierem até lá, o sistema gera uma reavaliação e você decide entre renovar o plano ou encerrar.`;
}

/** A conta do resultado: "1 × (17,23 − 17,55) = −R$ 0,32". */
export function resultExplanation(v: Pick<PositionView, "qty" | "price" | "avgPrice" | "openResult">): string {
  if (!ok(v.price) || !ok(v.avgPrice) || v.openResult == null) return "Sem cotação agora.";
  const sign = v.openResult < 0 ? "−" : v.openResult > 0 ? "+" : "";
  return `Quantidade × (preço de agora − preço médio): ${v.qty.toLocaleString("pt-BR")} × (${fmtPrice(v.price)} − ${fmtPrice(v.avgPrice)}) = ${sign}R$ ${fmtPrice(Math.abs(v.openResult))}. É resultado em aberto: só vira lucro ou prejuízo quando você vende. Não inclui corretagem nem impostos.`;
}

// ── Caixa na corretora ──────────────────────────────────────────────────────
// Movimentos de dinheiro lançados pelo usuário. Junto com as operações, dão o
// caixa que deveria estar na corretora, para conferir com o saldo de lá.

export type CashKind = "aporte" | "retirada" | "provento" | "taxa" | "ajuste";
export const CASH_KINDS: CashKind[] = ["aporte", "retirada", "provento", "taxa", "ajuste"];
export const CASH_LABELS: Record<CashKind, string> = {
  aporte: "Aporte",
  retirada: "Retirada",
  provento: "Proventos",
  taxa: "Taxas",
  ajuste: "Ajuste",
};

export type CashMove = {
  id: number;
  kind: CashKind;
  /** Positivo; só o ajuste tem sinal (+ entra, − sai). */
  valor: number;
  moved_at: string;
  note: string | null;
  revoked_at: string | null;
};

export type CashCheck = { checked_at: string; saldo_corretora: number; saldo_sistema: number; diferenca: number };

export type CashSummary = {
  /** Há algum movimento lançado (sem isso o caixa não faz sentido). */
  started: boolean;
  saldo: number;
  aportado: number;
  proventos: number;
  taxas: number;
  ajustes: number;
  compras: number;
  vendas: number;
};

/** Efeito de um movimento no caixa (+ entra, − sai). */
export function cashEffect(m: Pick<CashMove, "kind" | "valor">): number {
  if (m.kind === "retirada" || m.kind === "taxa") return -Math.abs(m.valor);
  if (m.kind === "ajuste") return m.valor;
  return Math.abs(m.valor);
}

const cents = (v: number) => Math.round(v * 100) / 100 || 0; // sem "-0"

/** Caixa = aportes − retiradas + proventos − taxas + ajustes − compras + vendas. */
export function cashSummary(trades: Trade[], moves: CashMove[]): CashSummary {
  const live = moves.filter((m) => !m.revoked_at);
  const sum = (k: CashKind) => live.filter((m) => m.kind === k).reduce((s, m) => s + cashEffect(m), 0);
  const tr = trades.filter((t) => !t.revoked_at);
  const compras = tr.filter((t) => t.side === "compra").reduce((s, t) => s + t.qty * t.price, 0);
  const vendas = tr.filter((t) => t.side === "venda").reduce((s, t) => s + t.qty * t.price, 0);
  const movimentos = live.reduce((s, m) => s + cashEffect(m), 0);
  return {
    started: live.length > 0,
    saldo: cents(movimentos - compras + vendas),
    aportado: cents(sum("aporte") + sum("retirada")),
    proventos: cents(sum("provento")),
    taxas: cents(-sum("taxa")),
    ajustes: cents(sum("ajuste")),
    compras: cents(compras),
    vendas: cents(vendas),
  };
}

/** Diferença corretora − sistema, em centavos; |d| < R$ 0,01 conta como zero. */
export function cashDifference(saldoSistema: number, saldoCorretora: number): number {
  const d = cents(saldoCorretora - saldoSistema);
  return Math.abs(d) < 0.01 ? 0 : d;
}

/** Possíveis causas da diferença, para quem confere. */
export function cashDifferenceHint(diferenca: number): string {
  if (diferenca === 0) return "Confere com a corretora.";
  return diferenca > 0
    ? "A corretora tem mais dinheiro que o sistema: proventos (dividendos/JCP) que caíram na conta, aporte ou venda não lançados, ou uma compra com preço maior que o real."
    : "A corretora tem menos dinheiro que o sistema: taxas da B3 e da corretora, retirada ou compra não lançadas, ou uma venda com preço maior que o real.";
}
