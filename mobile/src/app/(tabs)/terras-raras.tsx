import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, Pressable, View } from "react-native";
import { Loading, Screen } from "@/components/layout";
import { InfoTip } from "@/components/market";
import { T } from "@/components/text";
import { Card, Disclaimer, EmptyState, ErrorState, PageTitle, Pill, ScoreChip, Tag } from "@/components/ui";
import { useRareEarths } from "@/lib/queries";
import {
  DEFAULT_RE_FILTERS,
  ELEMENTS,
  filterViews,
  fmtDayMonth,
  fmtIsoDay,
  fmtPct,
  fmtPrice,
  GLOSSARY as G,
  GROUP_LABELS,
  LINK_LABELS,
  LINK_TYPES,
  posNegClass,
  USE_LABELS,
  type Company,
  type CompanyView,
  type LinkRow,
  type LinkType,
  type Quote,
  type RareEarthFilters,
  type Tone,
  type UseTag,
} from "@/lib/shared";
import { radius, usePalette } from "@/theme";

type View_ = "elemento" | "empresa";

const LINK_TONE: Record<LinkType, Tone> = { produz: "su", projeto: "up", processa: "ne", usa: "ne" };
const MAGNETS = ["Nd", "Pr", "Dy", "Tb"];

const openStock = (code: string) => router.push({ pathname: "/acao/[code]", params: { code } });

export default function RareEarthsScreen() {
  const q = useRareEarths();
  const [view, setView] = useState<View_>("elemento");
  const [filters, setFilters] = useState<RareEarthFilters>(DEFAULT_RE_FILTERS);
  const [showFilters, setShowFilters] = useState(false);

  if (q.isPending) return <Loading paused={q.fetchStatus === "paused"} />;
  if (q.data === undefined) {
    return (
      <Screen onRefresh={q.refetch} refreshing={q.isRefetching}>
        <ErrorState message={q.error.message} onRetry={q.refetch} />
      </Screen>
    );
  }
  const data = q.data;
  const shown = filterViews(data, filters);
  const linkCount = data.companies.reduce((n, c) => n + c.links.length, 0);
  const withLinks = shown.elements.filter((e) => e.links.length > 0);
  const withoutLinks = shown.elements.filter((e) => e.links.length === 0);
  const active = Boolean(filters.elemento || filters.uso || filters.tipo || filters.soB3);

  return (
    <Screen onRefresh={q.refetch} refreshing={q.isRefetching} updatedAt={q.dataUpdatedAt} failed={q.isError}>
      <PageTitle
        title="Terras Raras · Brasil"
        subtitle={
          <T size={13} color="muted">
            {data.companies.length} empresas e {linkCount} vínculos, cada um com fonte. Base verificada em{" "}
            <T size={13} mono color="muted">{fmtDayMonth(data.verificadoEm)}</T>.
          </T>
        }
      />

      <Card title="O Brasil nas terras raras">
        <T size={13} color="muted" lh={1.55}>{data.notes.brasil}</T>
        <View style={{ flexDirection: "row", gap: 14, marginTop: 8 }}>
          <InfoTip text={G.argilaIonica} size={12}>Argila iônica</InfoTip>
          <InfoTip text={G.monazita} size={12}>Monazita</InfoTip>
        </View>
      </Card>
      <Card title="E as baterias?">
        <T size={13} color="muted" lh={1.55}>{data.notes.baterias}</T>
      </Card>

      <Card padded={false}>
        <View style={{ padding: 12, gap: 10 }}>
          <Segmented value={view} onChange={setView} />
          <Pressable onPress={() => setShowFilters((v) => !v)} accessibilityRole="button" hitSlop={6}>
            <T size={12} w={600}>
              {showFilters ? "Esconder filtros" : `Filtros${active ? " (ativos)" : ""}`}
            </T>
          </Pressable>
        </View>
        {showFilters && <FilterBar filters={filters} onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))} />}
      </Card>

      {view === "elemento" ? (
        <>
          {withLinks.length === 0 && shown.unspecified.length === 0 && (
            <EmptyState title="Nenhum vínculo com esses filtros">Toque em Filtros para mudar a seleção.</EmptyState>
          )}
          {withLinks.map((e) => (
            <Card key={e.symbol} title={`${e.symbol} · ${e.name}`} aside={<Tag>{GROUP_LABELS[e.group]}</Tag>}>
              <ElementIntro summary={e.summary} uses={e.uses} why={e.why} tags={e.tags} />
              <View style={{ gap: 10, marginTop: 12 }}>
                {e.links.map((l, i) => (
                  <LinkCard key={`${l.empresa}-${l.tipo}-${i}`} row={l} />
                ))}
              </View>
            </Card>
          ))}
          {shown.unspecified.length > 0 && (
            <Card title="Terras raras sem elemento detalhado" aside={<T size={11} color="muted">A fonte não diz quais</T>}>
              <View style={{ gap: 10 }}>
                {shown.unspecified.map((l, i) => (
                  <LinkCard key={`${l.empresa}-${l.tipo}-${i}`} row={l} />
                ))}
              </View>
            </Card>
          )}
          {withoutLinks.length > 0 && (
            <Card title="Outros elementos" aside={<T size={11} color="muted">Sem empresa registrada</T>}>
              <View style={{ gap: 12 }}>
                {withoutLinks.map((e) => (
                  <View key={e.symbol}>
                    <T size={14} w={600}>
                      <T mono size={14} w={600}>{e.symbol}</T> · {e.name}
                    </T>
                    <T size={13} style={{ marginTop: 2 }}>{e.summary}</T>
                    <T size={12} color="muted" style={{ marginTop: 2 }}>{e.uses.join(" · ")}</T>
                  </View>
                ))}
              </View>
            </Card>
          )}
        </>
      ) : shown.companies.length === 0 ? (
        <EmptyState title="Nenhuma empresa com esses filtros">Toque em Filtros para mudar a seleção.</EmptyState>
      ) : (
        shown.companies.map((c) => <CompanyCard key={c.id} company={c} />)
      )}

      <Disclaimer>
        Conteúdo informativo, montado com fontes públicas (links em cada vínculo). Volumes e prazos de projetos são
        estimativas das empresas. Não é recomendação de investimento.
      </Disclaimer>
    </Screen>
  );
}

function Segmented({ value, onChange }: { value: View_; onChange: (v: View_) => void }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: "row", gap: 4, backgroundColor: p.surface2, borderRadius: radius.nav, padding: 3 }}>
      {(["elemento", "empresa"] as View_[]).map((v) => {
        const on = value === v;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={{ flex: 1, alignItems: "center", paddingVertical: 7, borderRadius: radius.nav - 2, backgroundColor: on ? p.foreground : "transparent" }}
          >
            <T size={13} w={on ? 600 : 400} color={on ? p.background : "muted"}>
              {v === "elemento" ? "Por elemento" : "Por empresa"}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

function FilterBar({ filters, onChange }: { filters: RareEarthFilters; onChange: (patch: Partial<RareEarthFilters>) => void }) {
  const pal = usePalette();
  const opt = (label: string, patch: Partial<RareEarthFilters>) => {
    const active = (Object.keys(patch) as (keyof RareEarthFilters)[]).every((k) => filters[k] === patch[k]);
    return (
      <Pressable
        key={label}
        onPress={() => onChange(patch)}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={{
          borderWidth: 1,
          borderColor: active ? pal.foreground : pal.line,
          borderRadius: 999,
          paddingHorizontal: 12,
          paddingVertical: 6,
        }}
      >
        <T size={12} w={active ? 600 : 400} color={active ? undefined : "muted"}>{label}</T>
      </Pressable>
    );
  };
  const group = (title: ReactNode, items: ReactNode[]) => (
    <View style={{ gap: 6 }}>
      {typeof title === "string" ? <T size={12} color="muted">{title}</T> : title}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{items}</View>
    </View>
  );
  return (
    <View style={{ gap: 12, paddingHorizontal: 12, paddingBottom: 14 }}>
      {group("Elemento", [
        opt("Todos", { elemento: null }),
        ...ELEMENTS.filter((e) => MAGNETS.includes(e.symbol)).map((e) => opt(`${e.symbol} · ${e.name}`, { elemento: e.symbol })),
        ...ELEMENTS.filter((e) => !MAGNETS.includes(e.symbol) && e.symbol !== "Pm").map((e) => opt(e.symbol, { elemento: e.symbol })),
      ])}
      {group("Uso", [opt("Todos", { uso: null }), ...(Object.keys(USE_LABELS) as UseTag[]).map((u) => opt(USE_LABELS[u], { uso: u }))])}
      {group(<InfoTip text={G.vinculo} size={12}>Vínculo</InfoTip>, [
        opt("Todos", { tipo: null }),
        ...LINK_TYPES.map((t) => opt(LINK_LABELS[t], { tipo: t })),
      ])}
      {group("Bolsa", [opt("Todas", { soB3: false }), opt("Só B3", { soB3: true })])}
    </View>
  );
}

function ElementIntro({ summary, uses, why, tags }: { summary: string; uses: string[]; why: string; tags: UseTag[] }) {
  return (
    <View style={{ gap: 6 }}>
      <T size={14} w={500}>{summary}</T>
      <T size={13} color="muted" lh={1.5}>
        <T size={13}>Usos: </T>
        {uses.join(" · ")}
      </T>
      <T size={13} color="muted" lh={1.5}>
        <T size={13}>Por que importa: </T>
        {why}
      </T>
      {tags.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {tags.map((t) => (
            <Tag key={t}>{USE_LABELS[t]}</Tag>
          ))}
        </View>
      )}
    </View>
  );
}

function Box({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  const p = usePalette();
  const style = { borderWidth: 1, borderColor: p.line, borderRadius: radius.nav, padding: 12, gap: 8 };
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}>
      {children}
    </Pressable>
  ) : (
    <View style={style}>{children}</View>
  );
}

function CompanyHead({ company: c, quote }: { company: Company; quote: Quote | null }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={14} w={600}>
          {c.nome}
          {c.ticker ? <T mono size={12} color="muted">  {c.ticker}</T> : null}
        </T>
        {c.controladora ? <T size={11} color="muted">Controle: {c.controladora}</T> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
          {c.naB3 ? (
            <Pill tone="su" size="sm">B3</Pill>
          ) : (
            <>
              <InfoTip text={G.foraB3} plain>
                <Pill tone="ne" size="sm">Fora da B3</Pill>
              </InfoTip>
              <T size={11} color="muted">{c.bolsa}</T>
            </>
          )}
        </View>
      </View>
      {c.naB3 && (
        <View style={{ alignItems: "flex-end", gap: 4 }}>
          <QuoteText quote={quote} />
          <ScoreChip score={quote?.score ?? null} />
        </View>
      )}
    </View>
  );
}

function QuoteText({ quote }: { quote: Quote | null }) {
  if (!quote || quote.price == null) return <T size={12} color="muted">—</T>;
  return (
    <View style={{ alignItems: "flex-end" }}>
      <T mono size={13}>R$ {fmtPrice(quote.price)}</T>
      {quote.changePct != null && (
        <T mono size={11} color={posNegClass(quote.changePct) || undefined}>{fmtPct(quote.changePct)}</T>
      )}
    </View>
  );
}

function Project({ company: c }: { company: Company }) {
  if (!c.projeto) return null;
  return (
    <T size={12} color="muted">
      {c.projeto.nome} · {c.projeto.local} · {c.projeto.estagio}
    </T>
  );
}

function SourceLine({ row }: { row: Pick<LinkRow, "fonte" | "conferido"> }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      <Pressable onPress={() => void Linking.openURL(row.fonte.url)} accessibilityRole="link" hitSlop={6} style={{ flexShrink: 1 }}>
        <T size={12} numberOfLines={1} style={{ textDecorationLine: "underline" }}>
          Fonte · {fmtIsoDay(row.fonte.data)}
        </T>
      </Pressable>
      {!row.conferido && (
        <InfoTip text={G.aConferir} plain>
          <Pill tone="dn" size="sm">A conferir</Pill>
        </InfoTip>
      )}
    </View>
  );
}

function LinkCard({ row }: { row: LinkRow }) {
  const c = row.company;
  return (
    <Box onPress={c.naB3 && c.ticker ? () => openStock(c.ticker!) : undefined}>
      <CompanyHead company={c} quote={row.quote} />
      <View style={{ alignSelf: "flex-start" }}>
        <Pill tone={LINK_TONE[row.tipo]} size="sm">{LINK_LABELS[row.tipo]}</Pill>
      </View>
      <Project company={c} />
      <T size={13} lh={1.5}>{row.detalhe}</T>
      <SourceLine row={row} />
    </Box>
  );
}

function CompanyCard({ company: c }: { company: CompanyView }) {
  return (
    <Card>
      <Pressable
        disabled={!(c.naB3 && c.ticker)}
        onPress={() => c.ticker && openStock(c.ticker)}
        accessibilityRole={c.naB3 ? "button" : undefined}
      >
        <CompanyHead company={c} quote={c.quote} />
      </Pressable>
      <T size={12} color="muted" lh={1.5} style={{ marginTop: 6 }}>{c.resumo}</T>
      <View style={{ marginTop: 4 }}>
        <Project company={c} />
      </View>
      <View style={{ gap: 12, marginTop: 12 }}>
        {c.links.map((l, i) => (
          <View key={i} style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <Pill tone={LINK_TONE[l.tipo]} size="sm">{LINK_LABELS[l.tipo]}</Pill>
              <T mono size={12} color="muted">
                {l.elementos.length ? l.elementos.join(" · ") : "elementos não detalhados"}
              </T>
            </View>
            <T size={13} lh={1.5}>{l.detalhe}</T>
            <SourceLine row={l} />
          </View>
        ))}
      </View>
    </Card>
  );
}
