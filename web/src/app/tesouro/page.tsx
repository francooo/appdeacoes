import type { Metadata } from "next";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { InfoTip } from "@/components/info-tip";
import { PageSkeleton } from "@/components/page-skeleton";
import { Disclaimer, EmptyState, Kpi, PageHeading, Pill, SectionTable } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLatestAnalyses, getTesouro } from "@/lib/db";
import { fmtIsoDay, fmtPrice } from "@/lib/format";
import { GLOSSARY as G } from "@/lib/glossary";
import { tradingStatus } from "@/lib/market";
import { macroRates } from "@/lib/market-data";
import { fmtTesouroRate, groupTesouro, tesouroExplanation, tesouroMinimum, tesouroSignal } from "@/lib/tesouro";

export const metadata: Metadata = { title: "Tesouro Direto · Análise de Ações" };

export default function TesouroPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Tesouro />
    </Suspense>
  );
}

const pct = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);

async function Tesouro() {
  const user = await requireUser();
  const [titles, rates, analyses] = await Promise.all([getTesouro(), macroRates(), getLatestAnalyses()]);
  const status = tradingStatus();
  const groups = groupTesouro(titles);
  const day = titles[0]?.data ?? null;

  return (
    <>
      <Header userName={user.name ?? user.email} active="/tesouro" stocks={analyses} status={status} />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-8">
        <PageHeading title="Tesouro Direto">
          {day ? (
            <>
              Taxas da manhã de <span className="mono">{fmtIsoDay(day)}</span> (Tesouro Transparente, arquivo oficial).
            </>
          ) : (
            "Taxas oficiais do Tesouro Transparente."
          )}
        </PageHeading>

        <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Kpi label="Selic meta" hint={G.tdSelic}>
            <span className="kpi__value">{pct(rates.selic)}</span>
          </Kpi>
          <Kpi label="CDI (ao ano)" hint={G.tdCdi}>
            <span className="kpi__value">{pct(rates.cdi)}</span>
          </Kpi>
          <Kpi label="IPCA 12 meses" hint={G.tdIpca}>
            <span className="kpi__value">{pct(rates.ipca12m)}</span>
          </Kpi>
        </section>

        {groups.length === 0 ? (
          <EmptyState title="Sem taxas carregadas ainda">
            O workflow &quot;Tesouro Direto · taxas do dia&quot; carrega as taxas todo dia útil às 11h.
          </EmptyState>
        ) : (
          groups.map((g) => (
            <SectionTable key={g.key} title={g.label} legend={g.hint} minWidth={760}>
              <thead>
                <tr>
                  <th>Título</th>
                  <th className="num"><InfoTip text={G.tdTaxa}>Taxa de compra</InfoTip></th>
                  <th className="num"><InfoTip text={G.tdPreco}>Preço do título</InfoTip></th>
                  <th className="num"><InfoTip text={G.tdMinimo}>Mínimo</InfoTip></th>
                  <th className="num"><InfoTip text={G.tdFaixa}>12 meses (mín. – máx.)</InfoTip></th>
                  <th><InfoTip text={G.tdSinal}>Taxa x média</InfoTip></th>
                </tr>
              </thead>
              <tbody>
                {g.titles.map((t) => {
                  const sig = tesouroSignal(t);
                  return (
                    <tr key={`${t.tipo}-${t.vencimento}`}>
                      <td className="whitespace-nowrap">
                        <InfoTip text={tesouroExplanation(t)} className="info-tip--plain">
                          <span>
                            <span className="font-semibold">{t.tipo}</span>{" "}
                            <span className="mono">{t.vencimento.slice(0, 4)}</span>
                            <span className="block text-[11px] text-muted">vence em {fmtIsoDay(t.vencimento)}</span>
                          </span>
                        </InfoTip>
                      </td>
                      <td className="num whitespace-nowrap font-semibold">{fmtTesouroRate(t.tipo, t.taxa_compra)}</td>
                      <td className="num">R$ {fmtPrice(t.pu_compra)}</td>
                      <td className="num">R$ {fmtPrice(tesouroMinimum(t.pu_compra))}</td>
                      <td className="num whitespace-nowrap">
                        {pct(t.min12m)} – {pct(t.max12m)}
                      </td>
                      <td>{sig ? <Pill tone={sig.tone} size="sm" className="whitespace-normal text-left">{sig.label}</Pill> : <span className="text-muted">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </SectionTable>
          ))
        )}

        <Disclaimer>
          Taxas de referência do arquivo oficial do Tesouro Transparente, atualizado todo dia útil com o dia anterior: o
          preço no site do Tesouro muda ao longo do dia e nem todo título da lista está à venda. Selic, CDI e IPCA: Banco
          Central. Não é recomendação de investimento.
        </Disclaimer>
      </main>
    </>
  );
}
