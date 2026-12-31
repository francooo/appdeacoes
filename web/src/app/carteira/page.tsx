import type { Metadata } from "next";
import { after } from "next/server";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { InfoTip } from "@/components/info-tip";
import { PageSkeleton } from "@/components/page-skeleton";
import { CvmDocList } from "@/components/cvm-docs";
import { CashCheckButton, CashMoveButton, PlanButton, RenewPlanButton, RevokeButton, TradeButton } from "@/components/portfolio-forms";
import { Card, Disclaimer, EmptyState, Kpi, PageHeading, Pill, SectionTable } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLatestAnalyses } from "@/lib/db";
import { fmtIsoDay, fmtPct, fmtPrice, posNegClass } from "@/lib/format";
import { tradingStatus } from "@/lib/market";
import { buysSummary, CASH_LABELS, cashEffect, holdingExplanation, PLAN_ORIGIN_LABELS, RANGE52_LABELS, RANGE52_TONES, range52Explanation, rangeExplanation, resultExplanation, type PositionView } from "@/lib/portfolio";
import { GLOSSARY as G } from "@/lib/glossary";
import { getPortfolio } from "@/lib/portfolio-db";
import { payerExplanation, type DividendPayer } from "@/lib/dividends";
import { ReviewButton } from "@/components/position-review";
import { RISK_INFO, type ReviewBadge } from "@/lib/position-review";
import { autoReviewExpired } from "@/lib/position-review-server";

export const metadata: Metadata = { title: "Carteira · Análise de Ações" };

export default function PortfolioPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Portfolio />
    </Suspense>
  );
}

const brl = (v: number | null | undefined) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};
const brlSigned = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}R$ ${fmtPrice(Math.abs(v))}`);

async function Portfolio() {
  const user = await requireUser();
  const [data, analyses] = await Promise.all([getPortfolio(user.userId), getLatestAnalyses()]);
  const status = tradingStatus();
  // Prazo vencido: prepara a reavaliação do dia depois da resposta, sem atrasar a tela.
  const expired = data.open.filter((p) => p.status.key === "prazo").map((p) => p.code);
  if (expired.length) after(() => autoReviewExpired(user.userId, expired, data.reviews));
  const t = data.totals;
  const tradesByCode = new Map<string, typeof data.trades>();
  for (const tr of data.trades) tradesByCode.set(tr.code, [...(tradesByCode.get(tr.code) ?? []), tr]);

  return (
    <>
      <Header userName={user.name ?? user.email} active="/carteira" stocks={analyses} status={status} />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-8">
        <PageHeading title="Carteira">
          Suas operações, as faixas de cada ação e o que o plano manda fazer agora. Cotação com cerca de 15 minutos de atraso.
        </PageHeading>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid flex-1 grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="Investido em ações">
              <span className="mono text-xl font-semibold">{brl(t.invested)}</span>
            </Kpi>
            <Kpi label="Valor agora">
              <span className="mono text-xl font-semibold">{brl(t.marketValue)}</span>
            </Kpi>
            <Kpi label="Resultado em aberto">
              <span className={`mono text-xl font-semibold ${posNegClass(t.openResult)}`}>{brlSigned(t.openResult)}</span>
            </Kpi>
            <Kpi label="Resultado realizado">
              <span className={`mono text-xl font-semibold ${posNegClass(t.realized)}`}>{brlSigned(t.realized)}</span>
            </Kpi>
          </div>
          <TradeButton label="Nova operação" />
        </div>

        <CashSection data={data} />

        {data.open.length === 0 ? (
          <EmptyState title="Nenhuma ação em carteira">
            Lance a sua primeira compra em &quot;Nova operação&quot;. O sistema cria o stop e os alvos e passa a dizer quando
            realizar, vender ou reforçar.
          </EmptyState>
        ) : (
          <SectionTable title="Posições" legend="Orientação calculada pelo plano de cada ação" minWidth={1400}>
            <thead>
              <tr>
                <th>Ação</th>
                <th className="num">Qtd.</th>
                <th className="num"><InfoTip text={G.cartPrecoMedio}>Preço médio</InfoTip></th>
                <th className="num"><InfoTip text={G.cartAgora}>Agora</InfoTip></th>
                <th className="num"><InfoTip text={G.cartResultado}>Resultado</InfoTip></th>
                <th className="num"><InfoTip text={G.cartStop}>Stop</InfoTip></th>
                <th className="num"><InfoTip text={G.cartAlvo1}>Alvo 1</InfoTip></th>
                <th className="num"><InfoTip text={G.cartAlvo2}>Alvo 2</InfoTip></th>
                <th><InfoTip text={G.cartFaixas}>Faixas</InfoTip></th>
                <th className="num"><InfoTip text={G.cart52}>52 semanas</InfoTip></th>
                <th className="num"><InfoTip text={G.cartNaOperacao}>Na operação</InfoTip></th>
                <th><InfoTip text={G.cartOrientacao}>Orientação</InfoTip></th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.open.map((p) => (
                <PositionRow
                  key={p.code}
                  p={p}
                  payer={data.payers.find((d) => d.code === p.code)}
                  review={data.reviews.find((r) => r.code === p.code)}
                  today={new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })}
                />
              ))}
            </tbody>
          </SectionTable>
        )}

        {data.open.length > 0 && (
          <Card title="Fatos relevantes e comunicados · últimos 30 dias">
            <CvmDocList docs={data.docs} showCode />
          </Card>
        )}

        {data.trades.length > 0 && (
          <SectionTable title="Histórico de lançamentos" minWidth={760}>
            <thead>
              <tr>
                <th>Data</th>
                <th>Ação</th>
                <th>Tipo</th>
                <th className="num">Qtd.</th>
                <th className="num">Preço</th>
                <th className="num">Total</th>
                <th>Observação</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...data.trades].reverse().map((tr) => (
                <tr key={tr.id} className={tr.revoked_at ? "opacity-50" : ""}>
                  <td className="mono">{fmtIsoDay(tr.traded_at)}</td>
                  <td className="mono font-semibold">{tr.code}</td>
                  <td>
                    {tr.side === "compra" ? "Compra" : "Venda"}
                    {tr.revoked_at && <span className="ml-2 text-xs text-muted">(anulado)</span>}
                  </td>
                  <td className="num">{tr.qty.toLocaleString("pt-BR")}</td>
                  <td className="num">{fmtPrice(tr.price)}</td>
                  <td className="num">{fmtPrice(tr.qty * tr.price)}</td>
                  <td className="max-w-[240px] truncate text-muted">{tr.note ?? ""}</td>
                  <td className="text-right">
                    {!tr.revoked_at && (
                      <RevokeButton id={tr.id} label={`a ${tr.side} de ${tr.qty} ${tr.code} em ${fmtIsoDay(tr.traded_at)}`} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </SectionTable>
        )}

        {data.closed.length > 0 && (
          <SectionTable title="Encerradas" minWidth={420}>
            <thead>
              <tr>
                <th>Ação</th>
                <th>Última operação</th>
                <th className="num">Resultado realizado</th>
              </tr>
            </thead>
            <tbody>
              {data.closed.map((c) => (
                <tr key={c.code}>
                  <td className="mono font-semibold">{c.code}</td>
                  <td className="mono">{c.lastTradeAt ? fmtIsoDay(c.lastTradeAt) : "—"}</td>
                  <td className={`num ${posNegClass(c.realized)}`}>{brlSigned(c.realized)}</td>
                </tr>
              ))}
            </tbody>
          </SectionTable>
        )}

        <Disclaimer>
          Orientações calculadas por regras fixas sobre o plano de cada ação, com cotação de cerca de 15 minutos de atraso.
          Não substituem a ordem de stop na corretora. Não é recomendação de investimento.
        </Disclaimer>
        <p className="text-center text-xs text-muted">
          Quer conversar sobre uma posição? Use o botão <span className="font-semibold">Assistente</span> no canto inferior direito.
        </p>
      </main>
    </>
  );
}

function PositionRow({ p, payer, review, today }: { p: PositionView; payer?: DividendPayer; review?: ReviewBadge; today: string }) {
  const s = p.status;
  return (
    <tr>
      <td className="whitespace-nowrap">
        <span className="mono font-semibold">{p.code}</span>
        {payer && (
          <InfoTip text={payerExplanation(payer, p.price)} className="info-tip--plain ml-2">
            <Pill tone="su" size="sm">Boa pagadora</Pill>
          </InfoTip>
        )}
        {p.plan && <p className="text-[11px] text-muted">{PLAN_ORIGIN_LABELS[p.plan.origem]}</p>}
        {p.buys.length > 1 && <p className="text-[11px] text-muted">{`${p.buys.length} compras: ${buysSummary(p.buys)}`}</p>}
      </td>
      <td className="num">{p.qty.toLocaleString("pt-BR")}</td>
      <td className="num">{fmtPrice(p.avgPrice)}</td>
      <td className="num">{fmtPrice(p.price)}</td>
      <td className={`num ${posNegClass(p.openResult)}`}>
        <InfoTip text={resultExplanation(p)} className="info-tip--plain">
          <span>
            {brlSigned(p.openResult)}
            <span className="block text-xs">{fmtPct(p.openResultPct)}</span>
          </span>
        </InfoTip>
      </td>
      <td className="num neg">{fmtPrice(p.plan?.stop)}</td>
      <td className="num pos">{fmtPrice(p.plan?.alvo1)}</td>
      <td className="num pos">{fmtPrice(p.plan?.alvo2)}</td>
      <td className="min-w-[150px]">
        <InfoTip text={rangeExplanation(p)} className="info-tip--plain block w-full">
          <span className="block w-full py-1">
            <LevelBar progress={s.progress} />
            <span className="mt-1 block text-[11px] text-muted">
              {s.next ? `${s.next.label}: falta ${fmtPct(s.next.distPct, 1)}` : p.plan ? "Alvos atingidos" : "Sem plano"}
            </span>
          </span>
        </InfoTip>
      </td>
      <td className="num whitespace-nowrap">
        <InfoTip text={range52Explanation(p.code, p.price, p.range52)} className="info-tip--plain">
          <span>
            {p.range52 ? (
              <span className="block text-xs">
                {fmtPrice(p.range52.min)} – {fmtPrice(p.range52.max)}
              </span>
            ) : (
              "—"
            )}
            {p.range52?.evento && (
              <Pill tone={RANGE52_TONES[p.range52.evento]} size="sm" className="mt-1">
                {RANGE52_LABELS[p.range52.evento]}
              </Pill>
            )}
          </span>
        </InfoTip>
      </td>
      <td className="num whitespace-nowrap">
        <InfoTip text={holdingExplanation(p)} className="info-tip--plain">
          <span>
            {p.tradingDays != null ? `${p.tradingDays} preg.` : "—"}
            {p.weeks != null && (
              <span className="block text-xs text-muted">
                {p.weeks.toLocaleString("pt-BR")} sem.{p.plan ? ` / ${p.plan.prazo_pregoes} preg.` : ""}
              </span>
            )}
            {p.prazoStart && p.openedAt && p.prazoStart !== p.openedAt && (
              <span className="block text-xs text-muted">{`prazo: ${p.prazoDays} desde ${fmtIsoDay(p.prazoStart).slice(0, 5)}`}</span>
            )}
          </span>
        </InfoTip>
      </td>
      <td className="min-w-[200px]">
        <InfoTip text={s.detail} className="info-tip--plain">
          <Pill tone={s.tone} size="sm" className="whitespace-normal text-left">{s.label}</Pill>
        </InfoTip>
        {s.key === "prazo" && <Reassess p={p} review={review} today={today} />}
        {p.sizing && <SizingLine p={p} />}
      </td>
      <td className="whitespace-nowrap">
        <div className="flex flex-col items-end gap-1.5">
          <TradeButton code={p.code} side="venda" label="Vender" className="text-xs underline" maxQty={p.qty} />
          <TradeButton code={p.code} side="compra" label="Comprar mais" className="text-xs underline" />
          <PlanButton code={p.code} plan={p.plan} />
          <ReviewButton code={p.code} badge={review} today={today} />
        </div>
      </td>
    </tr>
  );
}

/**
 * Prazo vencido: a reavaliação automática (revisão do dia) e as duas saídas.
 * Com risco alto, "Encerrar" vem primeiro.
 */
function Reassess({ p, review, today }: { p: PositionView; review?: ReviewBadge; today: string }) {
  const fresh = review && review.reviewDate === today ? review : undefined;
  const high = fresh?.risk === "alto";
  const sell = (
    <TradeButton key="sell" code={p.code} side="venda" label="Encerrar" className={high ? "btn-primary" : "btn-ghost"} maxQty={p.qty} defaultQty={p.qty} />
  );
  const renew = <RenewPlanButton key="renew" code={p.code} className={high ? "btn-ghost" : "btn-primary"} />;
  return (
    <div className="mt-2 flex max-w-[260px] flex-col gap-1.5 whitespace-normal text-xs">
      <p className="font-medium">
        <InfoTip text={G.prazoVencido}>Reavaliação</InfoTip>
      </p>
      {fresh ? (
        <>
          <Pill tone={RISK_INFO[fresh.risk].tone} size="sm">{`${RISK_INFO[fresh.risk].label} · hoje`}</Pill>
          {fresh.resumo && <p className="text-muted">{fresh.resumo}</p>}
          <p className="text-muted">Detalhes em &quot;Revisar posição&quot;.</p>
        </>
      ) : (
        <p className="text-muted">
          Sendo preparada: abra a Carteira de novo em instantes, ou use &quot;Revisar posição&quot; para gerar agora.
        </p>
      )}
      <div className="flex flex-wrap gap-1.5">{high ? [sell, renew] : [renew, sell]}</div>
    </div>
  );
}

/** Quanto vender ou comprar agora, pela regra do 1% de risco, com o atalho para lançar. */
function SizingLine({ p }: { p: PositionView }) {
  const z = p.sizing!;
  const act = z.kind !== "manter" && z.qty > 0;
  return (
    <div className="mt-2 flex max-w-[260px] flex-col items-start gap-1 whitespace-normal text-xs">
      <InfoTip text={`${z.detail}\n\n${G.cartAcaoSugerida}`} className="info-tip--plain">
        <span>
          <span className="text-muted">Ação sugerida: </span>
          <span className={`font-medium ${z.tone === "dn" ? "neg" : z.tone === "su" || z.tone === "up" ? "pos" : ""}`}>{z.label}</span>
        </span>
      </InfoTip>
      {act && (
        <TradeButton
          code={p.code}
          side={z.kind === "comprar" ? "compra" : "venda"}
          label={z.kind === "comprar" ? `Lançar compra de ${z.qty}` : `Lançar venda de ${z.qty}`}
          className="text-xs underline"
          maxQty={z.kind === "comprar" ? undefined : p.qty}
          defaultQty={z.qty}
        />
      )}
    </div>
  );
}

/** Barra do stop (esquerda, vermelho) ao alvo 2 (direita, verde) com o preço de agora. */
function LevelBar({ progress }: { progress: number | null }) {
  if (progress == null) return <span className="block h-1.5 rounded-full bg-[var(--line)]" />;
  return (
    <span className="relative block h-1.5 rounded-full" style={{ background: "linear-gradient(90deg, var(--neg), var(--line) 40%, var(--pos))" }}>
      <span
        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--surface)] bg-foreground"
        style={{ left: `${progress * 100}%` }}
        aria-label={`Posição entre o stop e o alvo 2: ${Math.round(progress * 100)}%`}
      />
    </span>
  );
}

type PortfolioData = Awaited<ReturnType<typeof getPortfolio>>;

/** Caixa na corretora: o que o sistema calcula, a última conferência e os movimentos. */
function CashSection({ data }: { data: PortfolioData }) {
  const c = data.cash;
  const check = c.lastCheck;
  return (
    <Card
      title="Caixa na corretora"
      aside={
        <div className="flex flex-wrap gap-2">
          <CashMoveButton />
          {c.started && <CashCheckButton saldoSistema={c.saldo} />}
        </div>
      }
    >
      {!c.started ? (
        <p className="text-sm text-muted">
          Lance quanto você já colocou na corretora (um aporte com o total). O sistema desconta as compras, soma as vendas e
          mostra o caixa que deveria estar lá, para você conferir com o saldo da corretora.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="Caixa">
              <InfoTip text={G.cartCaixa}>
                <span className={`mono text-xl font-semibold ${c.saldo < 0 ? "neg" : ""}`}>{brl(c.saldo)}</span>
              </InfoTip>
            </Kpi>
            <Kpi label="Aportado líquido">
              <InfoTip text={G.cartAportado}>
                <span className="mono text-xl font-semibold">{brl(c.aportado)}</span>
              </InfoTip>
            </Kpi>
            <Kpi label="Patrimônio">
              <InfoTip text={G.cartPatrimonio}>
                <span className="mono text-xl font-semibold">{brl(c.patrimonio)}</span>
              </InfoTip>
            </Kpi>
            <Kpi label="Resultado total">
              <InfoTip text={G.cartResultadoTotal}>
                <span className={`mono text-xl font-semibold ${posNegClass(c.resultadoTotal)}`}>{brlSigned(c.resultadoTotal)}</span>
              </InfoTip>
            </Kpi>
          </div>
          {c.saldo < 0 && (
            <p role="alert" className="alert-error">
              O caixa ficou negativo: as compras passam do que foi aportado. Lance o aporte que falta em &quot;Novo movimento&quot;.
            </p>
          )}
          <p className="text-xs text-muted">
            {check
              ? `Última conferência em ${fmtIsoDay(check.checked_at.slice(0, 10))}: ${
                  check.diferenca === 0 ? "conferiu com a corretora" : `diferença de ${brlSigned(check.diferenca)}`
                }.`
              : "Ainda não conferido com a corretora."}{" "}
            Compras {brl(c.compras)} · vendas {brl(c.vendas)} · proventos {brl(c.proventos)} · taxas {brl(c.taxas)}
            {c.ajustes !== 0 ? ` · ajustes ${brlSigned(c.ajustes)}` : ""}.
          </p>
          {data.moves.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead>
                  <tr className="text-left text-muted">
                    <th className="py-1.5 font-medium">Data</th>
                    <th className="py-1.5 font-medium">Tipo</th>
                    <th className="num py-1.5 font-medium">Valor</th>
                    <th className="py-1.5 font-medium">Observação</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.moves.map((m) => (
                    <tr key={m.id} className={`border-t border-line ${m.revoked_at ? "opacity-50" : ""}`}>
                      <td className="mono py-1.5">{fmtIsoDay(m.moved_at)}</td>
                      <td className="py-1.5">
                        {CASH_LABELS[m.kind]}
                        {m.revoked_at && <span className="ml-2 text-xs text-muted">(anulado)</span>}
                      </td>
                      <td className={`num py-1.5 ${posNegClass(cashEffect(m))}`}>{brlSigned(cashEffect(m))}</td>
                      <td className="max-w-[240px] truncate py-1.5 text-muted">{m.note ?? ""}</td>
                      <td className="py-1.5 text-right">
                        {!m.revoked_at && <RevokeButton cash id={m.id} label={`o movimento de ${CASH_LABELS[m.kind].toLowerCase()} de ${brl(Math.abs(m.valor))} em ${fmtIsoDay(m.moved_at)}`} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
