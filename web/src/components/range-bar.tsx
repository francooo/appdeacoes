import { fmtPrice } from "@/lib/format";

/**
 * Faixa de preço: trilho de 6 px, trecho percorrido em --chart-track e marcador
 * de 3×14 px na posição do preço atual, com mínimo e máximo embaixo.
 */
export function RangeBar({
  label,
  low,
  high,
  value,
  aside,
}: {
  label: string;
  low: number | null;
  high: number | null;
  value: number | null;
  aside?: string;
}) {
  if (low == null || high == null || value == null || high <= low) return null;
  const pct = Math.min(100, Math.max(0, ((value - low) / (high - low)) * 100));
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-baseline justify-between gap-2 text-xs text-muted">
        <span>{label}</span>
        {aside && <span className="mono">{aside}</span>}
      </div>
      <div
        className="relative h-1.5 rounded-full bg-surface-2"
        role="img"
        aria-label={`${label}: de ${fmtPrice(low)} a ${fmtPrice(high)}, atual ${fmtPrice(value)}`}
      >
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: "var(--chart-track)" }} />
        <div
          className="absolute -top-1 h-3.5 w-[3px] rounded-sm bg-foreground"
          style={{ left: `calc(${pct}% - 1.5px)` }}
        />
      </div>
      <div className="mono mt-1.5 flex justify-between text-xs">
        <span>{fmtPrice(low)}</span>
        <span>{fmtPrice(high)}</span>
      </div>
    </div>
  );
}

/** Percentual da posição do preço dentro da faixa (0–100). */
export function rangePosition(low: number | null, high: number | null, value: number | null) {
  if (low == null || high == null || value == null || high <= low) return null;
  return Math.round(((value - low) / (high - low)) * 100);
}
