import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Sparkline } from "@/components/charts";
import { Loading, Screen } from "@/components/layout";
import { MarketPanel } from "@/components/market";
import { MarketCloseCard } from "@/components/market-close-card";
import { T } from "@/components/text";
import {
  Card,
  Chip,
  Disclaimer,
  Divider,
  EmptyState,
  ErrorState,
  Kpi,
  KpiValue,
  PageTitle,
  Pill,
  Row,
  ScoreBadge,
  ScoreChip,
  useTone,
} from "@/components/ui";
import { useDashboard } from "@/lib/queries";
import {
  ACTION_ORDER,
  actionTone,
  confidenceLabel,
  fmtDateTime,
  fmtMoney,
  fmtPct,
  fmtPrice,
  fmtRatio,
  pick,
  pickNum,
  pickText,
  posNegClass,
  scoreTone,
  tradingStatus,
  type Analysis,
} from "@/lib/shared";
import { radius, usePalette } from "@/theme";

/** Mesmos campos que web/src/app/page.tsx extrai do relatório. */
function rowData(a: Analysis) {
  const raw = a.raw_result ?? {};
  const dp = "dashboard.data_perspective";
  return {
    raw,
    price: pickNum(raw, "current_price"),
    change: pickNum(raw, "change_pct"),
    action: actionTone((pick(raw, "action") as string) ?? (pick(raw, "decision_type") as string)),
    oneLiner: pickText(raw, "dashboard.core_conclusion.one_sentence") || a.analysis_summary || "",
    confidence: confidenceLabel(pick(raw, "confidence_level") as string),
    position: pickText(raw, "dashboard.battle_plan.position_strategy.suggested_position"),
    bullish: pick(raw, `${dp}.trend_status.is_bullish`) as boolean | undefined,
    support: pickNum(raw, `${dp}.price_position.support_level`),
    resistance: pickNum(raw, `${dp}.price_position.resistance_level`),
    low: pickNum(raw, "market_snapshot.low"),
    high: pickNum(raw, "market_snapshot.high"),
    volRatio: pickNum(raw, "market_snapshot.volume_ratio") ?? pickNum(raw, `${dp}.volume_analysis.volume_ratio`),
  };
}

type RowT = { a: Analysis; d: ReturnType<typeof rowData> };

const openStock = (code: string) => router.push({ pathname: "/acao/[code]", params: { code } });

export default function DashboardScreen() {
  const q = useDashboard();
  if (q.isPending) return <Loading paused={q.fetchStatus === "paused"} />;
  if (q.data === undefined) {
    return (
      <Screen onRefresh={q.refetch} refreshing={q.isRefetching}>
        <ErrorState message={q.error.message} onRetry={q.refetch} />
      </Screen>
    );
  }

  const { analyses, sparks, market, close } = q.data;
  const status = tradingStatus();
  const rows = analyses.map((a) => ({ a, d: rowData(a) }));
  const lastUpdate = analyses.reduce<string | null>((max, a) => (!max || a.created_at > max ? a.created_at : max), null);

  return (
    <Screen onRefresh={q.refetch} refreshing={q.isRefetching} updatedAt={q.dataUpdatedAt} failed={q.isError}>
      <PageTitle
        title="Painel do dia"
        subtitle={
          lastUpdate ? (
            <T size={13} color="muted">
              Atualizado em <T size={13} mono color="muted">{fmtDateTime(lastUpdate)}</T>
            </T>
          ) : undefined
        }
      />
      <MarketPanel quotes={market} status={status} />
      <MarketCloseCard close={close} />
      <Pressable onPress={() => router.push("/tesouro")} accessibilityRole="button">
        <Card style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <T size={15} w={600}>Tesouro Direto</T>
            <T size={12} color="muted">Taxas do dia, Selic e CDI e comparação com a média de 12 meses</T>
          </View>
          <T size={18} color="muted">›</T>
        </Card>
      </Pressable>

      {rows.length === 0 ? (
        <EmptyState title="Nenhuma análise ainda">
          Rode o workflow “Análise diária de ações” no GitHub Actions para gerar os primeiros relatórios.
        </EmptyState>
      ) : (
        <>
          <Summary rows={rows} />
          {rows.map(({ a, d }) => (
            <StockCard key={a.code} a={a} d={d} spark={sparks[a.code] ?? []} />
          ))}
          <Comparison rows={rows} />
        </>
      )}

      <Disclaimer>Conteúdo gerado por IA a partir de dados do Yahoo Finance. Não é recomendação de investimento.</Disclaimer>
    </Screen>
  );
}

function Summary({ rows }: { rows: RowT[] }) {
  const scores = rows.map((r) => r.a.sentiment_score).filter((s): s is number => s != null);
  const avg = scores.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : null;
  const best = rows[0];
  const worst = rows[rows.length - 1];

  const counts = new Map<string, { label: string; tone: ReturnType<typeof actionTone>["tone"]; n: number }>();
  for (const { d } of rows) {
    const c = counts.get(d.action.key) ?? { label: d.action.label, tone: d.action.tone, n: 0 };
    c.n += 1;
    counts.set(d.action.key, c);
  }
  const ordered = [...counts.entries()].sort(
    ([a], [b]) => (ACTION_ORDER.indexOf(a) + 1 || 99) - (ACTION_ORDER.indexOf(b) + 1 || 99),
  );

  return (
    <>
      <View style={{ gap: 10 }}>
        <Row>
          <Kpi label="Ações analisadas">
            <KpiValue>{rows.length}</KpiValue>
          </Kpi>
          <Kpi label="Nota média">
            <KpiValue>{avg ?? "—"}</KpiValue>
            {avg != null && <Pill tone={scoreTone(avg).tone} size="sm">{scoreTone(avg).label}</Pill>}
          </Kpi>
        </Row>
        <Row>
          <ExtremeKpi label="Maior nota" row={best} />
          <ExtremeKpi label="Menor nota" row={worst} />
        </Row>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {ordered.map(([key, c]) => (
          <CountPill key={key} tone={c.tone} label={c.label} n={c.n} />
        ))}
      </View>
    </>
  );
}

function CountPill({ tone, label, n }: { tone: ReturnType<typeof actionTone>["tone"]; label: string; n: number }) {
  const t = useTone(tone);
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}>
      <T size={13} w={500} color={t.fg}>
        {label}: <T size={13} w={700} mono color={t.fg}>{n}</T>
      </T>
    </View>
  );
}

function ExtremeKpi({ label, row }: { label: string; row: RowT }) {
  const p = usePalette();
  const tone = scoreTone(row.a.sentiment_score).tone;
  return (
    <Kpi label={label}>
      <KpiValue color={p.tone[tone].fg}>{row.a.sentiment_score ?? "—"}</KpiValue>
      <T mono size={13} color="muted">{row.a.code}</T>
    </Kpi>
  );
}

function StockCard({ a, d, spark }: { a: Analysis; d: RowT["d"]; spark: number[] }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={() => openStock(a.code)}
      accessibilityRole="link"
      accessibilityLabel={`${a.code}, ${a.name ?? ""}. Abrir detalhe`}
      style={({ pressed }) => ({
        borderWidth: 1,
        borderColor: pressed ? p.pos : p.line,
        borderRadius: radius.card,
        backgroundColor: p.surface,
        padding: 16,
        gap: 14,
      })}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T mono size={16} w={600}>{a.code}</T>
          <T size={12} color="muted" numberOfLines={1} style={{ marginTop: 2 }}>{a.name}</T>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <T mono size={16} w={600}>{fmtMoney(d.price, d.raw)}</T>
          <T mono size={12} color={posNegClass(d.change) || "muted"} style={{ marginTop: 2 }}>{fmtPct(d.change)}</T>
        </View>
      </View>

      <Sparkline values={spark} height={40} />

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <ScoreBadge score={a.sentiment_score} showLabel />
        <Pill tone={d.action.tone}>{d.action.label}</Pill>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {a.trend_prediction && <Chip label="Tendência:" value={<T size={11}>{a.trend_prediction}</T>} />}
        <Chip label="Confiança:" value={<T size={11}>{d.confidence}</T>} />
        {d.bullish != null && <Chip label={d.bullish ? "Médias alinhadas (alta)" : "Médias sem alinhamento"} />}
      </View>

      {d.oneLiner ? (
        <T size={13} color="muted" lh={1.55} numberOfLines={3}>{d.oneLiner}</T>
      ) : null}

      <Divider />
      <View style={{ gap: 10 }}>
        <Row>
          <Stat label="Compra" value={fmtPrice(a.ideal_buy)} strong />
          <Stat label="Stop" value={fmtPrice(a.stop_loss)} strong color="neg" />
          <Stat label="Alvo" value={fmtPrice(a.take_profit)} strong color="pos" />
        </Row>
        <Row>
          <Stat label="Suporte" value={fmtPrice(d.support)} />
          <Stat label="Resistência" value={fmtPrice(d.resistance)} />
          <Stat label="Volume" value={fmtRatio(d.volRatio)} />
        </Row>
      </View>

      {d.position ? (
        <T size={12} color="muted">
          Posição sugerida: <T size={12} w={500}>{d.position}</T>
        </T>
      ) : null}
    </Pressable>
  );
}

function Stat({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: "pos" | "neg" }) {
  return (
    <View style={{ flex: 1 }}>
      <T size={11} color="muted">{label}</T>
      <T mono size={13} w={strong ? 500 : 400} color={value === "—" ? undefined : color} style={{ marginTop: 2 }}>
        {value}
      </T>
    </View>
  );
}

/** Comparativo: na web é tabela; aqui, uma linha por ação com os mesmos números. */
function Comparison({ rows }: { rows: RowT[] }) {
  const p = usePalette();
  return (
    <Card padded={false} title="Comparativo" aside={<T size={12} color="muted">Potencial = (alvo − preço) ÷ preço</T>}>
      {rows.map(({ a, d }) => {
        const upside = d.price && a.take_profit ? ((a.take_profit - d.price) / d.price) * 100 : null;
        return (
          <Pressable
            key={a.code}
            onPress={() => openStock(a.code)}
            accessibilityRole="link"
            style={({ pressed }) => ({ backgroundColor: pressed ? p.surface2 : "transparent" })}
          >
            <Divider />
            <View style={{ paddingVertical: 12, paddingHorizontal: 16, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <T mono w={600} size={14} style={{ width: 64 }}>{a.code}</T>
                <ScoreChip score={a.sentiment_score} />
                <Pill tone={d.action.tone} size="sm">{d.action.label}</Pill>
                <View style={{ flex: 1 }} />
                <View style={{ alignItems: "flex-end" }}>
                  <T mono size={13}>{fmtMoney(d.price, d.raw)}</T>
                  <T mono size={12} color={posNegClass(d.change) || "muted"}>{fmtPct(d.change)}</T>
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Mini label="Mín–Máx" value={d.low != null && d.high != null ? `${fmtPrice(d.low)} – ${fmtPrice(d.high)}` : "—"} flex={2} muted />
                <Mini label="Tendência" value={a.trend_prediction ?? "—"} flex={2} sans />
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Mini label="Compra" value={fmtPrice(a.ideal_buy)} />
                <Mini label="Stop" value={fmtPrice(a.stop_loss)} color="neg" />
                <Mini label="Alvo" value={fmtPrice(a.take_profit)} color="pos" />
                <Mini label="Potencial" value={fmtPct(upside)} color={posNegClass(upside) as "pos" | "neg" | ""} bold />
              </View>
            </View>
          </Pressable>
        );
      })}
    </Card>
  );
}

function Mini({
  label,
  value,
  color,
  flex = 1,
  muted,
  sans,
  bold,
}: {
  label: string;
  value: string;
  color?: "pos" | "neg" | "";
  flex?: number;
  muted?: boolean;
  sans?: boolean;
  bold?: boolean;
}) {
  return (
    <View style={{ flex, minWidth: 0 }}>
      <T size={11} color="muted">{label}</T>
      <T mono={!sans} size={12} w={bold ? 600 : 400} numberOfLines={1} color={muted ? "muted" : color || undefined}>
        {value}
      </T>
    </View>
  );
}
