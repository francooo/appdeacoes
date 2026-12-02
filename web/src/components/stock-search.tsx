"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { Search } from "@/components/icons";

export type SearchStock = { code: string; name: string | null };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Busca de ação no cabeçalho. Sugere as ações analisadas pelo código ou pelo nome;
 * Enter abre a ação destacada ou o código digitado. Setas navegam, Esc fecha.
 */
export function StockSearch({ stocks, className = "" }: { stocks: SearchStock[]; className?: string }) {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const matches = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return [];
    return stocks
      .filter((s) => norm(s.code).includes(q) || norm(s.name ?? "").includes(q))
      .sort((a, b) => Number(norm(b.code).startsWith(q)) - Number(norm(a.code).startsWith(q)))
      .slice(0, 8);
  }, [query, stocks]);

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
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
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
              {s.name && <span className="truncate text-muted">{s.name}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
