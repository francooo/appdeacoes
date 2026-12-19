import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Loading, Screen } from "@/components/layout";
import { InfoTip } from "@/components/market";
import { T } from "@/components/text";
import { Bullets, Card, Chip, Collapsible, Disclaimer, Divider, EmptyState, ErrorState, Kpi, KpiValue, PageTitle, Pill, Row, ScoreChip } from "@/components/ui";
import { useDividends } from "@/lib/queries";
import {
  ceilingMargin,
  ceilingSituation,
  dividendFacts,
  dividendSeries,
  fmtCompact,
  fmtDateTime,
  fmtPct,
  fmtPctAbs,
  fmtPrice,
  GLOSSARY as G,
  posNegClass,
  type DividendPick,
  type LiveQuote,
} from "@/lib/shared";
import { radius, usePalette } from "@/theme";

const brl = (v: number | null | undefined) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};
const TOP = 5;

/** Recomendações → Dividendos: melhores pagadoras (ações e FIIs) com preço teto ligado ao CDI. */
export function DividendsScreen({ tabs }: { tabs: ReactNode }) {
  const q = useDividends();
  const [kind, setKind] = useState<"acao" | "fii">("acao");
  if (q.isPending) return <Loading paused={q.fetchStatus === "paused"} />;
  if (q.data === undefined) {
    return (
      <Screen onRefresh={q.refetch} refreshing={q.isRefetching}>
        {tabs}
        <ErrorState message={q.error.message} onRetry={q.refetch} />
      </Screen>
    );
  }
  const data = q.data.dividends;
  const live = q.data.live ?? {};
  const picks = data ? (kind === "acao" ? data.acoes : data.fiis) : [];

  return (
    <Screen onRefresh={q.refetch} refreshing={q.isRefetching} updatedAt={q.dataUpdatedAt} failed={q.isError}>
      <PageTitle
        title="Recomendações"
        subtitle={
          data ? (
            <T size={13} color="muted">
              Melhores para dividendos · rodada de <T size={13} mono color="muted">{fmtDateTime(data.run.created_at)}</T> (semanal)
            </T>
          ) : undefined
        }
      />
      {tabs}

      {!data ? (
        <EmptyState title="Ranking de dividendos ainda não gerado">O ranking roda toda semana (sábado de manhã) no GitHub Actions.</EmptyState>
      ) : (
        <>
          <View style={{ gap: 10 }}>
            <Row>
              <Kpi label="CDI" hint="Banco Central, % ao ano">
                <KpiValue>{fmtPctAbs(data.run.cdi)}</KpiValue>
              </Kpi>
              <Kpi label="Passaram no filtro" hint="ações + FIIs">
                <KpiValue>{`${data.run.params?.acoes?.passaram ?? data.acoes.length} + ${data.run.params?.fiis?.passaram ?? data.fiis.length}`}</KpiValue>
              </Kpi>
            </Row>
            <Row>
              <Kpi label="DY exigido · ações" hint="maior entre 6% e ½ CDI líquido">
                <KpiValue>{fmtPctAbs(data.run.dy_req_acao)}</KpiValue>
              </Kpi>
              <Kpi label="DY exigido · FIIs" hint="85% do CDI líquido">
                <KpiValue>{fmtPctAbs(data.run.dy_req_fii)}</KpiValue>
              </Kpi>
            </Row>
          </View>

          <Collapsible title="Como escolhemos as melhores pagadoras">
            <Explain title="Ações: filtro">
              Universo líquido do swing. Entram as que negociam ≥ R$ 5 mi/dia, pagaram proventos em pelo menos 4 dos 5 últimos anos, têm DY 12m ≥ 4%, lucro e payout de até 100%.
            </Explain>
            <Explain title="FIIs: filtro">{G.fiiFiltro}</Explain>
            <Explain title="Nota de renda">{G.divNota}</Explain>
            <Explain title="Preço teto">{G.divTeto}</Explain>
            <Explain title="Fontes">
              Yahoo Finance (cotação, proventos e fundamentos; o que faltar aparece como “sem dado”), informe mensal da CVM (FIIs) e CDI do Banco Central. Comentário da IA (Groq) para os 5 melhores de cada lista.
            </Explain>
          </Collapsible>

          <KindSwitch kind={kind} onChange={setKind} />

          {picks.slice(0, TOP).map((p) => (
            <DividendCard key={p.code} p={p} quote={live[p.code]} />
          ))}
          <Ranking picks={picks} live={live} />
        </>
      )}

      <Disclaimer>
        Ranking por regras fixas sobre dados públicos (Yahoo Finance, CVM e Banco Central) e comentários gerados por IA. Provento passado não garante provento futuro: a empresa ou o fundo pode reduzir ou suspender os pagamentos. Não é recomendação de investimento.
      </Disclaimer>
    </Screen>
  );
}

function KindSwitch({ kind, onChange }: { kind: "acao" | "fii"; onChange: (k: "acao" | "fii") => void }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {(
        [
          ["acao", "Ações"],
          ["fii", "Fundos imobiliários"],
        ] as const
      ).map(([k, label]) => (
        <Pressable
          key={k}
          onPress={() => onChange(k)}
          accessibilityRole="tab"
          accessibilityState={{ selected: kind === k }}
          style={{ flex: 1, paddingVertical: 8, alignItems: "center", borderRadius: radius.nav, borderWidth: 1, borderColor: kind === k ? p.foreground : p.line }}
        >
          <T size={13} w={kind === k ? 600 : 400}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}

function DividendCard({ p, quote }: { p: DividendPick; quote?: LiveQuote }) {
  const pal = usePalette();
  const price = quote?.price ?? p.price;
  const st = ceilingSituation(price, p.teto);
  const m = ceilingMargin(price, p.teto);
  const series = dividendSeries(p);
  const max = Math.max(...series.map((s) => s.value), 0);
  const ai = p.ai;
  const details = [...(p.why ?? []), ...(p.alerts ?? []).map((a) => `Atenção: ${a}`)];
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <T mono size={13} color="muted">#{p.rank}</T>
            <T mono size={18} w={600}>{p.code}</T>
            {st ? (
              <InfoTip text={st.detail} plain>
                <Pill tone={st.tone} size="sm">{st.label}</Pill>
              </InfoTip>
            ) : null}
          </View>
          {p.name ? <T size={13} color="muted" numberOfLines={1} style={{ marginTop: 2 }}>{p.name}</T> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <InfoTip text={G.divNota} size={12}>Nota</InfoTip>
          <T mono size={12} w={600}>{p.score ?? "—"}</T>
        </View>
      </View>

      <Row gap={8}>
        <Stat label="Agora" value={brl(price)} />
        <Stat label="Preço teto" value={brl(p.teto)} />
        <Stat label="Margem" value={fmtPct(m)} color={posNegClass(m)} />
      </Row>

      {series.length > 0 ? (
        <View>
          <T size={11} color="muted" style={{ marginBottom: 4 }}>
            {`Proventos por ${p.kind === "acao" ? "ano (o último é o ano corrente)" : "mês"} · R$ por ${p.kind === "acao" ? "ação" : "cota"}`}
          </T>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 64 }}>
            {series.map((s) => (
              <View key={s.label} style={{ flex: 1, alignItems: "center", gap: 2 }}>
                <View style={{ width: "100%", height: max ? Math.max(2, (s.value / max) * 46) : 2, backgroundColor: pal.pos, opacity: 0.7, borderRadius: 2 }} />
                <T mono size={8} color="muted">{s.label}</T>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {dividendFacts(p).map((f) => (
          <Chip key={f.label} label={f.key in G ? <InfoTip text={G[f.key as keyof typeof G]}>{f.label}</InfoTip> : f.label} value={f.value} />
        ))}
      </View>

      {ai?.tese ? (
        <View>
          <T size={12} color="muted" style={{ marginBottom: 4 }}>Tese (IA)</T>
          <T size={14} lh={1.6}>{ai.tese}</T>
          {ai.por_que_paga ? <T size={13} color="muted" lh={1.55} style={{ marginTop: 4 }}>{ai.por_que_paga}</T> : null}
        </View>
      ) : null}

      {details.length > 0 || ai?.riscos?.length ? (
        <>
          <Divider />
          <Collapsible title="Pontos fortes, alertas e riscos" bordered={false}>
            {details.length ? <Bullets items={details} /> : null}
            {ai?.riscos?.length ? (
              <View style={{ gap: 4 }}>
                <T size={12} w={600} color="muted">Riscos ao provento (IA)</T>
                <Bullets items={ai.riscos} />
              </View>
            ) : null}
            {ai?.acompanhar?.length ? (
              <View style={{ gap: 4 }}>
                <T size={12} w={600} color="muted">O que acompanhar (IA)</T>
                <Bullets items={ai.acompanhar} />
              </View>
            ) : null}
          </Collapsible>
        </>
      ) : null}
    </Card>
  );
}

function Ranking({ picks, live }: { picks: DividendPick[]; live: Record<string, LiveQuote> }) {
  if (!picks.length) return null;
  return (
    <Card padded={false} title={`Ranking completo (${picks.length})`}>
      <T size={12} color="muted" style={{ paddingHorizontal: 16, paddingBottom: 8 }}>Situação recalculada com o preço de agora (~15 min de atraso).</T>
      {picks.map((p) => {
        const price = live[p.code]?.price ?? p.price;
        const st = ceilingSituation(price, p.teto);
        const m = ceilingMargin(price, p.teto);
        return (
          <View key={p.code}>
            <Divider />
            <View style={{ paddingVertical: 10, paddingHorizontal: 16, gap: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <T mono size={12} color="muted" style={{ width: 22 }}>{p.rank}</T>
                <T mono size={14} w={600}>{p.code}</T>
                <ScoreChip score={p.score} />
                <View style={{ flex: 1 }} />
                {st ? (
                  <InfoTip text={st.detail} plain>
                    <Pill tone={st.tone} size="sm">{st.label}</Pill>
                  </InfoTip>
                ) : null}
              </View>
              <View style={{ flexDirection: "row", gap: 8, paddingLeft: 30 }}>
                <Cell label="DY 12m" value={fmtPctAbs(p.dy12, 1)} />
                <Cell label="Teto" value={fmtPrice(p.teto)} />
                <Cell label="Agora" value={fmtPrice(price)} />
                <Cell label="Margem" value={fmtPct(m)} color={posNegClass(m)} />
              </View>
              {p.alerts?.[0] ? <T size={11} color="muted" style={{ paddingLeft: 30 }}>{p.alerts[0]}</T> : null}
              <T size={11} color="muted" style={{ paddingLeft: 30 }}>{`Liquidez R$ ${fmtCompact(p.fin_volume)}/dia`}</T>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const pal = usePalette();
  return (
    <View style={{ flex: 1, borderWidth: 1, borderColor: pal.line, borderRadius: radius.nav, padding: 8 }}>
      <T size={11} color="muted">{label}</T>
      <T mono size={14} w={600} color={color || undefined}>{value}</T>
    </View>
  );
}

function Cell({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <T size={10} color="muted">{label}</T>
      <T mono size={12} color={color || undefined}>{value}</T>
    </View>
  );
}

function Explain({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <T size={13} w={600} style={{ marginBottom: 4 }}>{title}</T>
      <T size={13} color="muted" lh={1.55}>{children}</T>
    </View>
  );
}
