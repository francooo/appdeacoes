import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CompanyButton, type SwingToday } from "@/components/company-modal";
import { DividendsView } from "@/components/dividends-view";
import { Header } from "@/components/header";
import { ChevronDown } from "@/components/icons";
import { InfoTip } from "@/components/info-tip";
import { MarketPanel } from "@/components/market-panel";
import { PageSkeleton } from "@/components/page-skeleton";
import { Sparkline } from "@/components/sparkline";
import { Chip, Disclaimer, EmptyState, Kpi, Level, PageHeading, Pill, ScoreChip, SectionTable } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getCvmDocuments, getLatestAnalyses, getLatestDividends, getLatestSwing, getMarket, getSparklines, type SwingKind, type SwingPick, type SwingRun } from "@/lib/db";
import { cvmTitle, docsFor, type CvmDocument } from "@/lib/cvm";
import {
  confidenceLabel,
  fmtCompact,
  fmtDateTime,
  fmtDayMonth,
  fmtDecimal,
  fmtPct,
  fmtPctAbs,
  fmtPrice,
  fmtRatio,
  posNegClass,
  verdictTone,
} from "@/lib/format";
import { GLOSSARY as G, verdictHelp } from "@/lib/glossary";
import { getLiveQuotes } from "@/lib/live-quotes";
import { tradingStatus } from "@/lib/market";
import { rareEarthTickers } from "@/lib/terras-raras/load";
import {
  filtersQuery,
  hasPlan,
  HORIZONS,
  maxEntry,
  pickSituation,
  readFilters,
  rewardRisk,
  swingRows,
  triggerState,
  type LiveQuote,
  type SwingFilters,
} from "@/lib/swing";

export const metadata: Metadata = { title: "Recomendações · Análise de Ações" };

export default function RecommendationsPage(props: PageProps<"/recomendacoes">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Swing searchParams={props.searchParams} />
    </Suspense>
  );
}

const brl = (v: number | null | undefined) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};

/** Seletor da página: swing de ações, swing de FIIs ou melhores para dividendos. */
type Tab = SwingKind | "dividendos";

/** Endereço da página com o tipo e os filtros. */
const pageHref = (tab: Tab, query = "") =>
  tab === "acoes" ? `/recomendacoes${query}` : `/recomendacoes?tipo=${tab}${query.replace(/^\?/, "&")}`;

async function Swing({ searchParams }: { searchParams: PageProps<"/recomendacoes">["searchParams"] }) {
  const sp = await searchParams;
  if (sp.tipo === "dividendos") return <Dividends />;
  const user = await requireUser();
  const kind: SwingKind = sp.tipo === "fiis" ? "fiis" : "acoes";
  const filters = readFilters((k) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  });
  const [data, sparks, analyses, market] = await Promise.all([
    getLatestSwing(kind),
    getSparklines(60),
    getLatestAnalyses(),
    getMarket(),
  ]);
  const status = tradingStatus();
  const codes = data?.picks.map((p) => p.code) ?? [];
  const [live, docs] = await Promise.all([
    codes.length ? getLiveQuotes(codes) : Promise.resolve({} as Awaited<ReturnType<typeof getLiveQuotes>>),
    kind === "fiis" ? Promise.resolve([] as CvmDocument[]) : getCvmDocuments(codes, 3), // IPE da CVM: só companhias
  ]);

  return (
    <>
      <Header userName={user.name ?? user.email} active="/recomendacoes" stocks={analyses} status={status} />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-8">
        <PageHeading title="Recomendações" aside={<MarketPanel quotes={market} status={status} />}>
          {data && (
            <>
              Varredura de <span className="mono">{fmtDateTime(data.run.created_at)}</span>
              {planDate(data.picks) && (
                <>
                  {" "}· plano e IA com o fechamento de <span className="mono">{planDate(data.picks)}</span>
                </>
              )}
            </>
          )}
        </PageHeading>

        <KindTabs kind={kind} />

        {!data ? (
          <EmptyState title="Nenhuma varredura ainda">
            O screener roda junto com a análise diária no GitHub Actions{kind === "fiis" ? " (swing de FIIs depois do swing de ações)" : ""}.
          </EmptyState>
        ) : (
          <Content
            kind={kind}
            run={data.run}
            picks={data.picks}
            sparks={sparks}
            live={live}
            docs={docs}
            marketOpen={status.open}
            filters={filters}
            analysisCodes={analyses.map((a) => a.code)}
          />
        )}

        <Disclaimer>
          Swing trade envolve risco de perda. Critérios técnicos sem backtest e vereditos gerados por IA.
          {kind === "fiis" && " Fundamentos do informe mensal da CVM e proventos do Yahoo Finance; FII também pode cortar proventos e perder patrimônio."}{" "}
          Não é recomendação de investimento.
        </Disclaimer>
      </main>
    </>
  );
}

/** Recomendações → Dividendos: ranking semanal com a cotação de agora. */
async function Dividends() {
  const user = await requireUser();
  const [data, analyses, market] = await Promise.all([getLatestDividends(), getLatestAnalyses(), getMarket()]);
  const status = tradingStatus();
  const codes = data ? [...data.acoes, ...data.fiis].map((p) => p.code) : [];
  const live = codes.length ? await getLiveQuotes(codes).catch(() => ({}) as Awaited<ReturnType<typeof getLiveQuotes>>) : {};
  return (
    <>
      <Header userName={user.name ?? user.email} active="/recomendacoes" stocks={analyses} status={status} />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-8">
        <PageHeading title="Recomendações" aside={<MarketPanel quotes={market} status={status} />}>
          Melhores para receber dividendos: quem paga bem de forma sustentável e se o preço está abaixo do teto.
        </PageHeading>
        <KindTabs kind="dividendos" />
        <DividendsView data={data} live={live} />
        <Disclaimer>
          Ranking por regras fixas sobre dados públicos (Yahoo Finance, CVM e Banco Central) e comentários gerados por IA.
          Provento passado não garante provento futuro: a empresa ou o fundo pode reduzir ou suspender os pagamentos. Não é
          recomendação de investimento.
        </Disclaimer>
      </main>
    </>
  );
}

/** Seletor Ações | FIIs | Dividendos (links: funciona sem JavaScript). */
function KindTabs({ kind }: { kind: Tab }) {
  const tab = (k: Tab, label: string) => (
    <Link
      href={pageHref(k)}
      aria-current={kind === k ? "page" : undefined}
      className={`rounded-full border px-4 py-1.5 text-sm whitespace-nowrap ${
        kind === k ? "border-foreground font-semibold text-foreground" : "border-line text-muted hover:text-foreground"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Tipo de recomendação" className="flex flex-wrap gap-2">
      {tab("acoes", "Ações · swing trade")}
      {tab("fiis", "Fundos imobiliários · swing")}
      {tab("dividendos", "Dividendos · ações e FIIs")}
    </nav>
  );
}

/** Dia do pregão usado na varredura ("2026-12-03"), a partir das métricas da 1ª ação. */
const planDay = (picks: SwingPick[]) => (picks[0]?.metrics as { date?: string } | null)?.date ?? null;

/** O mesmo dia, para exibir: "03/12". */
function planDate(picks: SwingPick[]) {
  const d = planDay(picks);
  return d ? fmtDayMonth(d) : null;
}

/** "2026-12-04T17:29:00Z" → "04/12 14:29". */
const quoteStamp = (iso: string) => fmtDateTime(iso).replace(/\/\d{4}/, "");

function Content({
  kind,
  run,
  picks,
  sparks,
  live,
  docs,
  marketOpen,
  filters,
  analysisCodes,
}: {
  kind: SwingKind;
  run: SwingRun;
  picks: SwingPick[];
  sparks: Record<string, number[]>;
  live: Record<string, LiveQuote>;
  docs: CvmDocument[];
  marketOpen: boolean;
  filters: SwingFilters;
  analysisCodes: string[];
}) {
  const day = planDay(picks);
  const company = (p: SwingPick) => ({
    code: p.code,
    name: p.name,
    today: swingToday(p, live[p.code], day, marketOpen),
    hasAnalysis: analysisCodes.includes(p.code),
    rareEarth: rareEarthTickers.includes(p.code),
  });
  const rows = swingRows(picks, live, filters, day, marketOpen);
  const n = filters.prazo;
  const latest = Object.values(live).sort((a, b) => b.time.localeCompare(a.time))[0];
  const plan = planDate(picks);
  const selected = picks.filter((p) => p.selected);
  const operar = selected.filter((p) => p.ai?.veredito === "Operar").length;
  const fii = kind === "fiis";

  return (
    <>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label={fii ? "FIIs varridos" : "Ações varridas"} hint={fii ? "PL ≥ R$ 300 mi e ≥ 5 mil cotistas (CVM)" : "universo de ações líquidas"}>
          <span className="kpi__value">{run.universe_size ?? "—"}</span>
        </Kpi>
        <Kpi label="Passaram no filtro" hint={fii ? "liquidez, P/VP, DY, pagamentos e VP" : "liquidez ≥ R$ 20 mi/dia"}>
          <span className="kpi__value">{run.screened ?? "—"}</span>
        </Kpi>
        <Kpi label="Avaliadas pela IA" hint="nota ≥ 55 e com setup">
          <span className="kpi__value">{selected.length}</span>
          <Pill tone="su" size="sm">{operar} Operar</Pill>
        </Kpi>
        <Kpi label={fii ? "IFIX (20 dias)" : "Ibovespa (20 dias)"} hint={run.ibov_trend ?? undefined}>
          <span className={`kpi__value ${posNegClass(run.ibov_chg20)}`}>{fmtPct(run.ibov_chg20)}</span>
        </Kpi>
      </section>

      <details className="card px-5 py-3.5">
        <summary className="flex items-center justify-between text-sm font-semibold">
          {fii ? "Como os FIIs são escolhidos" : "Como as ações são escolhidas"}
          <ChevronDown size={16} className="chevron text-muted" />
        </summary>
        <div className="mt-3.5 grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-x-7 gap-y-4 text-[13px] leading-[1.55] text-muted">
          {fii && (
            <>
              <Explain title="Filtro de qualidade (obrigatório)">{G.fiiFiltro}</Explain>
              <Explain title="Nota do FII">
                80% da nota técnica abaixo (contra o IFIX, com proventos descontados do histórico e limite de 4% acima da MM20)
                + até 20 pontos de fundamentos: DY acima do CDI líquido de IR, P/VP abaixo de 1, taxa de administração abaixo
                da mediana e base grande de cotistas.
              </Explain>
            </>
          )}
          <Explain title={fii ? "Nota técnica (0–100)" : "Pontuação (0–100)"}>
            Tendência (30), momento (30), força relativa contra o Ibovespa (20) e setup (20). Penalidade de −15 para RSI
            acima de 75 e para preço mais de 8% acima da MM20.
          </Explain>
          <Explain title="Setups">
            Rompimento com volume, pullback na MM20 e tendência de alta. Ações sem setup não vão para a IA.
          </Explain>
          <Explain title="Stop e alvos">
            Stop no maior valor entre a mínima de 10 pregões e preço − 2×ATR. Alvo 1 = 2× o risco (2R); alvo 2 = 3× o
            risco (3R). Stop e alvos valem por preço, não por prazo; o prazo estimado aparece em &ldquo;Horizonte&rdquo;.
          </Explain>
          <Explain title="Tamanho da posição">
            Arrisque no máximo 1% do capital:{" "}
            <span className="mono text-foreground">quantidade = (capital × 1%) ÷ (entrada − stop)</span>
          </Explain>
        </div>
      </details>

      {fii && selected.length === 0 && (
        <EmptyState title="Nenhum FII com setup hoje">
          FII oscila pouco e o swing só indica quando tendência, momento e setup se alinham. Abaixo estão os fundos que
          passaram no filtro de qualidade, com o plano calculado e o quanto falta para o gatilho.
        </EmptyState>
      )}

      {selected.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {selected.map((p) => (
            <PickCard key={p.code} kind={kind} p={p} spark={sparks[p.code] ?? []} quote={live[p.code]} plan={plan} day={day} marketOpen={marketOpen} company={company(p)} newDoc={docsFor(p.code, docs)[0]} />
          ))}
        </div>
      )}

      <SectionTable
        title={
          rows.length === picks.length
            ? `Ranking completo (top ${picks.length})`
            : `Ranking: ${rows.length} de ${picks.length} ${fii ? "FIIs" : "ações"}`
        }
        toolbar={<FilterBar kind={kind} filters={filters} />}
        legend={[
          plan && `Plano e IA: fechamento de ${plan}`,
          latest && `Agora: ${quoteStamp(latest.time)}, ~15 min de atraso`,
        ]
          .filter(Boolean)
          .join(" · ")}
        minWidth={1640}
      >
        <thead>
          <tr>
            <th>#</th>
            <th>{fii ? "FII" : "Ação"}</th>
            <th><InfoTip text={G.setup}>Setup</InfoTip></th>
            <th className="center"><InfoTip text={G.nota}>Nota</InfoTip></th>
            {fii && (
              <>
                <th className="num"><InfoTip text={G.fiiPvp}>P/VP</InfoTip></th>
                <th className="num"><InfoTip text={G.fiiDy}>DY 12m</InfoTip></th>
                <th>Segmento</th>
              </>
            )}
            <th className="num"><InfoTip text={G.preco}>Preço</InfoTip></th>
            <th className="num"><InfoTip text={G.agora}>Agora</InfoTip></th>
            <th className="num"><InfoTip text={G.entradaAte}>Entrada até</InfoTip></th>
            <th className="num"><InfoTip text={G.stop}>Stop</InfoTip></th>
            <th className="num"><InfoTip text={G.alvo2r}>Alvo 2R</InfoTip></th>
            <th className="num"><InfoTip text={G.saidaPrazo}>{`Saída em ${n} preg.`}</InfoTip></th>
            <th className="num"><InfoTip text={G.semPerda}>Sem perda acima</InfoTip></th>
            <th className="num"><InfoTip text={G.grPrazo}>{`G/R em ${n} preg.`}</InfoTip></th>
            <th className="num"><InfoTip text={G.risco}>Risco</InfoTip></th>
            <th className="num"><InfoTip text={G.rsi}>RSI</InfoTip></th>
            <th className="num">{fii ? <InfoTip text={G.vsIfix}>vs IFIX</InfoTip> : <InfoTip text={G.vsIbov}>vs Ibov</InfoTip>}</th>
            <th className="num"><InfoTip text={G.liquidez}>Liquidez</InfoTip></th>
            <th><InfoTip text={G.ia}>IA</InfoTip></th>
            <th><InfoTip text={G.gatilhoAgora}>Gatilho</InfoTip></th>
            <th><InfoTip text={G.situacao}>Situação</InfoTip></th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={23} className="py-6 text-center text-muted">
                {fii ? "Nenhum FII" : "Nenhuma ação"} com esses filtros. <Link href={pageHref(kind)} className="underline">Limpar filtros</Link>
              </td>
            </tr>
          )}
          {rows.map(({ p, quote: q, situation: st, trigger: tg, horizon: hp, best }) => {
            return (
              <tr key={p.code}>
                <td className="mono text-muted">{p.rank}</td>
                <td className="mono font-semibold whitespace-nowrap">
                  {fii ? <span title={p.name ?? undefined}>{p.code}</span> : <CompanyButton {...company(p)} />}
                  {best && (
                    <InfoTip text={G.melhorPrazo} className="info-tip--plain ml-2">
                      <Pill tone={hp?.rr != null && hp.rr >= 1 ? "su" : "ne"} size="sm">Melhor no prazo</Pill>
                    </InfoTip>
                  )}
                </td>
                <td className="whitespace-nowrap">{p.setup}</td>
                <td className="center"><ScoreChip score={p.score} /></td>
                {fii && (
                  <>
                    <td className="num">{fmtDecimal(p.fundamentals?.p_vp, 2)}</td>
                    <td className="num">{fmtPctAbs(p.fundamentals?.dy_12m_pct)}</td>
                    <td className="max-w-[140px] truncate text-muted">{p.fundamentals?.segmento ?? "—"}</td>
                  </>
                )}
                <td className="num">{fmtPrice(p.price)}</td>
                <td className={`num ${q && p.price ? posNegClass(q.price - p.price) : ""}`}>{q ? fmtPrice(q.price) : "—"}</td>
                <td className="num">{hasPlan(p) ? fmtPrice(maxEntry(p.stop, p.target)) : "—"}</td>
                <td className="num neg">{fmtPrice(p.stop)}</td>
                <td className="num pos">{fmtPrice(p.target)}</td>
                <td className={`num ${hp?.targetInReach ? "pos" : ""}`}>
                  {hp ? (
                    <InfoTip
                      text={
                        hp.targetInReach
                          ? `O alvo 1 (R$ ${fmtPrice(p.target)}) cabe na oscilação típica de ${n} pregões (±R$ ${fmtPrice(hp.reach)}).`
                          : `O alvo 1 (R$ ${fmtPrice(p.target)}) está longe para ${n} pregões: a oscilação típica chega até R$ ${fmtPrice(hp.exit)}.`
                      }
                      className="info-tip--plain"
                    >
                      {fmtPrice(hp.exit)}
                    </InfoTip>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="num">{hp ? fmtPrice(hp.breakeven) : "—"}</td>
                <td className={`num font-semibold ${hp?.rr == null ? "" : hp.rr >= 1.5 ? "pos" : hp.rr < 1 ? "neg" : ""}`}>
                  {hp?.rr != null ? `${fmtDecimal(hp.rr, 2)}×` : "—"}
                </td>
                <td className="num">{fmtPctAbs(p.risk_pct)}</td>
                <td className="num">{fmtDecimal(p.rsi)}</td>
                <td className={`num ${posNegClass(p.rs20)}`}>{fmtPct(p.rs20)}</td>
                <td className="num">{fmtCompact(p.fin_volume)}</td>
                <td>
                  {p.ai?.veredito ? (
                    <InfoTip text={verdictHelp(p.ai.veredito, p.ai.gatilho_entrada)} className="info-tip--plain">
                      <Pill tone={verdictTone(p.ai.veredito)} size="sm">{p.ai.veredito}</Pill>
                    </InfoTip>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                <td>
                  {tg ? (
                    <InfoTip text={tg.detail} className="info-tip--plain">
                      <Pill tone={tg.tone} size="sm" className="whitespace-nowrap">{tg.label}</Pill>
                    </InfoTip>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                <td>
                  {st ? (
                    <InfoTip text={st.detail} className="info-tip--plain">
                      <Pill tone={st.tone} size="sm" className="whitespace-nowrap">{st.label}</Pill>
                    </InfoTip>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </SectionTable>
    </>
  );
}

/** Filtros do ranking como links (funciona sem JavaScript e fica no endereço da página). */
function FilterBar({ kind, filters }: { kind: SwingKind; filters: SwingFilters }) {
  const opt = (label: string, patch: Partial<SwingFilters>) => {
    const next = { ...filters, ...patch };
    const active = (Object.keys(patch) as (keyof SwingFilters)[]).every((k) => filters[k] === patch[k]);
    return (
      <Link
        key={label}
        href={pageHref(kind, filtersQuery(next))}
        scroll={false}
        aria-current={active ? "true" : undefined}
        className={`rounded-full border px-3 py-1 text-xs whitespace-nowrap ${
          active ? "border-foreground font-semibold text-foreground" : "border-line text-muted hover:text-foreground"
        }`}
      >
        {label}
      </Link>
    );
  };
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted">IA</span>
        {opt("Todas", { ia: "todas" })}
        {opt("Operar", { ia: "operar" })}
        {opt("Aguardar", { ia: "aguardar" })}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted">Gatilho</span>
        {opt("Todos", { momento: false })}
        {opt("Momento de entrada", { momento: true })}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted">
          <InfoTip text={G.prazo}>Prazo</InfoTip>
        </span>
        {HORIZONS.map((h) => opt(`${h} pregões`, { prazo: h }))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted">Ordem</span>
        {opt("Ranking", { ordem: "ranking" })}
        {opt("Melhor no prazo", { ordem: "prazo" })}
      </div>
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

function PickCard({
  kind,
  p,
  spark,
  quote,
  plan,
  day,
  marketOpen,
  company,
  newDoc,
}: {
  kind: SwingKind;
  newDoc?: CvmDocument;
  p: SwingPick;
  spark: number[];
  quote?: LiveQuote;
  plan: string | null;
  day: string | null;
  marketOpen: boolean;
  company: Parameters<typeof CompanyButton>[0];
}) {
  const ai = p.ai;
  const m = (p.metrics ?? {}) as {
    reasons?: string[];
    warnings?: string[];
    dist_ma20_pct?: number;
    vol_ratio?: number;
    atr?: number;
  };
  const pctFrom = (v: number | null) => (p.price && v != null ? ((v - p.price) / p.price) * 100 : null);
  const signals = [...(m.reasons ?? []), ...(m.warnings ?? []).map((w) => `Atenção: ${w}`)];

  return (
    <article className="card flex min-w-0 flex-col gap-3.5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono text-[13px] text-muted">#{p.rank}</span>
            {kind === "fiis" ? (
              <span className="mono text-lg font-semibold">{p.code}</span>
            ) : (
              <CompanyButton {...company} className="mono text-lg font-semibold" />
            )}
            {p.setup && <span className="tag">{p.setup}</span>}
            {newDoc && (
              <InfoTip
                text={`${cvmTitle(newDoc)} (${newDoc.data_entrega.slice(8, 10)}/${newDoc.data_entrega.slice(5, 7)}). ${newDoc.resumo ?? "Sem resumo; veja o documento na página da ação."} Fonte: CVM.`}
                className="info-tip--plain"
              >
                <Pill tone="up" size="sm">Comunicado novo</Pill>
              </InfoTip>
            )}
          </div>
          {p.name && <p className="mt-0.5 truncate text-[13px] text-muted">{p.name}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {ai?.veredito && (
            <InfoTip text={verdictHelp(ai.veredito, ai.gatilho_entrada)} className="info-tip--plain">
              <Pill tone={verdictTone(ai.veredito)} size="md">{ai.veredito}</Pill>
            </InfoTip>
          )}
          {ai?.veredito && plan && <span className="text-[11px] text-muted">com o fechamento de {plan}</span>}
          <span className="text-xs text-muted">
            <InfoTip text={G.nota}>Nota</InfoTip> <span className="mono font-semibold text-foreground">{p.score ?? "—"}</span>
            {ai?.confianca && ` · conf. ${confidenceLabel(ai.confianca).toLowerCase()}`}
          </span>
        </div>
      </div>

      {p.fundamentals && <FiiFacts f={p.fundamentals} />}

      <Sparkline values={spark} height={44} />

      <div className="grid grid-cols-4 gap-2">
        <Level label={<InfoTip text={G.entrada}>Entrada</InfoTip>} value={brl(p.entry)} />
        <Level label={<InfoTip text={G.stop}>Stop</InfoTip>} value={brl(p.stop)} pct={fmtPct(pctFrom(p.stop))} pctClass="neg" />
        <Level label={<InfoTip text={G.alvo1}>Alvo 1 (2R)</InfoTip>} value={brl(p.target)} pct={fmtPct(pctFrom(p.target))} pctClass="pos" />
        <Level label={<InfoTip text={G.alvo2}>Alvo 2 (3R)</InfoTip>} value={brl(p.target2)} pct={fmtPct(pctFrom(p.target2))} pctClass="pos" />
      </div>

      <LiveBox p={p} quote={quote} day={day} marketOpen={marketOpen} />

      <div className="flex flex-wrap gap-1.5">
        <Chip label={<InfoTip text={G.rsi}>RSI</InfoTip>} value={fmtDecimal(p.rsi)} />
        <Chip label={<InfoTip text={G.atr}>ATR</InfoTip>} value={m.atr != null ? fmtPrice(m.atr) : fmtPctAbs(p.atr_pct)} />
        <Chip
          label={kind === "fiis" ? <InfoTip text={G.vsIfix}>vs IFIX</InfoTip> : <InfoTip text={G.vsIbov}>vs Ibov</InfoTip>}
          value={fmtPct(p.rs20)}
        />
        <Chip label={<InfoTip text={G.liquidez}>Liquidez</InfoTip>} value={p.fin_volume != null ? `R$ ${fmtCompact(p.fin_volume)}` : "—"} />
        <Chip label={<InfoTip text={G.volume}>Volume</InfoTip>} value={fmtRatio(m.vol_ratio)} />
        <Chip label={<InfoTip text={G.distMM20}>dist. MM20</InfoTip>} value={fmtPct(m.dist_ma20_pct)} />
        <Chip label={<InfoTip text={G.horizonte}>Horizonte</InfoTip>} value={ai?.horizonte ?? "—"} />
      </div>

      {ai?.tese && (
        <div>
          <p className="mb-1 text-xs text-muted">Tese (IA)</p>
          <p className="text-sm leading-[1.6]">{ai.tese}</p>
        </div>
      )}

      {(ai?.gatilho_entrada || ai?.gestao) && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
          {ai?.gatilho_entrada && <Box title={<InfoTip text={G.gatilho}>Gatilho de entrada</InfoTip>} text={ai.gatilho_entrada} />}
          {ai?.gestao && <Box title={<InfoTip text={G.gestao}>Gestão</InfoTip>} text={ai.gestao} />}
        </div>
      )}

      <details className="border-t border-line pt-3">
        <summary className="flex items-center justify-between text-[13px] font-semibold">
          Checklist, riscos e sinais
          <ChevronDown size={16} className="chevron text-muted" />
        </summary>
        <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5 text-[13px] leading-normal">
          <ListBlock title="Checklist" items={ai?.checklist ?? []} />
          <ListBlock title="Riscos" items={ai?.riscos ?? []} />
          <ListBlock title="Sinais a favor" items={signals} />
          <ListBlock title="Notícias consideradas" items={ai?.news ?? []} />
        </div>
      </details>
    </article>
  );
}

/** Quadro do swing de hoje para o modal "Sobre a empresa" (só dados serializáveis). */
function swingToday(p: SwingPick, quote: LiveQuote | undefined, day: string | null, marketOpen: boolean): SwingToday {
  const st = pickSituation(p, quote?.price);
  const tg = triggerState(p, quote, day, marketOpen);
  const badge = (b: { label: string; tone: SwingToday["verdictTone"]; detail: string } | null | undefined) =>
    b ? { label: b.label, tone: b.tone, detail: b.detail } : null;
  return {
    score: p.score,
    setup: p.setup,
    veredito: p.ai?.veredito ?? null,
    verdictTone: verdictTone(p.ai?.veredito),
    situation: badge(st),
    trigger: badge(tg),
    tese: p.ai?.tese ?? null,
    riscos: p.ai?.riscos ?? [],
    news: p.ai?.news ?? [],
  };
}

/** Preço de agora contra o plano: situação, limite de entrada e ganho/risco a este preço. */
function LiveBox({ p, quote, day, marketOpen }: { p: SwingPick; quote?: LiveQuote; day: string | null; marketOpen: boolean }) {
  const tg = triggerState(p, quote, day, marketOpen);
  const limit = maxEntry(p.stop, p.target);
  const st = pickSituation(p, quote?.price);
  const rr = quote ? rewardRisk(quote.price, p.stop, p.target) : null;
  const vsEntry = quote && p.entry ? ((quote.price - p.entry) / p.entry) * 100 : null;
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line p-3 text-[13px] leading-normal">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted">
          <InfoTip text={G.agora}>Agora</InfoTip>{" "}
          {quote ? (
            <>
              <span className="mono text-[15px] font-semibold text-foreground">{brl(quote.price)}</span>{" "}
              <span className={`mono ${posNegClass(vsEntry)}`}>{fmtPct(vsEntry)}</span> vs entrada ·{" "}
              <span className="mono">{quoteStamp(quote.time)}</span>
            </>
          ) : (
            "cotação indisponível"
          )}
        </span>
        {st && (
          <InfoTip text={G.situacao} className="info-tip--plain">
            <Pill tone={st.tone} size="sm">{st.label}</Pill>
          </InfoTip>
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>
          <InfoTip text={G.entradaAte}>Entrada até</InfoTip>{" "}
          <span className="mono font-semibold text-foreground">{brl(limit)}</span>
        </span>
        {rr != null && (
          <span>
            Ganho/risco agora{" "}
            <span className="mono font-semibold text-foreground">{fmtDecimal(rr)}×</span>
          </span>
        )}
      </div>
      {st && <p className="text-xs text-muted">{st.detail}</p>}
      {tg && (
        <div className="flex flex-col gap-1 border-t border-line pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted">
              <InfoTip text={G.gatilhoAgora}>Gatilho de entrada</InfoTip>
            </span>
            <Pill tone={tg.tone} size="sm">{tg.label}</Pill>
          </div>
          <p className="text-xs text-muted">{tg.detail}</p>
        </div>
      )}
    </div>
  );
}

function Box({ title, text }: { title: ReactNode; text: string }) {
  return (
    <div className="rounded-lg border border-line p-3 text-[13px] leading-normal">
      <p className="mb-1 text-xs font-semibold text-muted">{title}</p>
      <p>{text}</p>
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

/** Fundamentos do FII no cartão: P/VP, DY, pagamentos, VP em 12 meses, segmento e cotistas. */
function FiiFacts({ f }: { f: NonNullable<SwingPick["fundamentals"]> }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Chip label={<InfoTip text={G.fiiPvp}>P/VP</InfoTip>} value={fmtDecimal(f.p_vp, 2)} />
      <Chip label={<InfoTip text={G.fiiDy}>DY 12m</InfoTip>} value={fmtPctAbs(f.dy_12m_pct)} />
      <Chip label={<InfoTip text={G.fiiPagamentos}>Pagamentos</InfoTip>} value={`${f.pagamentos_12m}/12`} />
      <Chip label={<InfoTip text={G.fiiVp12m}>VP 12m</InfoTip>} value={fmtPct(f.vp_12m_pct)} />
      {f.ultimo_provento != null && <Chip label="Último provento" value={`R$ ${fmtDecimal(f.ultimo_provento, 2)}`} />}
      {f.segmento && <Chip label="Segmento" value={f.segmento} />}
      {f.cotistas != null && <Chip label="Cotistas" value={fmtCompact(f.cotistas)} />}
    </div>
  );
}
