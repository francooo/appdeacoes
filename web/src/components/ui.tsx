import type { ReactNode } from "react";
import { ChartLine } from "@/components/icons";
import type { Tone } from "@/lib/format";
import { scoreTone } from "@/lib/format";

/** Peças de UI do design system (docs/design/design-system/componentes.html). */

export function Pill({
  tone,
  size = "default",
  className = "",
  children,
}: {
  tone: Tone;
  size?: "sm" | "default" | "md";
  className?: string;
  children: ReactNode;
}) {
  const sz = size === "md" ? "pill--md" : size === "sm" ? "pill--sm" : "";
  return <span className={`pill ${sz} ${tone} tone-bg ${className}`}>{children}</span>;
}

export function Chip({ label, value }: { label: ReactNode; value?: ReactNode }) {
  return (
    <span className="chip">
      {label}
      {value !== undefined && <b>{value}</b>}
    </span>
  );
}

export function Kpi({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="kpi">
      <p className="kpi__label">{label}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2.5">{children}</div>
      {hint && <p className="kpi__hint">{hint}</p>}
    </div>
  );
}

export function Level({
  label,
  value,
  pct,
  pctClass = "",
}: {
  label: ReactNode;
  value: string;
  pct?: string;
  pctClass?: string;
}) {
  return (
    <div className="level">
      <p className="level__label">{label}</p>
      <p className="level__value truncate">{value}</p>
      {pct && <p className={`level__pct ${pctClass}`}>{pct}</p>}
    </div>
  );
}

/** Selo da nota usado em tabelas. */
export function ScoreChip({ score }: { score: number | null }) {
  if (score == null) return <span className="text-muted">—</span>;
  return <span className={`score-chip ${scoreTone(score).tone} tone-bg`}>{score}</span>;
}

export function Card({
  title,
  aside,
  className = "",
  children,
}: {
  title?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`card p-5 ${className}`}>
      {(title || aside) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="card-title">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** Cartão com cabeçalho e tabela rolável. */
export function SectionTable({
  title,
  legend,
  toolbar,
  minWidth,
  children,
}: {
  title: string;
  legend?: string;
  /** Linha opcional abaixo do título (ex.: filtros). */
  toolbar?: ReactNode;
  minWidth: number;
  children: ReactNode;
}) {
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
        <h2 className="card-title">{title}</h2>
        {legend && <p className="text-xs text-muted">{legend}</p>}
      </div>
      {toolbar && <div className="border-b border-line px-5 py-3">{toolbar}</div>}
      <div className="table-wrap">
        <table className="table" style={{ minWidth }}>
          {children}
        </table>
      </div>
    </section>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
      <ChartLine size={28} className="text-muted opacity-50" />
      <p className="font-semibold">{title}</p>
      {children && <p className="max-w-md text-[13px] text-muted">{children}</p>}
    </div>
  );
}

export function Disclaimer({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-center text-xs leading-relaxed text-muted">{children}</p>;
}

/** Título de página com subtítulo e, à direita, o painel de mercado (aside). */
export function PageHeading({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {children && <p className="mt-1.5 text-[13px] text-muted">{children}</p>}
      </div>
      {aside && <div className="w-full sm:w-[420px]">{aside}</div>}
    </div>
  );
}

/**
 * Barra de risco × potencial: trecho vermelho proporcional à queda até o stop e verde
 * proporcional à alta até o alvo, com a relação risco/retorno.
 */
export function RiskRewardBar({ riskPct, rewardPct }: { riskPct: number | null; rewardPct: number | null }) {
  if (riskPct == null || rewardPct == null || riskPct >= 0 || rewardPct <= 0) return null;
  const risk = Math.abs(riskPct);
  const ratio = rewardPct / risk;
  const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <div className="flex flex-col gap-1.5">
      <div className="rr-bar" role="img" aria-label={`Risco de ${fmt(risk)}% e potencial de ${fmt(rewardPct)}%`}>
        <span style={{ flex: risk }} />
        <span style={{ flex: rewardPct }} />
      </div>
      <div className="flex justify-between text-xs">
        <span>
          <span className="text-muted">Risco </span>
          <span className="mono neg">−{fmt(risk)}%</span>
        </span>
        <span>
          <span className="text-muted">Potencial </span>
          <span className="mono pos">+{fmt(rewardPct)}%</span>
        </span>
      </div>
      <p className="text-xs text-muted">
        Relação risco/retorno de <span className="mono text-foreground">1 : {fmt(ratio)}</span>
      </p>
    </div>
  );
}
