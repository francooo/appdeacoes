import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Sparkline } from "@/components/charts";
import { CompanyCode } from "@/components/company-sheet";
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
import { DividendsScreen } from "@/components/dividends";
import { useSwing } from "@/lib/queries";
import {
  confidenceLabel,
  cvmTitle,
  docsFor,
  type CvmDocument,
  fmtCompact,
  fmtDateTime,
  fmtDayMonth,
  fmtDecimal,
  fmtPct,
  fmtPctAbs,
  fmtPrice,
  fmtRatio,
  GLOSSARY,
  hasPlan,
  maxEntry,
  pickSituation,
  posNegClass,
  rewardRisk,
  tradingStatus,
  triggerState,
  DEFAULT_FILTERS,
  HORIZONS,
  swingRows,
  type SwingFilters,
  verdictHelp,
  verdictTone,
  type LiveQuote,
  type SwingKind,
  type SwingPick,
  type SwingRun,
} from "@/lib/shared";
import { radius, usePalette } from "@/theme";

/** Textos dos balões: os mesmos da web; só o "passe o mouse" vira "toque". */
const G = { ...GLOSSARY, ia: GLOSSARY.ia.replace("Passe o mouse sobre", "Toque em") };

/** Dia do pregão usado na varredura ("2026-12-03"), a partir das métricas da 1ª ação. */
const planDay = (picks: SwingPick[]) => (picks[0]?.metrics as { date?: string } | null)?.date ?? null;

/** O mesmo dia, para exibir: "03/12". */
function planDate(picks: SwingPick[]) {
  const d = planDay(picks);
  return d ? fmtDayMonth(d) : null;
}

/** "2026-12-04T17:29:00Z" → "04/12 14:29". */
const quoteStamp = (iso: string) => fmtDateTime(iso).replace(/\/\d{4}/, "");

const brl = (v: number | null | undefined) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};

/** Seletor da aba: swing de ações, swing de FIIs ou melhores para dividendos. */
type Tab = SwingKind | "dividendos";

/** Aba Recomendações (a rota continua "swing" por causa dos avisos). */
export default function SwingScreen() {
  const [tab, setTab] = useState<Tab>("acoes");
  const tabs = <KindTabs kind={tab} onChange={setTab} />;
  return tab === "dividendos" ? <DividendsScreen tabs={tabs} /> : <SwingTab key={tab} kind={tab} tabs={tabs} />;
}

function SwingTab({ kind, tabs }: { kind: SwingKind; tabs: ReactNode }) {
  const q = useSwing(kind);
  if (q.isPending) return <Loading paused={q.fetchStatus === "paused"} />;
  if (q.data === undefined) {
    return (
      <Screen onRefresh={q.refetch} refreshing={q.isRefetching}>
        {tabs}
        <ErrorState message={q.error.message} onRetry={q.refetch} />
      </Screen>
    );
  }
  const fii = kind === "fiis";
  const { swing, sparks, market } = q.data;
  const live = q.data.live ?? {};
  const docs = q.data.docs ?? [];
  const plan = swing ? planDate(swing.picks) : null;
  const status = tradingStatus();

  return (
    <Screen onRefresh={q.refetch} refreshing={q.isRefetching} updatedAt={q.dataUpdatedAt} failed={q.isError}>
      <PageTitle
        title="Recomendações"
        subtitle={
          swing ? (
            <T size={13} color="muted">
              Varredura de <T size={13} mono color="muted">{fmtDateTime(swing.run.created_at)}</T>
              {plan ? <> · plano e IA com o fechamento de <T size={13} mono color="muted">{plan}</T></> : null}
            </T>
          ) : undefined
        }
      />
      {tabs}
      <MarketPanel quotes={market} status={status} />

      {!swing ? (
        <EmptyState title="Nenhuma varredura ainda">O screener roda junto com a análise diária no GitHub Actions.</EmptyState>
      ) : (
        <Content fii={fii} run={swing.run} picks={swing.picks} sparks={sparks} live={live} docs={docs} plan={plan} marketOpen={status.open} />
      )}

      <Disclaimer>
        {`Swing trade envolve risco de perda. Critérios técnicos sem backtest e vereditos gerados por IA.${
          fii ? " Fundamentos do informe mensal da CVM e proventos do Yahoo Finance; FII também pode cortar proventos e perder patrimônio." : ""
        } Não é recomendação de investimento.`}
      </Disclaimer>
    </Screen>
  );
}

function KindTabs({ kind, onChange }: { kind: Tab; onChange: (k: Tab) => void }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {(
        [
          ["acoes", "Ações"],
          ["fiis", "FIIs"],
          ["dividendos", "Dividendos"],
        ] as const
      ).map(([k, label]) => (
        <Pressable
          key={k}
          onPress={() => onChange(k)}
          accessibilityRole="tab"
          accessibilityState={{ selected: kind === k }}
          style={{ flex: 1, paddingVertical: 9, alignItems: "center", borderRadius: radius.nav, borderWidth: 1, borderColor: kind === k ? p.foreground : p.line }}
        >
          <T size={14} w={kind === k ? 600 : 400}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}

function Content({
  fii,
  run,
  picks,
  sparks,
  live,
  docs,
  plan,
  marketOpen,
}: {
  fii: boolean;
  run: SwingRun;
  picks: SwingPick[];
  sparks: Record<string, number[]>;
  live: Record<string, LiveQuote>;
  docs: CvmDocument[];
  plan: string | null;
  marketOpen: boolean;
}) {
  const day = planDay(picks);
  const selected = picks.filter((p) => p.selected);
  const operar = selected.filter((p) => p.ai?.veredito === "Operar").length;

  return (
    <>
      <View style={{ gap: 10 }}>
        <Row>
          <Kpi label={fii ? "FIIs varridos" : "Ações varridas"} hint={fii ? "PL ≥ R$ 300 mi, ≥ 5 mil cotistas" : "universo de ações líquidas"}>
            <KpiValue>{run.universe_size ?? "—"}</KpiValue>
          </Kpi>
          <Kpi label="Passaram no filtro" hint={fii ? "liquidez, P/VP, DY, pagamentos, VP" : "liquidez ≥ R$ 20 mi/dia"}>
            <KpiValue>{run.screened ?? "—"}</KpiValue>
          </Kpi>
        </Row>
        <Row>
          <Kpi label="Avaliadas pela IA" hint="nota ≥ 55 e com setup">
            <KpiValue>{selected.length}</KpiValue>
            <Pill tone="su" size="sm">{operar} Operar</Pill>
          </Kpi>
          <Kpi label={fii ? "IFIX (20 dias)" : "Ibovespa (20 dias)"} hint={run.ibov_trend ?? undefined}>
            <KpiValue color={posNegClass(run.ibov_chg20) || undefined}>{fmtPct(run.ibov_chg20)}</KpiValue>
          </Kpi>
        </Row>
      </View>

      <Collapsible title={fii ? "Como os FIIs são escolhidos" : "Como as ações são escolhidas"}>
        {fii ? (
          <>
            <Explain title="Filtro de qualidade (obrigatório)">{G.fiiFiltro}</Explain>
            <Explain title="Nota do FII">
              80% da nota técnica abaixo (contra o IFIX, com proventos descontados do histórico e limite de 4% acima da MM20) +
              até 20 pontos de fundamentos: DY acima do CDI líquido de IR, P/VP abaixo de 1, taxa de administração abaixo da
              mediana e base grande de cotistas.
            </Explain>
          </>
        ) : null}
        <Explain title={fii ? "Nota técnica (0–100)" : "Pontuação (0–100)"}>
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

      {fii && selected.length === 0 ? (
        <EmptyState title="Nenhum FII com setup hoje">
          FII oscila pouco e o swing só indica quando tendência, momento e setup se alinham. Abaixo, os fundos que passaram no
          filtro de qualidade, com o plano e o quanto falta para o gatilho.
        </EmptyState>
      ) : null}

      {selected.map((p) => (
        <PickCard key={p.code} fii={fii} p={p} spark={sparks[p.code] ?? []} quote={live[p.code]} plan={plan} day={day} marketOpen={marketOpen} newDoc={docsFor(p.code, docs)[0]} />
      ))}

      <Ranking fii={fii} picks={picks} live={live} plan={plan} day={day} marketOpen={marketOpen} />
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

function PickCard({
  fii,
  p,
  spark,
  quote,
  plan,
  day,
  marketOpen,
  newDoc,
}: {
  fii: boolean;
  newDoc?: CvmDocument;
  p: SwingPick;
  spark: number[];
  quote?: LiveQuote;
  plan: string | null;
  day: string | null;
  marketOpen: boolean;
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
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <T mono size={13} color="muted">#{p.rank}</T>
            {fii ? <T mono size={18} w={600}>{p.code}</T> : <CompanyCode p={p} size={18} quote={quote} day={day} marketOpen={marketOpen} />}
            {p.setup ? <Tag>{p.setup}</Tag> : null}
            {newDoc ? (
              <InfoTip text={`${cvmTitle(newDoc)} (${newDoc.data_entrega.slice(8, 10)}/${newDoc.data_entrega.slice(5, 7)}). ${newDoc.resumo ?? "Sem resumo; veja o documento na página da ação."} Fonte: CVM.`} plain>
                <Pill tone="up" size="sm">Comunicado novo</Pill>
              </InfoTip>
            ) : null}
          </View>
          {p.name ? <T size={13} color="muted" numberOfLines={1} style={{ marginTop: 2 }}>{p.name}</T> : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: 6 }}>
          {ai?.veredito && <Verdict veredito={ai.veredito} gatilho={ai.gatilho_entrada} size="md" />}
          {ai?.veredito && plan ? <T size={11} color="muted">com o fechamento de {plan}</T> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <InfoTip text={G.nota} size={12}>Nota</InfoTip>
            <T mono size={12} w={600}>{p.score ?? "—"}</T>
            {ai?.confianca ? <T size={12} color="muted">· conf. {confidenceLabel(ai.confianca).toLowerCase()}</T> : null}
          </View>
        </View>
      </View>

      {p.fundamentals ? <FiiFacts f={p.fundamentals} /> : null}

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

      <LiveBox p={p} quote={quote} day={day} marketOpen={marketOpen} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <Chip label={<InfoTip text={G.rsi}>RSI</InfoTip>} value={fmtDecimal(p.rsi)} />
        <Chip label={<InfoTip text={G.atr}>ATR</InfoTip>} value={m.atr != null ? fmtPrice(m.atr) : fmtPctAbs(p.atr_pct)} />
        <Chip label={fii ? <InfoTip text={G.vsIfix}>vs IFIX</InfoTip> : <InfoTip text={G.vsIbov}>vs Ibov</InfoTip>} value={fmtPct(p.rs20)} />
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

/** Preço de agora contra o plano: situação, limite de entrada e ganho/risco a este preço. */
function LiveBox({ p, quote, day, marketOpen }: { p: SwingPick; quote?: LiveQuote; day: string | null; marketOpen: boolean }) {
  const tg = triggerState(p, quote, day, marketOpen);
  const pal = usePalette();
  const limit = maxEntry(p.stop, p.target);
  const st = pickSituation(p, quote?.price);
  const rr = quote ? rewardRisk(quote.price, p.stop, p.target) : null;
  const vsEntry = quote && p.entry ? ((quote.price - p.entry) / p.entry) * 100 : null;
  return (
    <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: radius.nav, padding: 12, gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <InfoTip text={G.agora} size={12}>Agora</InfoTip>
          {quote ? (
            <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 6 }}>
              <T mono size={16} w={600}>{brl(quote.price)}</T>
              <T mono size={12} color={posNegClass(vsEntry) || "muted"}>{fmtPct(vsEntry)}</T>
              <T size={12} color="muted">vs entrada · {quoteStamp(quote.time)}</T>
            </View>
          ) : (
            <T size={13} color="muted">cotação indisponível</T>
          )}
        </View>
        {st ? (
          <InfoTip text={G.situacao} plain>
            <Pill tone={st.tone} size="sm">{st.label}</Pill>
          </InfoTip>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <InfoTip text={G.entradaAte} size={12}>Entrada até</InfoTip>
          <T mono size={12} w={600}>{brl(limit)}</T>
        </View>
        {rr != null ? (
          <T size={12} color="muted">
            Ganho/risco agora <T mono size={12} w={600}>{fmtDecimal(rr)}×</T>
          </T>
        ) : null}
      </View>
      {st ? <T size={12} color="muted" lh={1.5}>{st.detail}</T> : null}
      {tg ? (
        <View style={{ gap: 4, borderTopWidth: 1, borderTopColor: pal.line, paddingTop: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <InfoTip text={G.gatilhoAgora} size={12}>Gatilho de entrada</InfoTip>
            <Pill tone={tg.tone} size="sm">{tg.label}</Pill>
          </View>
          <T size={12} color="muted" lh={1.5}>{tg.detail}</T>
        </View>
      ) : null}
    </View>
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
function Ranking({
  fii,
  picks,
  live,
  plan,
  day,
  marketOpen,
}: {
  fii: boolean;
  picks: SwingPick[];
  live: Record<string, LiveQuote>;
  plan: string | null;
  day: string | null;
  marketOpen: boolean;
}) {
  const [filters, setFilters] = useState<SwingFilters>(DEFAULT_FILTERS);
  const rows = swingRows(picks, live, filters, day, marketOpen);
  const n = filters.prazo;
  const latest = Object.values(live).sort((a, b) => b.time.localeCompare(a.time))[0];
  const legend = [plan && `Plano e IA: fechamento de ${plan}`, latest && `Agora: ${quoteStamp(latest.time)}, ~15 min de atraso`]
    .filter(Boolean)
    .join(" · ");
  return (
    <Card
      padded={false}
      title={rows.length === picks.length ? `Ranking completo (top ${picks.length})` : `Ranking: ${rows.length} de ${picks.length} ${fii ? "FIIs" : "ações"}`}
    >
      {legend ? <T size={12} color="muted" style={{ paddingHorizontal: 16, paddingBottom: 8 }}>{legend}</T> : null}
      <FilterBar filters={filters} onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 16, paddingBottom: 10 }}>
        <InfoTip text={G.setup}>Setup</InfoTip>
        <InfoTip text={G.nota}>Nota</InfoTip>
        <InfoTip text={G.stop}>Stop</InfoTip>
        <InfoTip text={G.alvo2r}>Alvo 2R</InfoTip>
        <InfoTip text={G.risco}>Risco</InfoTip>
        <InfoTip text={G.ia}>IA</InfoTip>
        <InfoTip text={G.gatilhoAgora}>Gatilho</InfoTip>
        <InfoTip text={G.agora}>Agora</InfoTip>
        <InfoTip text={G.entradaAte}>Entrada até</InfoTip>
        <InfoTip text={G.situacao}>Situação</InfoTip>
        <InfoTip text={G.saidaPrazo}>Saída no prazo</InfoTip>
        <InfoTip text={G.semPerda}>Sem perda</InfoTip>
        <InfoTip text={G.grPrazo}>G/R no prazo</InfoTip>
      </View>
      {rows.length === 0 ? (
        <View>
          <Divider />
          <Pressable onPress={() => setFilters(DEFAULT_FILTERS)} accessibilityRole="button" style={{ padding: 16 }}>
            <T size={13} color="muted">{fii ? "Nenhum FII" : "Nenhuma ação"} com esses filtros. Toque para limpar.</T>
          </Pressable>
        </View>
      ) : null}
      {rows.map(({ p, quote: q, situation: st, trigger: tg, horizon: hp, best }) => {
        return (
          <View key={p.code}>
            <Divider />
            <View style={{ paddingVertical: 12, paddingHorizontal: 16, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <T mono size={12} color="muted" style={{ width: 22 }}>{p.rank}</T>
                {fii ? <T mono size={14} w={600}>{p.code}</T> : <CompanyCode p={p} quote={q} day={day} marketOpen={marketOpen} />}
                <ScoreChip score={p.score} />
                <T size={12} color="muted" numberOfLines={1} style={{ flex: 1 }}>{p.setup}</T>
                {p.ai?.veredito ? <Verdict veredito={p.ai.veredito} gatilho={p.ai.gatilho_entrada} /> : <T color="muted">—</T>}
              </View>
              {best ? (
                <View style={{ flexDirection: "row", paddingLeft: 30 }}>
                  <InfoTip text={G.melhorPrazo} plain>
                    <Pill tone={hp?.rr != null && hp.rr >= 1 ? "su" : "ne"} size="sm">Melhor no prazo</Pill>
                  </InfoTip>
                </View>
              ) : null}
              {tg ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 30 }}>
                  <T size={11} color="muted">Gatilho</T>
                  <InfoTip text={tg.detail} plain>
                    <Pill tone={tg.tone} size="sm">{tg.label}</Pill>
                  </InfoTip>
                </View>
              ) : null}
              <View style={{ flexDirection: "row", gap: 8, paddingLeft: 30 }}>
                <Cell label="Preço" value={fmtPrice(p.price)} />
                <Cell label="Stop" value={fmtPrice(p.stop)} color="neg" />
                <Cell label="Alvo 2R" value={fmtPrice(p.target)} color="pos" />
                <Cell label="Risco" value={fmtPctAbs(p.risk_pct)} />
              </View>
              {p.fundamentals ? (
                <View style={{ flexDirection: "row", gap: 8, paddingLeft: 30 }}>
                  <Cell label="P/VP" value={fmtDecimal(p.fundamentals.p_vp, 2)} />
                  <Cell label="DY 12m" value={fmtPctAbs(p.fundamentals.dy_12m_pct)} />
                  <Cell label="Pagam." value={`${p.fundamentals.pagamentos_12m}/12`} />
                  <Cell label="VP 12m" value={fmtPct(p.fundamentals.vp_12m_pct)} />
                </View>
              ) : null}
              {hp ? (
                <View style={{ flexDirection: "row", gap: 8, paddingLeft: 30 }}>
                  <Cell label={`Saída em ${n} preg.`} value={fmtPrice(hp.exit)} color={hp.targetInReach ? "pos" : ""} />
                  <Cell label="Sem perda acima" value={fmtPrice(hp.breakeven)} />
                  <Cell
                    label={`G/R em ${n} preg.`}
                    value={hp.rr != null ? `${fmtDecimal(hp.rr, 2)}×` : "—"}
                    color={hp.rr == null ? "" : hp.rr >= 1.5 ? "pos" : hp.rr < 1 ? "neg" : ""}
                  />
                  <View style={{ flex: 1 }} />
                </View>
              ) : null}
              <View style={{ flexDirection: "row", gap: 8, paddingLeft: 30 }}>
                <Cell label="RSI" value={fmtDecimal(p.rsi)} />
                <Cell label={fii ? "vs IFIX" : "vs Ibov"} value={fmtPct(p.rs20)} color={posNegClass(p.rs20) as "pos" | "neg" | ""} />
                <Cell label="Liquidez" value={fmtCompact(p.fin_volume)} />
                <View style={{ flex: 1 }} />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 30 }}>
                <Cell
                  label="Agora"
                  value={q ? fmtPrice(q.price) : "—"}
                  color={q && p.price ? (posNegClass(q.price - p.price) as "pos" | "neg" | "") : ""}
                />
                <Cell label="Entrada até" value={hasPlan(p) ? fmtPrice(maxEntry(p.stop, p.target)) : "—"} />
                <View style={{ flex: 2, alignItems: "flex-start" }}>
                  {st ? (
                    <InfoTip text={st.detail} plain>
                      <Pill tone={st.tone} size="sm">{st.label}</Pill>
                    </InfoTip>
                  ) : null}
                </View>
              </View>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/** Filtros do ranking (mesmas regras da web, em web/src/lib/swing.ts). */
function FilterBar({ filters, onChange }: { filters: SwingFilters; onChange: (patch: Partial<SwingFilters>) => void }) {
  const pal = usePalette();
  const opt = (label: string, patch: Partial<SwingFilters>) => {
    const active = (Object.keys(patch) as (keyof SwingFilters)[]).every((k) => filters[k] === patch[k]);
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
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
      {typeof title === "string" ? <T size={12} color="muted" style={{ width: 58 }}>{title}</T> : title}
      {items}
    </View>
  );
  return (
    <View style={{ gap: 8, paddingHorizontal: 16, paddingBottom: 12 }}>
      {group("IA", [opt("Todas", { ia: "todas" }), opt("Operar", { ia: "operar" }), opt("Aguardar", { ia: "aguardar" })])}
      {group("Gatilho", [opt("Todos", { momento: false }), opt("Momento de entrada", { momento: true })])}
      {group(
        <View style={{ width: 58 }}>
          <InfoTip text={G.prazo} size={12}>Prazo</InfoTip>
        </View>,
        HORIZONS.map((h) => opt(`${h} preg.`, { prazo: h })),
      )}
      {group("Ordem", [opt("Ranking", { ordem: "ranking" }), opt("Melhor no prazo", { ordem: "prazo" })])}
    </View>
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

/** Fundamentos do FII no cartão: P/VP, DY, pagamentos, VP em 12 meses, segmento e cotistas. */
function FiiFacts({ f }: { f: NonNullable<SwingPick["fundamentals"]> }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      <Chip label={<InfoTip text={G.fiiPvp}>P/VP</InfoTip>} value={fmtDecimal(f.p_vp, 2)} />
      <Chip label={<InfoTip text={G.fiiDy}>DY 12m</InfoTip>} value={fmtPctAbs(f.dy_12m_pct)} />
      <Chip label={<InfoTip text={G.fiiPagamentos}>Pagamentos</InfoTip>} value={`${f.pagamentos_12m}/12`} />
      <Chip label={<InfoTip text={G.fiiVp12m}>VP 12m</InfoTip>} value={fmtPct(f.vp_12m_pct)} />
      {f.ultimo_provento != null ? <Chip label="Último provento" value={`R$ ${fmtDecimal(f.ultimo_provento, 2)}`} /> : null}
      {f.segmento ? <Chip label="Segmento" value={f.segmento} /> : null}
      {f.cotistas != null ? <Chip label="Cotistas" value={fmtCompact(f.cotistas)} /> : null}
    </View>
  );
}
