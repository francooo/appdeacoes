"use client";

import { useRef, useState, useTransition } from "react";
import { positionReviewAction } from "@/app/carteira/actions";
import { InfoTip } from "@/components/info-tip";
import { Pill } from "@/components/ui";
import { fmtIsoDay, fmtPct, fmtPctAbs, fmtPrice, posNegClass } from "@/lib/format";
import { GLOSSARY } from "@/lib/glossary";
import {
  compareRows,
  RISK_INFO,
  THESIS_LABEL,
  type PositionReview,
  type ReviewBadge,
  type ReviewFundamentals,
} from "@/lib/position-review";

type State = { status: "idle" | "loading" | "done"; review: PositionReview | null; error: string | null };

const brl = (v: number | null | undefined) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};

/** Etiqueta da última revisão + botão "Revisar posição", que abre o painel. */
export function ReviewButton({ code, badge, today }: { code: string; badge?: ReviewBadge; today: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<State>({ status: "idle", review: null, error: null });
  const [pending, startTransition] = useTransition();

  const load = (atualizar: boolean) => {
    setState((s) => ({ status: "loading", review: atualizar ? s.review : null, error: null }));
    startTransition(async () => {
      try {
        const r = await positionReviewAction(code, atualizar);
        setState({ status: "done", review: r.review, error: r.error });
      } catch {
        setState((s) => ({ status: "done", review: s.review, error: "Não foi possível gerar a revisão agora." }));
      }
    });
  };

  const open = () => {
    ref.current?.showModal();
    if (state.status === "idle" || (state.review && state.review.reviewDate !== today)) load(false);
  };

  return (
    <>
      <div className="flex flex-col items-end gap-1">
        {badge && (
          <InfoTip text={`${GLOSSARY.riscoManter}\nÚltima revisão: ${fmtIsoDay(badge.reviewDate)}.`} className="info-tip--plain">
            <Pill tone={RISK_INFO[badge.risk].tone} size="sm">
              {`${RISK_INFO[badge.risk].label}${badge.reviewDate === today ? " · hoje" : ` · ${fmtIsoDay(badge.reviewDate).slice(0, 5)}`}`}
            </Pill>
          </InfoTip>
        )}
        <button type="button" onClick={open} className="text-xs underline" aria-haspopup="dialog">
          Revisar posição
        </button>
      </div>
      <dialog
        ref={ref}
        aria-label={`Revisão da posição em ${code}`}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        className="m-auto max-h-[90vh] w-[min(860px,95vw)] rounded-[14px] border border-line bg-surface p-0 text-foreground backdrop:bg-black/55"
      >
        <div className="flex flex-col gap-5 p-5 text-left font-sans font-normal whitespace-normal sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-muted">Revisão da posição · o que mudou desde a sua compra</p>
              <p className="mono mt-0.5 text-2xl font-semibold">{code}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              {state.review && (
                <button type="button" className="btn-ghost" disabled={pending} onClick={() => load(true)}>
                  {pending ? "Gerando…" : "Atualizar"}
                </button>
              )}
              <button type="button" onClick={() => ref.current?.close()} className="btn-ghost" aria-label="Fechar">
                Fechar
              </button>
            </div>
          </div>
          {state.status === "loading" && (
            <p className="text-[13px] text-muted">Comparando o dia da compra com hoje e pedindo a leitura da IA… (até 1 minuto)</p>
          )}
          {state.error && <p className="text-[13px] neg">{state.error}</p>}
          {state.review && <ReviewBody r={state.review} />}
        </div>
      </dialog>
    </>
  );
}

function ReviewBody({ r }: { r: PositionReview }) {
  const risk = RISK_INFO[r.risk];
  const raised = r.ai && r.riskFloor !== "baixo" && r.ai.risco === r.riskFloor;
  const rows = compareRows(r.compra, r.hoje);
  const p = r.period;
  return (
    <>
      {/* 1. Conclusão */}
      <section className="flex flex-col gap-2 rounded-[10px] bg-surface-2 px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <InfoTip text={GLOSSARY.riscoManter} className="info-tip--plain">
            <Pill tone={risk.tone} size="md">{risk.label}</Pill>
          </InfoTip>
          <span className="text-xs text-muted">
            {`Revisão de ${fmtIsoDay(r.reviewDate)} · primeira compra em ${fmtIsoDay(r.openedAt)} · preço médio ${brl(r.avgPrice)} · agora ${brl(r.price)}`}
          </span>
        </div>
        {r.ai ? (
          <p className="text-[15px] leading-[1.55]">{r.ai.resumo}</p>
        ) : (
          <p className="text-[13px] text-muted">A leitura da IA não respondeu; o risco abaixo é o das regras do sistema.</p>
        )}
        {raised && <p className="text-xs text-muted">O nível vem das regras do sistema (sinais abaixo): a IA não pode deixá-lo mais baixo.</p>}
      </section>

      {/* Sinais */}
      {r.signals.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">Sinais do sistema</h3>
          <ul className="flex flex-col gap-1.5 text-[13px]">
            {r.signals.map((s) => (
              <li key={s.key} className="flex gap-2">
                <span className={`mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full ${s.level === "alto" ? "bg-[var(--neg)]" : s.level === "medio" ? "bg-[var(--tone-ne)]" : "bg-[var(--pos)]"}`} />
                <span>{s.text}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 2. Na compra × hoje */}
      <section>
        <h3 className="mb-2 text-sm font-semibold">{`Na compra (${fmtIsoDay(r.compra.date)}) × hoje (${fmtIsoDay(r.hoje.date)})`}</h3>
        <div className="table-wrap">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-1.5 font-normal">Indicador</th>
                <th className="py-1.5 font-normal">Na compra</th>
                <th className="py-1.5 font-normal">Hoje</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-t border-line">
                  <td className="py-1.5 text-muted">
                    {row.key === "rs" ? <InfoTip text={GLOSSARY.forcaRelativa}>{row.label}</InfoTip> : row.label}
                  </td>
                  <td className="mono py-1.5">{row.then}</td>
                  <td className={`mono py-1.5 ${row.better == null ? "" : row.better ? "pos" : "neg"}`}>
                    {row.better == null ? "" : row.better ? "▲ " : "▼ "}
                    {row.now}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Aportes */}
      <section>
        <h3 className="mb-2 text-sm font-semibold">Seus aportes contra o preço de agora</h3>
        <ul className="flex flex-col text-[13px]">
          {r.aportes.map((a, i) => (
            <li key={`${a.date}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-t border-line py-1.5">
              <span>
                <span className="mono">{fmtIsoDay(a.date)}</span>
                <span className="text-muted">{` · ${a.qty} × ${brl(a.price)}`}</span>
                {a.trendThen && <span className="block text-xs text-muted">{`No dia: ${a.trendThen}${a.rsiThen != null ? `, RSI ${Math.round(a.rsiThen)}` : ""}`}</span>}
              </span>
              <span className={`mono ${posNegClass(a.resultPct)}`}>{`${fmtPct(a.resultPct)} (${brl(a.result)})`}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 4. No meio do caminho */}
      <section>
        <h3 className="mb-2 text-sm font-semibold">{`No meio do caminho (${fmtIsoDay(p.from)} → ${fmtIsoDay(p.to)})`}</h3>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Mini label={`${r.code}`} value={fmtPct(p.stockChg)} cls={posNegClass(p.stockChg)} />
          <Mini label="Ibovespa" value={fmtPct(p.ibovChg)} cls={posNegClass(p.ibovChg)} />
          <Mini label="CDI (estimado)" value={fmtPct(p.cdiChg)} />
          <Mini label="Maior queda" value={fmtPct(p.maxDrawdown)} cls="neg" hint={GLOSSARY.drawdown} />
        </div>
        <div className="mt-3 flex flex-col gap-2 text-[13px]">
          {(p.selicThen != null || p.selicNow != null) && (
            <p className="text-muted">
              {p.selicThen === p.selicNow
                ? `Selic sem mudança: ${fmtPctAbs(p.selicNow)} a.a.`
                : `Selic: ${fmtPctAbs(p.selicThen)} → ${fmtPctAbs(p.selicNow)} a.a.`}
            </p>
          )}
          {p.dividends.length > 0 && (
            <p>{`Proventos com data-com no período: ${p.dividends.map((d) => `${brl(d.value)} em ${fmtIsoDay(d.date)}`).join("; ")}.`}</p>
          )}
          {p.docs.length > 0 ? (
            <div>
              <p className="text-xs text-muted">Fatos relevantes e comunicados à CVM</p>
              <ul className="mt-1 flex flex-col gap-1">
                {p.docs.map((d) => (
                  <li key={d.link}>
                    <span className="mono text-muted">{fmtIsoDay(d.data)}</span>{" "}
                    <a href={d.link} target="_blank" rel="noopener noreferrer" className="underline">
                      {d.assunto ?? d.categoria}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-muted">Nenhum fato relevante ou comunicado à CVM registrado no período.</p>
          )}
          {p.news.length > 0 && (
            <div>
              <p className="text-xs text-muted">Notícias</p>
              <ul className="mt-1 flex flex-col gap-1">
                {p.news.map((n) => (
                  <li key={n.link}>
                    <a href={n.link} target="_blank" rel="noopener noreferrer" className="underline">{n.titulo}</a>
                    <span className="text-xs text-muted">{[n.veiculo, n.data ? fmtIsoDay(n.data) : null].filter(Boolean).join(" · ") ? ` · ${[n.veiculo, n.data ? fmtIsoDay(n.data) : null].filter(Boolean).join(" · ")}` : ""}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* 5. Tese original */}
      <section>
        <h3 className="mb-2 text-sm font-semibold">
          <InfoTip text={GLOSSARY.teseOriginal}>Tese da compra</InfoTip>
        </h3>
        {r.thesis ? (
          <div className="flex flex-col gap-1.5 text-[13px]">
            <p className="text-muted">
              {`Swing de ${fmtIsoDay(r.thesis.date)}: ${r.thesis.setup ?? "setup não registrado"}, nota ${r.thesis.score ?? "—"}. Hoje: ${r.thesis.nowInRanking ? `no ranking, nota ${r.thesis.nowScore ?? "—"}` : "fora do ranking do swing"}.`}
            </p>
            {r.thesis.tese && <p>{r.thesis.tese}</p>}
            {r.ai && <p className="font-semibold">{THESIS_LABEL[r.ai.tese_original_vale]}</p>}
          </div>
        ) : (
          <p className="text-[13px] text-muted">Compra sem tese registrada do swing (plano manual ou pela volatilidade).</p>
        )}
      </section>

      {/* 6. O que mudou e o que vigiar */}
      {r.ai && (
        <section className="grid gap-4 sm:grid-cols-2">
          <List title="Mudou para pior" items={r.ai.mudou_para_pior} color="var(--neg)" />
          <List title="Mudou para melhor" items={r.ai.mudou_para_melhor} color="var(--pos)" />
          <List title="Seguiu igual" items={r.ai.seguiu_igual} color="var(--muted)" />
          <List title="O que vigiar" items={r.ai.o_que_vigiar} color="var(--tone-ne)" />
        </section>
      )}

      {/* 7. Fundamentos */}
      {r.fundamentals && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">Fundamentos (Yahoo Finance)</h3>
          <Fundamentals now={r.fundamentals} prev={r.prevFundamentals} />
          <p className="mt-2 text-xs text-muted">
            Não existe foto dos fundamentos no dia da compra: a comparação é com a revisão anterior, quando houver.
          </p>
        </section>
      )}

      <p className="border-t border-line pt-3 text-xs text-muted">
        Comparação por regras fixas e leitura gerada por IA (Groq; os dados desta posição são enviados a ela). Preços do Yahoo Finance com
        cerca de 15 minutos de atraso. Não é recomendação de compra ou venda.
      </p>
    </>
  );
}

function Mini({ label, value, cls = "", hint }: { label: string; value: string; cls?: string; hint?: string }) {
  return (
    <div className="rounded-[10px] border border-line p-2.5">
      <p className="text-[11px] text-muted">{hint ? <InfoTip text={hint}>{label}</InfoTip> : label}</p>
      <p className={`mono mt-1 text-[15px] font-semibold ${cls}`}>{value}</p>
    </div>
  );
}

function List({ title, items, color }: { title: string; items: string[]; color: string }) {
  return (
    <div>
      <p className="mb-1 text-xs text-muted">{title}</p>
      {items.length ? (
        <ul className="flex flex-col gap-1 text-[13px]">
          {items.map((t) => (
            <li key={t} className="flex gap-2">
              <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
              <span>{t}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-muted">Nada a destacar.</p>
      )}
    </div>
  );
}

function Fundamentals({ now, prev }: { now: ReviewFundamentals; prev: ReviewFundamentals | null }) {
  const n = (v: number | null, d = 2) => (v == null ? "—" : v.toFixed(d).replace(".", ","));
  const items: { label: string; now: string; prev: string | null }[] = [
    { label: "P/L", now: n(now.pe, 1), prev: prev ? n(prev.pe, 1) : null },
    { label: "P/VP", now: n(now.pb), prev: prev ? n(prev.pb) : null },
    { label: "ROE", now: fmtPctAbs(now.roe, 1), prev: prev ? fmtPctAbs(prev.roe, 1) : null },
    { label: "Margem líquida", now: fmtPctAbs(now.netMargin, 1), prev: prev ? fmtPctAbs(prev.netMargin, 1) : null },
    { label: "Dívida / patrimônio", now: now.debtToEquity == null ? "—" : `${n(now.debtToEquity)}×`, prev: prev ? (prev.debtToEquity == null ? "—" : `${n(prev.debtToEquity)}×`) : null },
    { label: "DY 12m", now: fmtPctAbs(now.dy12), prev: prev ? fmtPctAbs(prev.dy12) : null },
    { label: "Preço-alvo médio", now: brl(now.targetMean), prev: prev ? brl(prev.targetMean) : null },
  ].filter((i) => i.now !== "—");
  return (
    <dl className="grid grid-cols-1 gap-x-5 text-[13px] sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label} className="flex justify-between gap-3 border-b border-line py-1.5">
          <dt className="text-muted">{i.label}</dt>
          <dd className="mono">
            {i.prev != null && i.prev !== i.now && <span className="text-muted">{`${i.prev} (${fmtIsoDay(prev?.date ?? "")}) → `}</span>}
            {i.now}
          </dd>
        </div>
      ))}
    </dl>
  );
}
