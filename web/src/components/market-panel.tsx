import type { ReactNode } from "react";
import { Sparkline } from "@/components/sparkline";
import type { MarketQuote } from "@/lib/db";
import { fmtDayMonth, fmtPct, posNegClass } from "@/lib/format";
import { fmtQuote, quotesNote, type TradingStatus } from "@/lib/market";

// Mantidos aqui por compatibilidade: as telas importam de "@/components/market-panel".
export { fmtQuote, quotesNote };

/** Bolinha + texto do status do pregão. */
export function StatusDot({ status, className = "" }: { status: TradingStatus; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span
        className="inline-block h-[7px] w-[7px] shrink-0 rounded-full"
        style={{ background: status.open ? "var(--pos)" : "var(--amb)" }}
        aria-hidden
      />
      <span>{status.label}</span>
    </span>
  );
}

/**
 * Painel de mercado: status do pregão, data do fechamento e Ibovespa, dólar e Brent
 * com minigráfico. Não renderiza nada se ainda não há cotações no banco.
 */
export function MarketPanel({
  quotes,
  status,
  children,
  footnote,
  className = "",
}: {
  quotes: MarketQuote[];
  status: TradingStatus;
  children?: ReactNode;
  footnote?: string;
  className?: string;
}) {
  if (!quotes.length && !children) return null;
  const date = quotes[0]?.date;
  return (
    <section aria-label="Mercado" className={`card flex flex-col gap-3 p-4 ${className}`}>
      {!children && (
        <div className="flex items-center justify-between gap-3 text-xs text-muted">
          <StatusDot status={status} />
          {date && <span>Fechamento de {fmtDayMonth(date)}</span>}
        </div>
      )}
      {children}
      {quotes.length > 0 && (
        <div className={`grid grid-cols-3 gap-3 ${children ? "border-t border-line pt-3" : ""}`}>
          {quotes.map((q) => (
            <div key={q.key} className="min-w-0">
              <p className="text-xs text-muted">{q.label}</p>
              <p className="mono truncate text-[15px] font-semibold">{fmtQuote(q)}</p>
              <div className="mt-1 flex items-center gap-2">
                <Sparkline values={q.series} height={16} width={56} area={false} />
                <span className={`mono text-xs ${posNegClass(q.changePct)}`}>{fmtPct(q.changePct)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      {footnote && <p className="text-xs text-muted">{footnote}</p>}
    </section>
  );
}
