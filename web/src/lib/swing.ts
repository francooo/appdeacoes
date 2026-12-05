import { fmtPrice, type Tone } from "./format";

/**
 * Regras de entrada do swing trade com o preço ao vivo. Código puro (sem imports
 * de servidor): usado pela web e pelo app mobile (alias @shared).
 *
 * O plano (entrada, stop, alvos) é calculado com o fechamento do pregão anterior.
 * Durante o pregão o preço anda; acima de um certo valor, comprar deixa de valer
 * a pena porque o ganho até o alvo 1 fica pequeno perto do risco até o stop.
 */

/** Ganho mínimo até o alvo 1, em múltiplos do risco, para a entrada ainda valer. */
export const MIN_ENTRY_RR = 1.5;

/** Cotação do pregão atual (Yahoo, com cerca de 15 minutos de atraso). */
export type LiveQuote = {
  price: number;
  /** Momento da cotação (ISO). */
  time: string;
  /** Dia do pregão da cotação em São Paulo ("2026-12-04"). */
  date?: string;
  /** Fechamento do pregão anterior. */
  prevClose: number | null;
  /** Volume negociado no pregão da cotação (parcial durante o pregão). */
  volume?: number | null;
  /** Média de volume dos 20 pregões anteriores. */
  avgVolume20?: number | null;
};

const ok = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Maior preço de compra que ainda dá MIN_ENTRY_RR de ganho/risco até o alvo 1:
 * (alvo − p) ÷ (p − stop) ≥ k  ⇒  p ≤ (alvo + k × stop) ÷ (1 + k).
 */
export function maxEntry(stop: number | null | undefined, target: number | null | undefined): number | null {
  if (!ok(stop) || !ok(target) || target <= stop) return null;
  return (target + MIN_ENTRY_RR * stop) / (1 + MIN_ENTRY_RR);
}

/** Ganho até o alvo 1 dividido pelo risco até o stop, comprando ao preço `price`. */
export function rewardRisk(price: number, stop: number | null | undefined, target: number | null | undefined): number | null {
  if (!ok(stop) || !ok(target) || price <= stop) return null;
  return (target - price) / (price - stop);
}

export type EntryState = {
  key: "zona" | "esticada" | "alvo" | "stop";
  label: string;
  tone: Tone;
  /** Frase curta explicando a situação (para balão/legenda). */
  detail: string;
};

/** Situação da ação ao preço atual, comparada com o plano da varredura. */
export function entryState(
  plan: { stop: number | null; target: number | null; entry?: number | null },
  price: number | null | undefined,
): EntryState | null {
  if (!ok(price) || !ok(plan.stop) || !ok(plan.target)) return null;
  const limit = maxEntry(plan.stop, plan.target);
  const rr = rewardRisk(price, plan.stop, plan.target);
  const rrText = rr != null ? rr.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "—";

  if (price <= plan.stop) {
    return {
      key: "stop",
      label: "Stop atingido",
      tone: "dn",
      detail: `O preço chegou ao stop (R$ ${fmtPrice(plan.stop)}). O setup foi invalidado; não entre.`,
    };
  }
  if (price >= plan.target) {
    return {
      key: "alvo",
      label: "Alvo 1 atingido",
      tone: "ne",
      detail: `O preço já chegou ao alvo 1 (R$ ${fmtPrice(plan.target)}). A oportunidade deste plano passou.`,
    };
  }
  if (limit != null && price > limit) {
    return {
      key: "esticada",
      label: "Esticada",
      tone: "ne",
      detail: `Acima de R$ ${fmtPrice(limit)}, o ganho até o alvo 1 fica pequeno perto do risco (${rrText}× agora; o mínimo é ${MIN_ENTRY_RR.toLocaleString("pt-BR")}×). Espere voltar ou pule esta.`,
    };
  }
  // Abaixo da entrada o ganho/risco cresce só porque o preço se aproximou do stop: isso é fraqueza, não força.
  const below = ok(plan.entry) && price < plan.entry;
  return {
    key: "zona",
    label: "Na zona de entrada",
    tone: "su",
    detail: below
      ? `Abaixo da entrada (R$ ${fmtPrice(plan.entry)}) e mais perto do stop: o ganho/risco de ${rrText}× parece bom, mas a ação está perdendo força. Só entre se o gatilho de entrada acontecer.`
      : `O ganho até o alvo 1 é ${rrText}× o risco ao preço atual. Ainda depende do gatilho de entrada.`,
  };
}

/**
 * Situação para exibir numa ação da varredura. Sem setup não há plano a seguir
 * (null). "Na zona de entrada" só fica no verde forte com o veredito "Operar":
 * preço bom não basta se a IA mandou aguardar.
 */
export const hasPlan = (p: { setup: string | null }) => !!p.setup && p.setup !== "Sem setup";

export function pickSituation(
  p: { setup: string | null; stop: number | null; target: number | null; entry?: number | null; ai?: { veredito?: string | null } | null },
  price: number | null | undefined,
): EntryState | null {
  if (!hasPlan(p)) return null;
  const st = entryState(p, price);
  if (st?.key === "zona" && p.ai?.veredito !== "Operar") return { ...st, tone: "up" };
  return st;
}

// ----------------------------------------------------------------------------- gatilho

/** Gatilho de entrada em números: fechamento mínimo e volume mínimo (× média de 20 dias). */
export type Trigger = { price: number | null; volume: number | null };

const toNum = (s: string) => Number(s.replace(",", "."));

/**
 * Lê o gatilho da IA. Usa os campos numéricos (gatilho_preco, gatilho_volume) quando
 * existem; senão extrai do texto, que segue o formato "fechamento acima de R$ 34.80
 * com volume >= 0.70x da média 20d".
 */
type TriggerSource = { gatilho_entrada?: string | null; gatilho_preco?: number | null; gatilho_volume?: number | null };

export function parseTrigger(ai: TriggerSource | null | undefined): Trigger | null {
  if (!ai) return null;
  let price = ok(ai.gatilho_preco) ? ai.gatilho_preco : null;
  let volume = ok(ai.gatilho_volume) ? ai.gatilho_volume : null;
  const text = ai.gatilho_entrada ?? "";
  if (price == null) {
    const m = /acima de\s*R\$\s*(\d+(?:[.,]\d+)?)/i.exec(text);
    if (m) price = toNum(m[1]);
  }
  if (volume == null) {
    const m = /volume[^0-9]{0,12}?(\d+(?:[.,]\d+)?)\s*x/i.exec(text);
    if (m) volume = toNum(m[1]);
    else if (/volume\s*(?:>=|≥|acima d[ao])\s*(?:a\s+)?m[ée]dia/i.test(text)) volume = 1;
  }
  return price == null ? null : { price, volume };
}

export type TriggerState = {
  key: "aguardando" | "abaixo" | "momento" | "esticada" | "sem_volume" | "invalidado";
  label: string;
  tone: Tone;
  detail: string;
};

const x = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}×`;

/**
 * Situação do gatilho de entrada com a cotação de agora.
 * O gatilho é de FECHAMENTO: durante o pregão o resultado é provisório; depois das
 * 17h vale o fechamento do dia. Volume só é exigido com o pregão encerrado, porque
 * o volume parcial do dia é sempre menor que a média.
 */
export function triggerState(
  p: {
    setup: string | null;
    stop: number | null;
    target: number | null;
    entry?: number | null;
    ai?: (TriggerSource & { veredito?: string | null }) | null;
  },
  quote: LiveQuote | null | undefined,
  planDay: string | null | undefined,
  marketOpen: boolean,
): TriggerState | null {
  if (!hasPlan(p) || !p.ai || p.ai.veredito === "Evitar") return null;
  const t = parseTrigger(p.ai);
  if (!t || t.price == null || !quote) return null;
  const tp = t.price;

  if (planDay && quote.date && quote.date <= planDay) {
    return {
      key: "aguardando",
      label: "Aguardando pregão",
      tone: "ne",
      detail: `O gatilho (fechamento acima de R$ ${fmtPrice(tp)}) vale a partir do próximo pregão.`,
    };
  }

  const st = entryState(p, quote.price);
  if (st?.key === "stop") {
    return { key: "invalidado", label: "Setup invalidado", tone: "dn", detail: st.detail };
  }

  if (quote.price < tp) {
    const gap = tp - quote.price;
    return {
      key: "abaixo",
      label: `Falta R$ ${fmtPrice(gap)}`,
      tone: "ne",
      detail: `Precisa ${marketOpen ? "fechar" : "fechar num próximo pregão"} acima de R$ ${fmtPrice(tp)}; está ${fmtPrice(gap)} abaixo (${((gap / quote.price) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%).`,
    };
  }

  if (st && st.key !== "zona") {
    return {
      key: "esticada",
      label: "Atingido, mas esticada",
      tone: "ne",
      detail: `Passou do gatilho (R$ ${fmtPrice(tp)}), mas o preço já está acima do "Entrada até": o ganho até o alvo 1 ficou pequeno perto do risco.`,
    };
  }

  const ratio = ok(quote.volume) && ok(quote.avgVolume20) && quote.avgVolume20 > 0 ? quote.volume / quote.avgVolume20 : null;
  const volText =
    t.volume == null
      ? ""
      : ratio == null
        ? ` Volume pedido: ${x(t.volume)} a média (sem dado de volume agora).`
        : ` Volume ${marketOpen ? "até agora" : "do dia"}: ${x(ratio)} a média (pedido: ${x(t.volume)}).`;

  if (!marketOpen && t.volume != null && ratio != null && ratio < t.volume) {
    return {
      key: "sem_volume",
      label: "Sem volume",
      tone: "ne",
      detail: `Fechou acima de R$ ${fmtPrice(tp)}, mas com pouco volume.${volText} Gatilho não confirmado.`,
    };
  }

  return {
    key: "momento",
    label: "Momento de entrada",
    tone: "su",
    detail: marketOpen
      ? `Preço acima de R$ ${fmtPrice(tp)} e ainda na zona de entrada.${volText} O gatilho é de fechamento: confirme perto das 17h.`
      : `Fechou acima de R$ ${fmtPrice(tp)} e está na zona de entrada.${volText} Gatilho confirmado para o próximo pregão, se o preço continuar abaixo do "Entrada até".`,
  };
}
