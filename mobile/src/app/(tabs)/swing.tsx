import type { ReactNode } from "react";
import { View } from "react-native";
import { Sparkline } from "@/components/charts";
import { Loading, Screen } from "@/components/layout";
import { InfoTip, MarketPanel } from "@/components/market";
import { T } from "@/components/text";
import {
  Bullets,
  Card,
  Chip,
  Collapsible,
  Disclaimer,
  Divider,
  EmptyState,
  ErrorState,
  Kpi,
  KpiValue,
  Level,
  PageTitle,
  Pill,
  Row,
  ScoreChip,
  Tag,
} from "@/components/ui";
import { useSwing } from "@/lib/queries";
import {
  confidenceLabel,
  fmtCompact,
  fmtDateTime,
  fmtDecimal,
  fmtPct,
  fmtPctAbs,
  fmtPrice,
  fmtRatio,
  GLOSSARY,
  posNegClass,
  tradingStatus,
  verdictHelp,
  verdictTone,
  type SwingPick,
  type SwingRun,
} from "@/lib/shared";
import { radius, usePalette } from "@/theme";

/** Textos dos balões: os mesmos da web; só o "passe o mouse" vira "toque". */
const G = { ...GLOSSARY, ia: GLOSSARY.ia.replace("Passe o mouse sobre", "Toque em") };

const brl = (v: number | null | undefined) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};

export default function SwingScreen() {
  const q = useSwing();
  if (q.isPending) return <Loading paused={q.fetchStatus === "paused"} />;
  if (q.data === undefined) {
    return (
      <Screen onRefresh={q.refetch} refreshing={q.isRefetching}>
        <ErrorState message={q.error.message} onRetry={q.refetch} />
      </Screen>
    );
  }
  const { swing, sparks, market } = q.data;
  const status = tradingStatus();

  return (
    <Screen onRefresh={q.refetch} refreshing={q.isRefetching} updatedAt={q.dataUpdatedAt} failed={q.isError}>
      <PageTitle
        title="Swing Trade · B3"
        subtitle={
          swing ? (
            <T size={13} color="muted">
              Varredura de <T size={13} mono color="muted">{fmtDateTime(swing.run.created_at)}</T>
            </T>
          ) : undefined
        }
      />
      <MarketPanel quotes={market} status={status} />

      {!swing ? (
        <EmptyState title="Nenhuma varredura ainda">O screener roda junto com a análise diária no GitHub Actions.</EmptyState>
      ) : (
        <Content run={swing.run} picks={swing.picks} sparks={sparks} />
      )}

      <Disclaimer>
        Swing trade envolve risco de perda. Critérios técnicos sem backtest e vereditos gerados por IA. Não é recomendação
        de investimento.
      </Disclaimer>
    </Screen>
  );
}

function Content({ run, picks, sparks }: { run: SwingRun; picks: SwingPick[]; sparks: Record<string, number[]> }) {
  const selected = picks.filter((p) => p.selected);
  const operar = selected.filter((p) => p.ai?.veredito === "Operar").length;

  return (
    <>
      <View style={{ gap: 10 }}>
        <Row>
          <Kpi label="Ações varridas" hint="universo de ações líquidas">
            <KpiValue>{run.universe_size ?? "—"}</KpiValue>
          </Kpi>
          <Kpi label="Passaram no filtro" hint="liquidez ≥ R$ 20 mi/dia">
            <KpiValue>{run.screened ?? "—"}</KpiValue>
          </Kpi>
        </Row>
        <Row>
          <Kpi label="Avaliadas pela IA" hint="nota ≥ 55 e com setup">
            <KpiValue>{selected.length}</KpiValue>
            <Pill tone="su" size="sm">{operar} Operar</Pill>
          </Kpi>
          <Kpi label="Ibovespa (20 dias)" hint={run.ibov_trend ?? undefined}>
            <KpiValue color={posNegClass(run.ibov_chg20) || undefined}>{fmtPct(run.ibov_chg20)}</KpiValue>
          </Kpi>
        </Row>
      </View>

      <Collapsible title="Como as ações são escolhidas">
        <Explain title="Pontuação (0–100)">
          Tendência (30), momento (30), força relativa contra o Ibovespa (20) e setup (20). Penalidade de −15 para RSI acima
          de 75 e para preço mais de 8% acima da MM20.
        </Explain>
        <Explain title="Setups">
          Rompimento com volume, pullback na MM20 e tendência de alta. Ações sem setup não vão para a IA.
        </Explain>
        <Explain title="Stop e alvos">
          Stop no maior valor entre a mínima de 10 pregões e preço − 2×ATR. Alvo 1 = 2× o risco (2R); alvo 2 = 3× o risco
          (3R). Stop e alvos valem por preço, não por prazo; o prazo estimado aparece em “Horizonte”.
        </Explain>
        <Explain title="Tamanho da posição">
          Arrisque no máximo 1% do capital:{" "}
          <T size={13} mono>quantidade = (capital × 1%) ÷ (entrada − stop)</T>
        </Explain>
      </Collapsible>

      {selected.map((p) => (
        <PickCard key={p.code} p={p} spark={sparks[p.code] ?? []} />
      ))}

      <Ranking picks={picks} />
    </>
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

function Verdict({ veredito, gatilho, size = "sm" }: { veredito: string; gatilho?: string | null; size?: "sm" | "md" }) {
  return (
    <InfoTip text={verdictHelp(veredito, gatilho)} plain>
      <Pill tone={verdictTone(veredito)} size={size}>{veredito}</Pill>
    </InfoTip>
  );
}

function PickCard({ p, spark }: { p: SwingPick; spark: number[] }) {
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
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <T mono size={13} color="muted">#{p.rank}</T>
            <T mono size={18} w={600}>{p.code}</T>
            {p.setup ? <Tag>{p.setup}</Tag> : null}
          </View>
          {p.name ? <T size={13} color="muted" numberOfLines={1} style={{ marginTop: 2 }}>{p.name}</T> : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: 6 }}>
          {ai?.veredito && <Verdict veredito={ai.veredito} gatilho={ai.gatilho_entrada} size="md" />}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <InfoTip text={G.nota} size={12}>Nota</InfoTip>
            <T mono size={12} w={600}>{p.score ?? "—"}</T>
            {ai?.confianca ? <T size={12} color="muted">· conf. {confidenceLabel(ai.confianca).toLowerCase()}</T> : null}
          </View>
        </View>
      </View>

      <Sparkline values={spark} height={44} />

      <View style={{ gap: 8 }}>
        <Row gap={8}>
          <Level label={<InfoTip text={G.entrada}>Entrada</InfoTip>} value={brl(p.entry)} />
          <Level label={<InfoTip text={G.stop}>Stop</InfoTip>} value={brl(p.stop)} pct={fmtPct(pctFrom(p.stop))} pctColor="neg" />
        </Row>
        <Row gap={8}>
          <Level label={<InfoTip text={G.alvo1}>Alvo 1 (2R)</InfoTip>} value={brl(p.target)} pct={fmtPct(pctFrom(p.target))} pctColor="pos" />
          <Level label={<InfoTip text={G.alvo2}>Alvo 2 (3R)</InfoTip>} value={brl(p.target2)} pct={fmtPct(pctFrom(p.target2))} pctColor="pos" />
        </Row>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <Chip label={<InfoTip text={G.rsi}>RSI</InfoTip>} value={fmtDecimal(p.rsi)} />
        <Chip label={<InfoTip text={G.atr}>ATR</InfoTip>} value={m.atr != null ? fmtPrice(m.atr) : fmtPctAbs(p.atr_pct)} />
        <Chip label={<InfoTip text={G.vsIbov}>vs Ibov</InfoTip>} value={fmtPct(p.rs20)} />
        <Chip label={<InfoTip text={G.liquidez}>Liquidez</InfoTip>} value={p.fin_volume != null ? `R$ ${fmtCompact(p.fin_volume)}` : "—"} />
        <Chip label={<InfoTip text={G.volume}>Volume</InfoTip>} value={fmtRatio(m.vol_ratio)} />
        <Chip label={<InfoTip text={G.distMM20}>dist. MM20</InfoTip>} value={fmtPct(m.dist_ma20_pct)} />
        <Chip label={<InfoTip text={G.horizonte}>Horizonte</InfoTip>} value={ai?.horizonte ?? "—"} />
      </View>

      {ai?.tese ? (
        <View>
          <T size={12} color="muted" style={{ marginBottom: 4 }}>Tese (IA)</T>
          <T size={14} lh={1.6}>{ai.tese}</T>
        </View>
      ) : null}

      {ai?.gatilho_entrada ? <Box title={<InfoTip text={G.gatilho} size={12}>Gatilho de entrada</InfoTip>} text={ai.gatilho_entrada} /> : null}
      {ai?.gestao ? <Box title={<InfoTip text={G.gestao} size={12}>Gestão</InfoTip>} text={ai.gestao} /> : null}

      <Divider />
      <Collapsible title="Checklist, riscos e sinais" bordered={false}>
        <ListBlock title="Checklist" items={ai?.checklist ?? []} />
        <ListBlock title="Riscos" items={ai?.riscos ?? []} />
        <ListBlock title="Sinais a favor" items={signals} />
        <ListBlock title="Notícias consideradas" items={ai?.news ?? []} />
      </Collapsible>
    </Card>
  );
}

function Box({ title, text }: { title: ReactNode; text: string }) {
  const p = usePalette();
  return (
    <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: radius.nav, padding: 12, gap: 4 }}>
      {title}
      <T size={13} lh={1.5}>{text}</T>
    </View>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <View>
      <T size={12} w={600} color="muted" style={{ marginBottom: 6 }}>{title}</T>
      <Bullets items={items} />
    </View>
  );
}

/** Ranking completo: na web é tabela; aqui, uma linha compacta por ação. */
function Ranking({ picks }: { picks: SwingPick[] }) {
  return (
    <Card padded={false} title={`Ranking completo (top ${picks.length})`} aside={<T size={12} color="muted">Desempate por força relativa</T>}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 16, paddingBottom: 10 }}>
        <InfoTip text={G.setup}>Setup</InfoTip>
        <InfoTip text={G.nota}>Nota</InfoTip>
        <InfoTip text={G.stop}>Stop</InfoTip>
        <InfoTip text={G.alvo2r}>Alvo 2R</InfoTip>
        <InfoTip text={G.risco}>Risco</InfoTip>
        <InfoTip text={G.ia}>IA</InfoTip>
      </View>
      {picks.map((p) => (
        <View key={p.code}>
          <Divider />
          <View style={{ paddingVertical: 12, paddingHorizontal: 16, gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <T mono size={12} color="muted" style={{ width: 22 }}>{p.rank}</T>
              <T mono size={14} w={600}>{p.code}</T>
              <ScoreChip score={p.score} />
              <T size={12} color="muted" numberOfLines={1} style={{ flex: 1 }}>{p.setup}</T>
              {p.ai?.veredito ? <Verdict veredito={p.ai.veredito} gatilho={p.ai.gatilho_entrada} /> : <T color="muted">—</T>}
            </View>
            <View style={{ flexDirection: "row", gap: 8, paddingLeft: 30 }}>
              <Cell label="Preço" value={fmtPrice(p.price)} />
              <Cell label="Stop" value={fmtPrice(p.stop)} color="neg" />
              <Cell label="Alvo 2R" value={fmtPrice(p.target)} color="pos" />
              <Cell label="Risco" value={fmtPctAbs(p.risk_pct)} />
            </View>
            <View style={{ flexDirection: "row", gap: 8, paddingLeft: 30 }}>
              <Cell label="RSI" value={fmtDecimal(p.rsi)} />
              <Cell label="vs Ibov" value={fmtPct(p.rs20)} color={posNegClass(p.rs20) as "pos" | "neg" | ""} />
              <Cell label="Liquidez" value={fmtCompact(p.fin_volume)} />
              <View style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      ))}
    </Card>
  );
}

function Cell({ label, value, color }: { label: string; value: string; color?: "pos" | "neg" | "" }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <T size={11} color="muted">{label}</T>
      <T mono size={12} numberOfLines={1} color={color || undefined}>{value}</T>
    </View>
  );
}
