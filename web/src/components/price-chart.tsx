import type { DailyBar } from "@/lib/db";
import { fmtIsoDay, fmtPrice } from "@/lib/format";

const W = 720;
const H = 240;
const PLOT_W = 640;
const TOP = 10;
const BOT = 210;

const SERIES = [
  { key: "ma20", label: "MM20", color: "var(--chart-ma20)", width: 1.5 },
  { key: "ma5", label: "MM5", color: "var(--chart-ma5)", width: 1.5 },
  { key: "close", label: "Fechamento", color: "var(--chart-close)", width: 2.2 },
] as const;

export type ChartLevels = { target?: number | null; entry?: number | null; stop?: number | null };

const LEVELS = [
  { key: "target", label: "Alvo", color: "var(--pos)" },
  { key: "entry", label: "Compra", color: "var(--muted)" },
  { key: "stop", label: "Stop", color: "var(--neg)" },
] as const;

/** Legenda para o cabeçalho do cartão do gráfico. */
export function ChartLegend() {
  return (
    <div className="flex flex-wrap gap-3.5 text-xs text-muted">
      {[...SERIES].reverse().map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3.5 rounded" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

/** Gráfico de preço com MM5, MM20 e, opcionalmente, as linhas de alvo, compra e stop. */
export function PriceChart({ bars, levels = {} }: { bars: DailyBar[]; levels?: ChartLevels }) {
  const values = bars.flatMap((b) =>
    SERIES.map((s) => b[s.key]).filter((v): v is number => typeof v === "number"),
  );
  if (bars.length < 2 || values.length === 0) {
    return <p className="text-[13px] text-muted">Sem histórico de cotações suficiente.</p>;
  }

  const lines = LEVELS.flatMap((l) => {
    const v = levels[l.key];
    return typeof v === "number" && Number.isFinite(v) ? [{ ...l, value: v }] : [];
  });
  const all = [...values, ...lines.map((l) => l.value)];
  const lo = Math.min(...all) * 0.995;
  const hi = Math.max(...all) * 1.005;
  const x = (i: number) => (i / (bars.length - 1)) * PLOT_W;
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (BOT - TOP);
  const points = (key: (typeof SERIES)[number]["key"]) =>
    bars
      .map((b, i) => (typeof b[key] === "number" ? `${x(i).toFixed(1)},${y(b[key] as number).toFixed(1)}` : null))
      .filter(Boolean)
      .join(" ");

  // Rótulos dos níveis sem sobreposição: afasta os que ficam a menos de 14 px.
  const labeled = [...lines].sort((a, b) => y(a.value) - y(b.value));
  let lastY = -Infinity;
  const labelY = new Map<string, number>();
  for (const l of labeled) {
    const ly = Math.max(y(l.value), lastY + 14);
    labelY.set(l.key, ly);
    lastY = ly;
  }

  const last = bars[bars.length - 1];
  const lastClose = typeof last.close === "number" ? last.close : null;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      className="block h-auto overflow-visible"
      role="img"
      aria-label={`Gráfico de preço de ${fmtIsoDay(bars[0].date)} a ${fmtIsoDay(last.date)}${
        lines.length ? `, com ${lines.map((l) => `${l.label.toLowerCase()} em ${fmtPrice(l.value)}`).join(", ")}` : ""
      }`}
    >
      {lines.length === 0 &&
        [hi / 1.005, (hi / 1.005 + lo / 0.995) / 2, lo / 0.995].map((t) => (
          <g key={t}>
            <line x1={0} x2={PLOT_W} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray="4 4" />
            <text x={W} y={y(t)} dy={4} textAnchor="end" className="mono" fontSize={11} fill="var(--muted)">
              {fmtPrice(t)}
            </text>
          </g>
        ))}
      {lines.map((l) => (
        <g key={l.key}>
          <line x1={0} x2={PLOT_W} y1={y(l.value)} y2={y(l.value)} stroke={l.color} strokeOpacity={0.6} strokeDasharray="4 4" />
          <text x={W} y={labelY.get(l.key)} dy={4} textAnchor="end" className="mono" fontSize={11} fill={l.color}>
            {l.label} {fmtPrice(l.value)}
          </text>
        </g>
      ))}
      {SERIES.map((s) => (
        <polyline
          key={s.key}
          points={points(s.key)}
          fill="none"
          stroke={s.color}
          strokeWidth={s.width}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ))}
      {lastClose != null && (
        <circle cx={x(bars.length - 1)} cy={y(lastClose)} r={4} fill="var(--surface)" stroke="var(--chart-close)" strokeWidth={2} />
      )}
      <text x={0} y={236} className="mono" fontSize={11} fill="var(--muted)">
        {fmtIsoDay(bars[0].date)}
      </text>
      <text x={PLOT_W} y={236} textAnchor="end" className="mono" fontSize={11} fill="var(--muted)">
        {fmtIsoDay(last.date)}
      </text>
    </svg>
  );
}
