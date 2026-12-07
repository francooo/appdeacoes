import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { InfoTip } from "@/components/info-tip";
import { PageSkeleton } from "@/components/page-skeleton";
import { Card, Disclaimer, EmptyState, PageHeading, Pill, ScoreChip, SectionTable } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLatestAnalyses } from "@/lib/db";
import { fmtDayMonth, fmtIsoDay, fmtPct, fmtPrice, posNegClass, type Tone } from "@/lib/format";
import { GLOSSARY as G } from "@/lib/glossary";
import { tradingStatus } from "@/lib/market";
import {
  ELEMENTS,
  filterViews,
  GROUP_LABELS,
  LINK_LABELS,
  LINK_TYPES,
  readReFilters,
  reFiltersQuery,
  USE_LABELS,
  type Company,
  type LinkRow,
  type LinkType,
  type Quote,
  type RareEarthFilters,
  type UseTag,
} from "@/lib/terras-raras";
import { getRareEarths } from "@/lib/terras-raras/load";

export const metadata: Metadata = { title: "Terras Raras · Análise de Ações" };

type View = "elemento" | "empresa";

export default function RareEarthsPage(props: PageProps<"/terras-raras">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RareEarths searchParams={props.searchParams} />
    </Suspense>
  );
}

const LINK_TONE: Record<LinkType, Tone> = { produz: "su", projeto: "up", processa: "ne", usa: "ne" };

async function RareEarths({ searchParams }: { searchParams: PageProps<"/terras-raras">["searchParams"] }) {
  const user = await requireUser();
  const sp = await searchParams;
  const get = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const filters = readReFilters(get);
  const view: View = get("visao") === "empresa" ? "empresa" : "elemento";
  const [data, analyses] = await Promise.all([getRareEarths(), getLatestAnalyses()]);
  const status = tradingStatus();
  const shown = filterViews(data, filters);
  const linkCount = data.companies.reduce((n, c) => n + c.links.length, 0);
  const withLinks = shown.elements.filter((e) => e.links.length > 0);
  const withoutLinks = shown.elements.filter((e) => e.links.length === 0);

  return (
    <>
      <Header userName={user.name ?? user.email} active="/terras-raras" stocks={analyses} status={status} />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-8">
        <PageHeading title="Terras Raras · Brasil">
          {data.companies.length} empresas e {linkCount} vínculos, cada um com fonte. Base verificada em{" "}
          <span className="mono">{fmtDayMonth(data.verificadoEm)}</span>.
        </PageHeading>

        <div className="grid gap-4 md:grid-cols-2">
          <Card title="O Brasil nas terras raras">
            <p className="text-[13px] leading-relaxed text-muted">
              {data.notes.brasil} Veja <InfoTip text={G.argilaIonica}>argila iônica</InfoTip> e{" "}
              <InfoTip text={G.monazita}>monazita</InfoTip>.
            </p>
          </Card>
          <Card title="E as baterias?">
            <p className="text-[13px] leading-relaxed text-muted">{data.notes.baterias}</p>
          </Card>
        </div>

        <section className="card flex flex-col gap-3 px-5 py-4">
          <ViewToggle view={view} filters={filters} />
          <FilterBar view={view} filters={filters} />
        </section>

        {view === "elemento" ? (
          <>
            {withLinks.length === 0 && shown.unspecified.length === 0 && (
              <EmptyState title="Nenhum vínculo com esses filtros">
                <Link href="/terras-raras" className="underline">Limpar filtros</Link>
              </EmptyState>
            )}
            {withLinks.map((e) => (
              <SectionTable
                key={e.symbol}
                title={`${e.symbol} · ${e.name}`}
                legend={GROUP_LABELS[e.group]}
                toolbar={<ElementIntro summary={e.summary} uses={e.uses} why={e.why} tags={e.tags} />}
                minWidth={980}
              >
                <LinkTableHead />
                <tbody>
                  {e.links.map((l, i) => (
                    <LinkTableRow key={`${l.empresa}-${l.tipo}-${i}`} row={l} />
                  ))}
                </tbody>
              </SectionTable>
            ))}
            {shown.unspecified.length > 0 && (
              <SectionTable
                title="Terras raras sem elemento detalhado"
                legend="A fonte não diz quais elementos"
                minWidth={980}
              >
                <LinkTableHead />
                <tbody>
                  {shown.unspecified.map((l, i) => (
                    <LinkTableRow key={`${l.empresa}-${l.tipo}-${i}`} row={l} />
                  ))}
                </tbody>
              </SectionTable>
            )}
            {withoutLinks.length > 0 && (
              <Card title="Outros elementos" aside={<span className="text-xs text-muted">Sem empresa com vínculo registrado</span>}>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3">
                  {withoutLinks.map((e) => (
                    <div key={e.symbol} className="rounded-[10px] border border-line p-3">
                      <p className="text-sm font-semibold">
                        <span className="mono">{e.symbol}</span> · {e.name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">{GROUP_LABELS[e.group]}</p>
                      <p className="mt-1.5 text-[13px]">{e.summary}</p>
                      <p className="mt-1 text-xs text-muted">{e.uses.join(" · ")}</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        ) : (
          <CompanyTable companies={shown.companies} />
        )}

        <Disclaimer>
          Conteúdo informativo, montado com fontes públicas (links em cada vínculo). Volumes e prazos de projetos são
          estimativas das empresas. Não é recomendação de investimento.
        </Disclaimer>
      </main>
    </>
  );
}

function ViewToggle({ view, filters }: { view: View; filters: RareEarthFilters }) {
  const q = reFiltersQuery(filters);
  const href = (v: View) => {
    if (v === "elemento") return `/terras-raras${q}`;
    return `/terras-raras${q ? `${q}&` : "?"}visao=empresa`;
  };
  return (
    <div className="flex gap-1" role="tablist" aria-label="Visão">
      {(["elemento", "empresa"] as View[]).map((v) => (
        <Link
          key={v}
          href={href(v)}
          scroll={false}
          role="tab"
          aria-selected={view === v}
          className={`rounded-[10px] px-3 py-1.5 text-sm ${view === v ? "bg-foreground font-semibold text-background" : "text-muted hover:text-foreground"}`}
        >
          {v === "elemento" ? "Por elemento" : "Por empresa"}
        </Link>
      ))}
    </div>
  );
}

function FilterBar({ view, filters }: { view: View; filters: RareEarthFilters }) {
  const opt = (label: string, patch: Partial<RareEarthFilters>) => {
    const next = { ...filters, ...patch };
    const active = (Object.keys(patch) as (keyof RareEarthFilters)[]).every((k) => filters[k] === patch[k]);
    const q = reFiltersQuery(next);
    const href = `/terras-raras${q}${view === "empresa" ? `${q ? "&" : "?"}visao=empresa` : ""}`;
    return (
      <Link
        key={label}
        href={href}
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
  const magnets = ["Nd", "Pr", "Dy", "Tb"];
  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 text-muted">Elemento</span>
        {opt("Todos", { elemento: null })}
        {ELEMENTS.filter((e) => magnets.includes(e.symbol)).map((e) => opt(`${e.symbol} · ${e.name}`, { elemento: e.symbol }))}
        {ELEMENTS.filter((e) => !magnets.includes(e.symbol) && e.symbol !== "Pm").map((e) => opt(e.symbol, { elemento: e.symbol }))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 text-muted">Uso</span>
        {opt("Todos", { uso: null })}
        {(Object.keys(USE_LABELS) as UseTag[]).map((u) => opt(USE_LABELS[u], { uso: u }))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 text-muted">
          <InfoTip text={G.vinculo}>Vínculo</InfoTip>
        </span>
        {opt("Todos", { tipo: null })}
        {LINK_TYPES.map((t) => opt(LINK_LABELS[t], { tipo: t }))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 text-muted">Bolsa</span>
        {opt("Todas", { soB3: false })}
        {opt("Só B3", { soB3: true })}
      </div>
    </div>
  );
}

function ElementIntro({ summary, uses, why, tags }: { summary: string; uses: string[]; why: string; tags: UseTag[] }) {
  return (
    <div className="flex flex-col gap-1.5 text-[13px]">
      <p className="font-medium">{summary}</p>
      <p className="text-muted">
        <span className="text-foreground">Usos:</span> {uses.join(" · ")}
      </p>
      <p className="text-muted">
        <span className="text-foreground">Por que importa:</span> {why}
      </p>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <span key={t} className="tag text-muted">{USE_LABELS[t]}</span>
          ))}
        </div>
      )}
    </div>
  );
}

function LinkTableHead() {
  return (
    <thead>
      <tr>
        <th>Empresa</th>
        <th>Bolsa</th>
        <th><InfoTip text={G.vinculo}>Vínculo</InfoTip></th>
        <th>Projeto / estágio</th>
        <th>Como se relaciona</th>
        <th className="num">Agora</th>
        <th className="center">Nota</th>
        <th>Fonte</th>
      </tr>
    </thead>
  );
}

function LinkTableRow({ row }: { row: LinkRow }) {
  const c = row.company;
  return (
    <tr>
      <td>
        <CompanyName company={c} />
      </td>
      <td><Exchange company={c} /></td>
      <td>
        <Pill tone={LINK_TONE[row.tipo]} size="sm">{LINK_LABELS[row.tipo]}</Pill>
      </td>
      <td className="text-[13px]">
        {c.projeto ? (
          <>
            <p>{c.projeto.nome} · {c.projeto.local}</p>
            <p className="text-xs text-muted">{c.projeto.estagio}</p>
          </>
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
      <td className="max-w-[340px] text-[13px] whitespace-normal">{row.detalhe}</td>
      <td className="num"><QuoteCell quote={row.quote} /></td>
      <td className="center"><ScoreChip score={row.quote?.score ?? null} /></td>
      <td><SourceLink row={row} /></td>
    </tr>
  );
}

function CompanyName({ company: c }: { company: Company }) {
  return (
    <div className="min-w-[150px]">
      {c.naB3 && c.ticker ? (
        <Link href={`/acao/${c.ticker}`} className="font-semibold hover:underline">
          {c.nome} <span className="mono text-xs text-muted">{c.ticker}</span>
        </Link>
      ) : (
        <p className="font-semibold">{c.nome}</p>
      )}
      {c.controladora && <p className="text-xs text-muted">Controle: {c.controladora}</p>}
    </div>
  );
}

function Exchange({ company: c }: { company: Company }) {
  if (c.naB3) return <Pill tone="su" size="sm">B3</Pill>;
  return (
    <div className="flex flex-col items-start gap-1">
      <InfoTip text={G.foraB3}>
        <Pill tone="ne" size="sm">Fora da B3</Pill>
      </InfoTip>
      <span className="text-xs text-muted">
        {c.bolsa}
        {c.ticker ? ` · ${c.ticker}` : ""}
      </span>
    </div>
  );
}

function QuoteCell({ quote }: { quote: Quote | null }) {
  if (!quote || quote.price == null) return <span className="text-muted">—</span>;
  return (
    <>
      <span className="mono">R$ {fmtPrice(quote.price)}</span>
      {quote.changePct != null && <p className={`mono text-xs ${posNegClass(quote.changePct)}`}>{fmtPct(quote.changePct)}</p>}
    </>
  );
}

function SourceLink({ row }: { row: Pick<LinkRow, "fonte" | "conferido"> }) {
  return (
    <div className="flex min-w-[160px] flex-col items-start gap-1 text-xs">
      <a href={row.fonte.url} target="_blank" rel="noopener noreferrer" className="underline" title={row.fonte.titulo}>
        {row.fonte.titulo.length > 48 ? `${row.fonte.titulo.slice(0, 46)}…` : row.fonte.titulo}
      </a>
      <span className="mono text-muted">{fmtIsoDay(row.fonte.data)}</span>
      {!row.conferido && (
        <InfoTip text={G.aConferir}>
          <Pill tone="dn" size="sm">A conferir</Pill>
        </InfoTip>
      )}
    </div>
  );
}

function CompanyTable({ companies }: { companies: ReturnType<typeof filterViews>["companies"] }) {
  if (companies.length === 0) {
    return (
      <EmptyState title="Nenhuma empresa com esses filtros">
        <Link href="/terras-raras?visao=empresa" className="underline">Limpar filtros</Link>
      </EmptyState>
    );
  }
  return (
    <SectionTable title="Empresas" legend="Ordenadas da produção ao uso" minWidth={1040}>
      <thead>
        <tr>
          <th>Empresa</th>
          <th>Bolsa</th>
          <th>Vínculos e elementos</th>
          <th>Projeto / estágio</th>
          <th className="num">Agora</th>
          <th className="center">Nota</th>
          <th>Fontes</th>
        </tr>
      </thead>
      <tbody>
        {companies.map((c) => (
          <tr key={c.id}>
            <td>
              <CompanyName company={c} />
              <p className="mt-1 max-w-[260px] text-xs whitespace-normal text-muted">{c.resumo}</p>
            </td>
            <td><Exchange company={c} /></td>
            <td className="max-w-[360px] whitespace-normal">
              <div className="flex flex-col gap-2">
                {c.links.map((l, i) => (
                  <div key={i} className="text-[13px]">
                    <Pill tone={LINK_TONE[l.tipo]} size="sm">{LINK_LABELS[l.tipo]}</Pill>{" "}
                    <span className="mono text-xs">{l.elementos.length ? l.elementos.join(" · ") : "elementos não detalhados"}</span>
                    <p className="mt-0.5 text-muted">{l.detalhe}</p>
                  </div>
                ))}
              </div>
            </td>
            <td className="text-[13px]">
              {c.projeto ? (
                <>
                  <p>{c.projeto.nome} · {c.projeto.local}</p>
                  <p className="text-xs text-muted">{c.projeto.estagio}</p>
                </>
              ) : (
                <span className="text-muted">—</span>
              )}
            </td>
            <td className="num"><QuoteCell quote={c.quote} /></td>
            <td className="center"><ScoreChip score={c.quote?.score ?? null} /></td>
            <td>
              <div className="flex flex-col gap-2.5">
                {c.links.map((l, i) => (
                  <SourceLink key={i} row={l} />
                ))}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </SectionTable>
  );
}
