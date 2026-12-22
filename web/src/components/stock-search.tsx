"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { Search } from "@/components/icons";
import { searchTickers, TICKER_TYPE_LABEL, type Ticker } from "@/lib/ticker-search";

export type SearchStock = { code: string; name: string | null };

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

/**
 * Busca de ação no cabeçalho. Sugere qualquer ação, unit, FII ou ETF da B3 pelo código
 * ou pelo nome; as que têm análise diária da IA vêm primeiro. Enter abre a sugestão
 * destacada ou o código digitado. Setas navegam, Esc fecha.
 */
export function StockSearch({ stocks, className = "" }: { stocks: SearchStock[]; className?: string }) {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [tickers, setTickers] = useState<Ticker[]>([]);

  const warmUp = () => {
    if (!tickers.length) void loadCatalog().then(setTickers);
  };

  const matches = useMemo(() => searchTickers(query, tickers, stocks), [query, tickers, stocks]);

  const go = (code: string) => {
    const c = code.trim().toUpperCase().replace(/\.SA$/, "");
    if (!c) return;
    setQuery("");
    setOpen(false);
    router.push(`/acao/${encodeURIComponent(c)}`);
  };

  const showList = open && matches.length > 0;

  return (
    <div className={`relative ${className}`}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(showList ? matches[active]?.code ?? query : query);
        }}
      >
        <label htmlFor={`${listId}-input`} className="sr-only">Buscar ação</label>
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          id={`${listId}-input`}
          type="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="Buscar ação, ex.: VALE3"
          className="search-input"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList ? `${listId}-${active}` : undefined}
          value={query}
          onChange={(e) => {
            warmUp();
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => {
            warmUp();
            setOpen(true);
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (!showList) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => (i + 1) % matches.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => (i - 1 + matches.length) % matches.length);
            }
          }}
        />
      </form>
      {showList && (
        <ul id={listId} role="listbox" aria-label="Ações encontradas" className="search-list">
          {matches.map((s, i) => (
            <li
              key={s.code}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? "is-active" : ""}
              onMouseEnter={() => setActive(i)}
              // mousedown evita que o blur do campo feche a lista antes do clique
              onMouseDown={(e) => {
                e.preventDefault();
                go(s.code);
              }}
            >
              <span className="mono font-semibold">{s.code}</span>
              {s.name && <span className="min-w-0 flex-1 truncate text-muted">{s.name}</span>}
              <span className="tag shrink-0 text-[11px] text-muted">
                {s.analyzed ? "Análise IA" : s.type ? TICKER_TYPE_LABEL[s.type] : "B3"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
