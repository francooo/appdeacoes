import "server-only";
import data from "./b3-tickers.json";
import type { Ticker } from "./ticker-search";

/** Catálogo da B3 (ações, units, FIIs, Fiagros, FI-Infra e ETFs). Atualize com web/scripts/update-tickers.mjs. */
export const TICKERS = data as Ticker[];

const BY_CODE = new Map(TICKERS.map((t) => [t.c, t]));

export function findTicker(code: string): Ticker | null {
  return BY_CODE.get(code.toUpperCase()) ?? null;
}
