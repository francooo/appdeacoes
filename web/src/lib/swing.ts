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
  /** Fechamento do pregão anterior. */
  prevClose: number | null;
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
