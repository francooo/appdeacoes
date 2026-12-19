import type { ReactNode } from "react";
import { ChevronDown } from "@/components/icons";
import { InfoTip } from "@/components/info-tip";
import { TradeButton } from "@/components/portfolio-forms";
import { Chip, EmptyState, Kpi, Pill, ScoreChip, SectionTable } from "@/components/ui";
import { ceilingMargin, ceilingSituation, dividendFacts, dividendSeries, type DividendPick, type DividendsData } from "@/lib/dividends";
import { fmtCompact, fmtDateTime, fmtPct, fmtPctAbs, fmtPrice, posNegClass } from "@/lib/format";
import { GLOSSARY as G } from "@/lib/glossary";
import type { LiveQuote } from "@/lib/swing";

const brl = (v: number | null | undefined) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};
const TOP = 5;

/** Recomendações → Dividendos: melhores pagadoras (ações e FIIs) com preço teto ligado ao CDI. */
export function DividendsView({ data, live }: { data: DividendsData; live: Record<string, LiveQuote> }) {
  if (!data) {
    return (
      <EmptyState title="Ranking de dividendos ainda não gerado">
        O ranking roda toda semana (sábado de manhã) no GitHub Actions.
      </EmptyState>
    );
  }
  const { run, acoes, fiis } = data;
  return (
    <>
      <p className="text-[13px] text-muted">
        Rodada de <span className="mono">{fmtDateTime(run.created_at)}</span> (semanal). Preço de agora com ~15 min de atraso.
      </p>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="CDI" hint="Banco Central, % ao ano">
          <span className="kpi__value">{fmtPctAbs(run.cdi)}</span>
        </Kpi>
        <Kpi label="DY exigido · ações" hint="maior entre 6% e ½ CDI líquido">
          <InfoTip text={G.divTeto}>
            <span className="kpi__value">{fmtPctAbs(run.dy_req_acao)}</span>
          </InfoTip>
        </Kpi>
        <Kpi label="DY exigido · FIIs" hint="85% do CDI líquido">
          <InfoTip text={G.divTeto}>
            <span className="kpi__value">{fmtPctAbs(run.dy_req_fii)}</span>
          </InfoTip>
        </Kpi>
        <Kpi label="Passaram no filtro" hint={`de ${run.params?.acoes?.universo ?? "—"} ações e ${run.params?.fiis?.universo ?? "—"} FIIs`}>
          <span className="kpi__value">{(run.params?.acoes?.passaram ?? acoes.length)} + {(run.params?.fiis?.passaram ?? fiis.length)}</span>
        </Kpi>
      </section>

      <details className="card px-5 py-3.5">
        <summary className="flex items-center justify-between text-sm font-semibold">
          Como escolhemos as melhores pagadoras
          <ChevronDown size={16} className="chevron text-muted" />
        </summary>
        <div className="mt-3.5 grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-x-7 gap-y-4 text-[13px] leading-[1.55] text-muted">
          <Explain title="Ações: filtro">
            Universo líquido do swing. Entram as que negociam ≥ R$ 5 mi/dia, pagaram proventos em pelo menos 4 dos 5 últimos
            anos, têm DY 12m ≥ 4%, lucro e payout de até 100%.
          </Explain>
          <Explain title="FIIs: filtro">{G.fiiFiltro}</Explain>
          <Explain title="Nota de renda">{G.divNota}</Explain>
          <Explain title="Preço teto">{G.divTeto}</Explain>
          <Explain title="Alertas">
            Não tiram do ranking, só avisam: DY 12m muito acima da média (provento extraordinário), proventos em queda, payout
            alto, dívida alta, VP do FII caindo e DY de FII muito acima do CDI (risco de crédito).
          </Explain>
          <Explain title="Fontes">
            Yahoo Finance (cotação, proventos e fundamentos; às vezes faltam dados, que aparecem como &ldquo;sem dado&rdquo;),
            informe mensal da CVM (FIIs) e CDI do Banco Central. Comentário da IA (Groq) para os 5 melhores de cada lista.
          </Explain>
        </div>
      </details>

      <Group title="Ações · melhores pagadoras" picks={acoes} live={live} />
      <Group title="Fundos imobiliários · melhores pagadores" picks={fiis} live={live} />
    </>
  );
}

function Group({ title, picks, live }: { title: string; picks: DividendPick[]; live: Record<string, LiveQuote> }) {
  if (!picks.length) return null;
  const top = picks.slice(0, TOP);
  return (
    <>
      <h2 className="mt-2 text-base font-semibold">{title}</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        {top.map((p) => (
          <DividendCard key={p.code} p={p} quote={live[p.code]} />
        ))}
      </div>
      <SectionTable title={`Ranking completo (${picks.length})`} legend="Situação recalculada com o preço de agora" minWidth={1100}>
        <thead>
          <tr>
            <th>#</th>
            <th>Código</th>
            <th className="center"><InfoTip text={G.divNota}>Nota</InfoTip></th>
            <th className="num"><InfoTip text={G.divDy12}>DY 12m</InfoTip></th>
            <th className="num">{picks[0].kind === "acao" ? <InfoTip text={G.divDy5}>DY 5 anos</InfoTip> : <InfoTip text={G.fiiPvp}>P/VP</InfoTip>}</th>
            <th className="num"><InfoTip text={G.divTeto}>Preço teto</InfoTip></th>
            <th className="num"><InfoTip text={G.agora}>Agora</InfoTip></th>
            <th className="num"><InfoTip text={G.divMargem}>Margem</InfoTip></th>
            <th>Situação</th>
            <th className="num"><InfoTip text={G.liquidez}>Liquidez</InfoTip></th>
            <th>Alerta</th>
          </tr>
        </thead>
        <tbody>
          {picks.map((p) => {
            const price = live[p.code]?.price ?? p.price;
            const st = ceilingSituation(price, p.teto);
            const m = ceilingMargin(price, p.teto);
            const pvp = ((p.metrics?.fundamentos ?? {}) as { p_vp?: number }).p_vp;
            return (
              <tr key={p.code}>
                <td className="mono text-muted">{p.rank}</td>
                <td className="mono font-semibold whitespace-nowrap" title={p.name ?? undefined}>{p.code}</td>
                <td className="center"><ScoreChip score={p.score} /></td>
                <td className="num">{fmtPctAbs(p.dy12, 1)}</td>
                <td className="num">{p.kind === "acao" ? fmtPctAbs(p.dy5, 1) : pvp != null ? fmtPrice(pvp) : "—"}</td>
                <td className="num">{fmtPrice(p.teto)}</td>
                <td className="num">{fmtPrice(price)}</td>
                <td className={`num ${posNegClass(m)}`}>{fmtPct(m)}</td>
                <td>
                  {st ? (
                    <InfoTip text={st.detail} className="info-tip--plain">
                      <Pill tone={st.tone} size="sm" className="whitespace-nowrap">{st.label}</Pill>
                    </InfoTip>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="num">{fmtCompact(p.fin_volume)}</td>
                <td className="max-w-[280px] truncate text-xs text-muted" title={(p.alerts ?? []).join(" · ")}>
                  {p.alerts?.[0] ?? ""}
                </td>
              </tr>
            );
          })}
        </tbody>
      </SectionTable>
    </>
  );
}

function DividendCard({ p, quote }: { p: DividendPick; quote?: LiveQuote }) {
  const price = quote?.price ?? p.price;
  const st = ceilingSituation(price, p.teto);
  const m = ceilingMargin(price, p.teto);
  const series = dividendSeries(p);
  const max = Math.max(...series.map((s) => s.value), 0);
  const ai = p.ai;
  return (
    <article className="card flex min-w-0 flex-col gap-3.5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono text-[13px] text-muted">#{p.rank}</span>
            <span className="mono text-lg font-semibold">{p.code}</span>
            {st && (
              <InfoTip text={st.detail} className="info-tip--plain">
                <Pill tone={st.tone} size="sm">{st.label}</Pill>
              </InfoTip>
            )}
          </div>
          {p.name && <p className="mt-0.5 truncate text-[13px] text-muted">{p.name}</p>}
        </div>
        <span className="shrink-0 text-xs text-muted">
          <InfoTip text={G.divNota}>Nota</InfoTip> <span className="mono font-semibold text-foreground">{p.score ?? "—"}</span>
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-[13px]">
        <Stat label={<InfoTip text={G.agora}>Agora</InfoTip>} value={brl(price)} />
        <Stat label={<InfoTip text={G.divTeto}>Preço teto</InfoTip>} value={brl(p.teto)} />
        <Stat label={<InfoTip text={G.divMargem}>Margem</InfoTip>} value={fmtPct(m)} className={posNegClass(m)} />
      </div>

      {series.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-muted">Proventos por {p.kind === "acao" ? "ano (o último é o ano corrente)" : "mês"} · R$ por {p.kind === "acao" ? "ação" : "cota"}</p>
          <div className="flex h-16 items-end gap-1">
            {series.map((s) => (
              <div key={s.label} className="flex min-w-0 flex-1 flex-col items-center gap-0.5" title={`${s.label}: R$ ${fmtPrice(s.value)}`}>
                <div className="w-full rounded-sm bg-[var(--pos)] opacity-70" style={{ height: `${max ? Math.max(2, (s.value / max) * 48) : 2}px` }} />
                <span className="mono text-[9px] text-muted">{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {dividendFacts(p).map((f) => (
          <Chip key={f.label} label={f.key in G ? <InfoTip text={G[f.key as keyof typeof G]}>{f.label}</InfoTip> : f.label} value={f.value} />
        ))}
      </div>

      {ai?.tese && (
        <div>
          <p className="mb-1 text-xs text-muted">Tese (IA)</p>
          <p className="text-sm leading-[1.6]">{ai.tese}</p>
          {ai.por_que_paga && <p className="mt-1 text-[13px] leading-[1.55] text-muted">{ai.por_que_paga}</p>}
        </div>
      )}

      {((p.alerts ?? []).length > 0 || (p.why ?? []).length > 0 || ai?.riscos?.length) && (
        <details className="border-t border-line pt-3">
          <summary className="flex items-center justify-between text-[13px] font-semibold">
            Pontos fortes, alertas e riscos
            <ChevronDown size={16} className="chevron text-muted" />
          </summary>
          <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5 text-[13px] leading-normal">
            <ListBlock title="Pontos fortes" items={p.why ?? []} />
            <ListBlock title="Alertas" items={p.alerts ?? []} />
            <ListBlock title="Riscos ao provento (IA)" items={ai?.riscos ?? []} />
            <ListBlock title="O que acompanhar (IA)" items={ai?.acompanhar ?? []} />
            <ListBlock title="Notícias consideradas" items={ai?.news ?? []} />
          </div>
        </details>
      )}

      <div>
        <TradeButton code={p.code} label={`Comprar ${p.code}`} className="btn-ghost" />
      </div>
    </article>
  );
}

function Stat({ label, value, className = "" }: { label: ReactNode; value: string; className?: string }) {
  return (
    <div className="rounded-lg border border-line p-2.5">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mono text-[15px] font-semibold ${className}`}>{value}</p>
    </div>
  );
}

function Explain({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 font-semibold text-foreground">{title}</p>
      <p>{children}</p>
    </div>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-muted">{title}</p>
      <ul className="list-disc space-y-1 pl-[18px]">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}
