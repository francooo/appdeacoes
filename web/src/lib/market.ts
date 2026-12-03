import { fmtDayMonth, fmtPrice } from "./format";
import type { MarketQuote } from "./types";

/**
 * Status do pregão da B3 pelo horário de Brasília: aberto de segunda a sexta,
 * das 10:00 às 17:00. Feriados não são considerados.
 *
 * Usa a hora atual: chame só depois de um acesso dinâmico (cookies() ou connection()).
 */
export type TradingStatus = { open: boolean; label: string; reopens: string };

const OPEN_MIN = 10 * 60;
const CLOSE_MIN = 17 * 60;
const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function brasilia(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { day, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

export function tradingStatus(now: Date = new Date()): TradingStatus {
  const { day, minutes } = brasilia(now);
  const weekday = day >= 1 && day <= 5;
  if (weekday && minutes >= OPEN_MIN && minutes < CLOSE_MIN) {
    return { open: true, label: "Pregão aberto", reopens: "" };
  }
  let reopens: string;
  if (weekday && minutes < OPEN_MIN) reopens = "hoje às 10:00";
  else if (day >= 1 && day <= 4) reopens = "amanhã às 10:00";
  else reopens = `${WEEKDAYS[1]} às 10:00`;
  return { open: false, label: "Pregão encerrado", reopens };
}

/** Valor do indicador no formato de cada mercado: 127.854 · R$ 5,41 · US$ 68,40. */
export function fmtQuote(q: Pick<MarketQuote, "key" | "close">) {
  if (q.key === "ibov") return q.close.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  return `${q.key === "usd" ? "R$" : "US$"} ${fmtPrice(q.close)}`;
}

/** Nota de rodapé honesta sobre a origem dos números. */
export function quotesNote(quotes: MarketQuote[]) {
  const date = quotes[0]?.date;
  return `Cotações de fechamento${date ? ` de ${fmtDayMonth(date)}` : ""}. Fonte: Yahoo Finance.`;
}
