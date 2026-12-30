"use client";

import { useState } from "react";
import type { Ticker } from "@/lib/ticker-search";

/** Catálogo da B3, baixado uma vez por página (o navegador ainda guarda por 1 dia). */
let catalog: Promise<Ticker[]> | null = null;
function loadCatalog(): Promise<Ticker[]> {
  catalog ??= fetch("/api/v1/tickers")
    .then((r) => (r.ok ? (r.json() as Promise<{ tickers: Ticker[] }>) : { tickers: [] }))
    .then((d) => d.tickers)
    .catch(() => {
      catalog = null; // tenta de novo no próximo foco
      return [];
    });
  return catalog;
}

/** Catálogo da B3 sob demanda: `warmUp()` no foco ou na digitação baixa a lista uma vez. */
export function useTickerCatalog() {
  const [tickers, setTickers] = useState<Ticker[]>([]);
  const warmUp = () => {
    if (!tickers.length) void loadCatalog().then(setTickers);
  };
  return { tickers, warmUp };
}
