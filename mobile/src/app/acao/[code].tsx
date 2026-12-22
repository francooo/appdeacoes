import { router, Stack, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { Linking, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChartLegend, PriceChart, RangeBar, rangePosition } from "@/components/charts";
import { ArrowLeft } from "@/components/icons";
import { Loading, Screen } from "@/components/layout";
import { MarketPanel } from "@/components/market";
import { T } from "@/components/text";
import {
  Bullets,
  Card,
  Disclaimer,
  Divider,
  ErrorState,
  Field,
  Pill,
  RiskRewardBar,
  Row,
  ScoreBadge,
  ScoreChip,
  Tag,
  useTone,
} from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useCvmDocs, useRareEarths, useStock } from "@/lib/queries";
import { CvmDocList } from "@/components/cvm-docs";
import { StockSheetDetail } from "@/components/stock-sheet";
import {
  actionTone,
  checklistItem,
  confidenceLabel,
  currencySymbol,
  fmtCompact,
  fmtDate,
  fmtDateTime,
  fmtDayMonth,
  fmtDecimal,
  fmtMoney,
  fmtMoneyCompact,
  fmtPct,
  fmtPctAbs,
  fmtPrice,
  fmtRatio,
  fmtSigned,
  LINK_LABELS,
  pick,
  pickList,
  pickNum,
  pickText,
  posNegClass,
  quotesNote,
  recommendationLabel,
  sentimentTone,
  tradingStatus,
  trendStrengthLabel,
  type Analysis,
  type DailyBar,
  type MarketQuote,
} from "@/lib/shared";
import { radius, usePalette } from "@/theme";

/** Textos do relatório (cada cartão só aparece se houver conteúdo). Igual à web. */
const SECTIONS: { key: string; title: string }[] = [
  { key: "key_points", title: "Pontos-chave" },
  { key: "buy_reason", title: "Justificativa" },
  { key: "risk_warning", title: "Riscos" },
  { key: "short_term_outlook", title: "Curto prazo" },
  { key: "medium_term_outlook", title: "Médio prazo" },
  { key: "trend_analysis", title: "Tendência" },
  { key: "technical_analysis", title: "Análise técnica" },
  { key: "ma_analysis", title: "Médias móveis" },
  { key: "volume_analysis", title: "Volume" },
  { key: "pattern_analysis", title: "Padrões de candles" },
  { key: "fundamental_analysis", title: "Fundamentos" },
  { key: "company_highlights", title: "Destaques da empresa" },
  { key: "sector_position", title: "Setor" },
  { key: "news_summary", title: "Notícias" },
  { key: "market_sentiment", title: "Sentimento do mercado" },
  { key: "hot_topics", title: "Temas em alta" },
];

const ATTRIBUTION: { key: string; label: string }[] = [
  { key: "technical_indicators", label: "Técnicos" },
  { key: "fundamentals", label: "Fundamentos" },
  { key: "market_conditions", label: "Mercado" },
  { key: "news_sentiment", label: "Notícias" },
];

type KV = { label: string; value: string; cls?: string };

/** Tipo do papel pelo final do código da B3: 3 ON, 4/5/6 PN, 11 unit. */
function shareClass(code: string) {
  if (/11$/.test(code)) return "Unit";
  if (/3$/.test(code)) return "Ação ordinária";
  if (/[456]$/.test(code)) return "Ação preferencial";
  return "";
}

export default function StockScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const q = useStock(code);

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <BackBar />
      {q.isPending ? (
        <Loading paused={q.fetchStatus === "paused"} />
      ) : q.data === undefined ? (
        <Screen onRefresh={q.refetch} refreshing={q.isRefetching}>
          <ErrorState
            message={q.error instanceof ApiError && q.error.status === 404 ? `O código ${code} não foi encontrado na B3.` : q.error.message}
            onRetry={q.error instanceof ApiError && q.error.status === 404 ? undefined : q.refetch}
          />
        </Screen>
      ) : (
        <Screen onRefresh={q.refetch} refreshing={q.isRefetching} updatedAt={q.dataUpdatedAt} failed={q.isError}>
          {q.data.history.length === 0 && q.data.sheet ? (
            <StockSheetDetail sheet={q.data.sheet} market={q.data.market} />
          ) : (
            <Detail history={q.data.history} bars={q.data.bars} market={q.data.market} />
          )}
        </Screen>
      )}
    </View>
  );
}

function BackBar() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 12, backgroundColor: p.background, borderBottomWidth: 1, borderBottomColor: p.line }}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        accessibilityRole="button"
        hitSlop={10}
        style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 4 }}
      >
        <ArrowLeft size={16} color={p.muted} />
        <T size={14} color="muted">Voltar</T>
      </Pressable>
    </View>
  );
}

function Detail({ history, bars, market }: { history: Analysis[]; bars: DailyBar[]; market: MarketQuote[] }) {
  const p = usePalette();
  const status = tradingStatus();
  const latest = history[0];
  const raw = latest.raw_result ?? {};
  const D = "dashboard";
  const price = pickNum(raw, "current_price");
  const change = pickNum(raw, "change_pct");
  const prevClose = pickNum(raw, "market_snapshot.prev_close");
  const act = actionTone((pick(raw, "action") as string) ?? (pick(raw, "decision_type") as string));
  const isB3 = pick(raw, "currency") === "BRL";
  const dayAbs = price != null && prevClose != null ? price - prevClose : null;
  const dayLow = pickNum(raw, "market_snapshot.low");
  const dayHigh = pickNum(raw, "market_snapshot.high");
  const dayVolume = pickNum(raw, "market_snapshot.volume");
  const low52 = pickNum(raw, "technicals.low_52w");
  const high52 = pickNum(raw, "technicals.high_52w");
  const pos52 = rangePosition(low52, high52, price);
  const lastBarDate = bars.length ? bars[bars.length - 1].date : null;
  const tags = [pickText(raw, "fundamentals.sector"), isB3 ? shareClass(latest.code) : ""].filter(Boolean);

  // ---------- Pregão e indicadores
  const pregao: KV[] = [
    { label: "Abertura", value: fmtPrice(pickNum(raw, "market_snapshot.open")) },
    { label: "Máxima", value: fmtPrice(pickNum(raw, "market_snapshot.high")) },
    { label: "Mínima", value: fmtPrice(pickNum(raw, "market_snapshot.low")) },
    { label: "Fech. anterior", value: fmtPrice(prevClose) },
    { label: "Amplitude", value: fmtPctAbs(pickNum(raw, "market_snapshot.amplitude")) },
    { label: "Volume", value: fmtCompact(pickNum(raw, "market_snapshot.volume")) },
  ];
  const pp = `${D}.data_perspective.price_position`;
  const bias = pickNum(raw, `${pp}.bias_ma5`);
  const macd = pickNum(raw, "technicals.macd");
  const chg = (k: string) => pickNum(raw, `technicals.${k}`);
  const indicators: KV[] = [
    { label: "MM5", value: fmtPrice(pickNum(raw, `${pp}.ma5`)) },
    { label: "MM10", value: fmtPrice(pickNum(raw, `${pp}.ma10`)) },
    { label: "MM20", value: fmtPrice(pickNum(raw, `${pp}.ma20`)) },
    { label: "MM60", value: fmtPrice(chg("ma60")) },
    { label: "Desvio MM5", value: fmtPct(bias), cls: posNegClass(bias) },
    { label: "Força tendência", value: trendStrengthLabel(pickNum(raw, `${D}.data_perspective.trend_status.trend_score`)) },
    { label: "Suporte", value: fmtPrice(pickNum(raw, `${pp}.support_level`)) },
    { label: "Resistência", value: fmtPrice(pickNum(raw, `${pp}.resistance_level`)) },
    { label: "RSI 14", value: fmtDecimal(chg("rsi14")) },
    { label: "MACD", value: fmtSigned(macd), cls: posNegClass(macd) },
    {
      label: "Volume rel.",
      value: fmtRatio(pickNum(raw, "market_snapshot.volume_ratio") ?? pickNum(raw, `${D}.data_perspective.volume_analysis.volume_ratio`)),
    },
    { label: "Var. 5d", value: fmtPct(chg("chg_5d")), cls: posNegClass(chg("chg_5d")) },
    { label: "Var. 20d", value: fmtPct(chg("chg_20d")), cls: posNegClass(chg("chg_20d")) },
    { label: "Var. 60d", value: fmtPct(chg("chg_60d")), cls: posNegClass(chg("chg_60d")) },
    { label: "Máx. 52 sem.", value: fmtPrice(chg("high_52w")) },
    { label: "Mín. 52 sem.", value: fmtPrice(chg("low_52w")) },
  ].filter((i) => i.value !== "—");

  // ---------- Fundamentos e manchetes (análises da B3)
  const fundamentals: KV[] | null = pick(raw, "fundamentals")
    ? [
        { label: "Setor", value: pickText(raw, "fundamentals.sector") || "—" },
        { label: "Indústria", value: pickText(raw, "fundamentals.industry") || "—" },
        { label: "Valor de mercado", value: fmtMoneyCompact(pickNum(raw, "fundamentals.market_cap"), raw) },
        { label: "P/L", value: fmtPrice(pickNum(raw, "fundamentals.pe")) },
        { label: "P/L projetado", value: fmtPrice(pickNum(raw, "fundamentals.forward_pe")) },
        { label: "P/VP", value: fmtPrice(pickNum(raw, "fundamentals.pb")) },
        { label: "ROE", value: fmtPctAbs(pickNum(raw, "fundamentals.roe"), 1) },
        { label: "Dividend yield", value: fmtPctAbs(pickNum(raw, "fundamentals.dividend_yield")) },
        { label: "Consenso", value: recommendationLabel(pick(raw, "fundamentals.recommendation")) },
        { label: "Preço-alvo médio", value: fmtMoney(pickNum(raw, "fundamentals.target_mean"), raw) },
      ]
    : null;
  const news = (Array.isArray(pick(raw, "news")) ? (pick(raw, "news") as { title?: string; date?: string; publisher?: string }[]) : []).filter(
    (n) => n?.title,
  );

  // ---------- Plano
  const potential = price && latest.take_profit ? ((latest.take_profit - price) / price) * 100 : null;
  const riskToStop = price && latest.stop_loss ? ((latest.stop_loss - price) / price) * 100 : null;
  const rawScore = pickNum(raw, `${D}.decision_score_calibration.raw_score`);
  const adjusted = pickNum(raw, `${D}.decision_score_calibration.adjusted_score`);
  const scoreDelta = rawScore != null && adjusted != null && rawScore !== adjusted ? adjusted - rawScore : null;
  const sections = SECTIONS.map((s) => ({ ...s, text: pickText(raw, s.key) })).filter((s) => s.text);
  const sentiment = pickText(raw, `${D}.intelligence.sentiment_summary`);
  const limitations = pickList(raw, `${D}.phase_decision.data_limitations`);
  const oneLiner = pickText(raw, `${D}.core_conclusion.one_sentence`);
  const checklist = pickList(raw, `${D}.battle_plan.action_checklist`);
  const watch = pickList(raw, `${D}.phase_decision.watch_conditions`);
  const guardrail = pickText(raw, `${D}.decision_score_calibration.guardrail_reason`);

  return (
    <>
      {/* Cabeçalho */}
      <View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 12, rowGap: 4 }}>
          <T mono size={32} w={600} style={{ letterSpacing: -0.6 }} accessibilityRole="header">{latest.code}</T>
          <T size={16} color="muted">{latest.name}</T>
        </View>
        {tags.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
            {tags.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </View>
        )}
        <T size={12} color="muted" style={{ marginTop: 8 }}>
          Análise de <T size={12} mono color="muted">{fmtDateTime(latest.created_at)}</T>
          {pickText(raw, "model_used") ? (
            <>
              , gerada pelo modelo <T size={12} mono color="muted">{pickText(raw, "model_used")}</T>
            </>
          ) : null}
        </T>
      </View>

      {/* Preço, faixas e mercado */}
      <MarketPanel
        quotes={market}
        status={status}
        footnote={market.length ? `${quotesNote(market)}${status.open ? "" : ` O pregão reabre ${status.reopens}.`}` : undefined}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
          <View>
            <T size={12} color="muted">{lastBarDate ? `Fechamento de ${fmtDayMonth(lastBarDate)}` : "Último preço"}</T>
            <T mono size={30} w={600} style={{ marginTop: 6 }}>{fmtMoney(price, raw)}</T>
          </View>
          <View style={{ alignItems: "flex-end", gap: 6 }}>
            {change != null && <ChangeBadge value={change} />}
            {dayAbs != null && (
              <T mono size={12} color={posNegClass(dayAbs) || "muted"}>
                {dayAbs >= 0 ? "+" : "−"}
                {currencySymbol(raw)} {fmtPrice(Math.abs(dayAbs))} no dia
              </T>
            )}
          </View>
        </View>
        {(dayLow != null || low52 != null) && (
          <View style={{ gap: 16 }}>
            <RangeBar label="Faixa do dia" low={dayLow} high={dayHigh} value={price} aside={dayVolume != null ? `Vol. ${fmtCompact(dayVolume)}` : undefined} />
            <RangeBar label="Faixa de 52 semanas" low={low52} high={high52} value={price} aside={pos52 != null ? `${pos52}% da faixa` : undefined} />
          </View>
        )}
      </MarketPanel>

      {/* Conclusão */}
      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
          <ScoreBadge score={latest.sentiment_score} large showLabel caption="nota de 0 a 100" />
          <Pill tone={act.tone} size="md">{act.label}</Pill>
        </View>
        <View style={{ gap: 4 }}>
          <Inline label="Recomendação" text={latest.operation_advice ?? "—"} />
          <Inline label="Tendência" text={latest.trend_prediction ?? "—"} />
          <Inline label="Confiança" text={confidenceLabel(pick(raw, "confidence_level") as string)} />
        </View>
        {oneLiner ? (
          <View style={{ backgroundColor: p.surface2, borderRadius: radius.input, paddingHorizontal: 14, paddingVertical: 12 }}>
            <T size={17} w={500} lh={1.45}>{oneLiner}</T>
          </View>
        ) : null}
        {latest.analysis_summary ? <T size={14} color="muted" lh={1.65}>{latest.analysis_summary}</T> : null}
        <Advice title="Se você não tem a ação" text={pickText(raw, `${D}.core_conclusion.position_advice.no_position`)} />
        <Advice title="Se você já tem a ação" text={pickText(raw, `${D}.core_conclusion.position_advice.has_position`)} />
      </Card>

      {/* Pontos de entrada e saída */}
      <Card title="Pontos de entrada e saída" style={{ gap: 14 }}>
        <View style={{ gap: 10 }}>
          <Row>
            <MiniLevel label="Compra ideal" value={fmtPrice(latest.ideal_buy)} />
            <MiniLevel label="Compra secundária" value={fmtPrice(latest.secondary_buy)} />
          </Row>
          <Row>
            <MiniLevel label="Stop loss" value={fmtPrice(latest.stop_loss)} color="neg" />
            <MiniLevel label="Alvo" value={fmtPrice(latest.take_profit)} color="pos" />
          </Row>
        </View>
        {potential != null && riskToStop != null && riskToStop < 0 && potential > 0 ? (
          <RiskRewardBar riskPct={riskToStop} rewardPct={potential} />
        ) : (
          <View style={{ gap: 6 }}>
            <SpaceBetween label="Potencial até o alvo" value={fmtPct(potential)} cls={posNegClass(potential)} />
            <SpaceBetween label="Risco até o stop" value={fmtPct(riskToStop)} cls={posNegClass(riskToStop)} />
          </View>
        )}
        <Divider />
        <View style={{ gap: 10 }}>
          <Field label="Posição sugerida" text={pickText(raw, `${D}.battle_plan.position_strategy.suggested_position`)} />
          <Field label="Plano de entrada" text={pickText(raw, `${D}.battle_plan.position_strategy.entry_plan`)} />
          <Field label="Controle de risco" text={pickText(raw, `${D}.battle_plan.position_strategy.risk_control`)} />
        </View>
      </Card>

      {/* Gráfico */}
      <Card title={`Gráfico · ${bars.length} pregões`} aside={<ChartLegend />}>
        <PriceChart bars={bars} levels={{ target: latest.take_profit, entry: latest.ideal_buy, stop: latest.stop_loss }} />
      </Card>

      <Card title="Pregão">
        <KeyValues items={pregao} />
      </Card>
      {indicators.length > 0 && (
        <Card title="Indicadores">
          <KeyValues items={indicators} />
        </Card>
      )}

      {/* Checklist, agora, composição */}
      <Card title="Checklist da operação">
        {checklist.length ? (
          <View style={{ gap: 10 }}>
            {checklist.map((c) => (
              <ChecklistRow key={c} text={c} />
            ))}
          </View>
        ) : (
          <T size={13} color="muted">Sem checklist nesta análise.</T>
        )}
      </Card>

      <Card title="O que fazer agora">
        <View style={{ gap: 12 }}>
          <Field label="Ação imediata" text={pickText(raw, `${D}.phase_decision.immediate_action`)} />
          <Field label="Próxima checagem" text={pickText(raw, `${D}.phase_decision.next_check_time`)} />
          {watch.length > 0 && (
            <View style={{ gap: 6 }}>
              <T size={12} color="muted">Condições a acompanhar</T>
              <Bullets items={watch} />
            </View>
          )}
        </View>
      </Card>

      <Card title="Composição da nota">
        <View style={{ gap: 12 }}>
          {ATTRIBUTION.map(({ key, label }) => {
            const v = pickNum(raw, `${D}.signal_attribution.${key}`) ?? 0;
            return (
              <View key={key}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 5 }}>
                  <T size={13}>{label}</T>
                  <T size={13} mono color="muted">{v}%</T>
                </View>
                <View style={{ height: 6, borderRadius: 999, backgroundColor: p.surface2 }}>
                  <View style={{ height: 6, borderRadius: 999, backgroundColor: p.chartMa5, width: `${Math.min(100, Math.max(0, v))}%` }} />
                </View>
              </View>
            );
          })}
          <Divider />
          <InlineOptional label="Sinal mais forte de alta" text={pickText(raw, `${D}.signal_attribution.strongest_bullish_signal`)} />
          <InlineOptional label="Sinal mais forte de baixa" text={pickText(raw, `${D}.signal_attribution.strongest_bearish_signal`)} />
          {scoreDelta != null && (
            <T size={13} lh={1.45}>
              <T size={13} color="muted">Ajuste de nota: </T>
              <T size={13} mono w={600} color={posNegClass(scoreDelta) || undefined}>{fmtSigned(scoreDelta, 0)}</T>
              {guardrail ? ` por ${guardrail.replace(/\.$/, "").toLowerCase()}` : ""}
            </T>
          )}
        </View>
      </Card>

      {/* Fundamentos + manchetes */}
      {fundamentals && (
        <Card title="Fundamentos" aside={isB3 ? <Tag>B3</Tag> : undefined}>
          <View>
            {fundamentals.map((f) => (
              <View key={f.label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: p.line }}>
                <T size={13} color="muted">{f.label}</T>
                <T size={13} mono numberOfLines={1} style={{ flexShrink: 1, textAlign: "right" }}>{f.value}</T>
              </View>
            ))}
          </View>
        </Card>
      )}
      {news.length > 0 && (
        <Card title="Manchetes">
          {news.map((n, i) => (
            <View key={n.title} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: p.line }}>
              <T size={13} w={500} lh={1.4}>{n.title}</T>
              <T size={12} color="muted" style={{ marginTop: 3 }}>
                {n.date ? <T size={12} mono color="muted">{fmtDayMonth(n.date)}</T> : null}
                {n.date && n.publisher ? " · " : ""}
                {n.publisher}
              </T>
            </View>
          ))}
        </Card>
      )}

      {/* Notícias e resultados + catalisadores */}
      <Card title="Notícias e resultados">
        <View style={{ gap: 12 }}>
          <Field label="Últimas notícias" text={pickText(raw, `${D}.intelligence.latest_news`)} />
          {sentiment ? (
            <View style={{ gap: 6 }}>
              <T size={12} color="muted">Sentimento</T>
              <Pill tone={sentimentTone(sentiment).tone} size="sm">{sentimentTone(sentiment).label}</Pill>
              <T size={13} lh={1.55}>{sentiment}</T>
            </View>
          ) : null}
          <Field label="Perspectiva de resultados" text={pickText(raw, `${D}.intelligence.earnings_outlook`)} />
        </View>
      </Card>
      <Card title="Catalisadores e alertas">
        <View style={{ gap: 14 }}>
          <DotList title="Catalisadores positivos" items={pickList(raw, `${D}.intelligence.positive_catalysts`)} color={p.pos} />
          <DotList title="Alertas de risco" items={pickList(raw, `${D}.intelligence.risk_alerts`)} color={p.neg} />
          {limitations.length > 0 && (
            <>
              <Divider />
              <T size={12} color="muted">Limitações: {limitations.join("; ")}</T>
            </>
          )}
        </View>
      </Card>

      <RareEarthCard code={latest.code} />

      {/* Textos do relatório */}
      {sections.length > 0 && (
        <>
          <T size={16} w={600} style={{ marginTop: 4 }}>Textos do relatório</T>
          {sections.map((s) => (
            <Card key={s.key}>
              <T size={14} w={600} style={{ marginBottom: 8 }}>{s.title}</T>
              <T size={14} color="muted" lh={1.65}>{s.text}</T>
            </Card>
          ))}
        </>
      )}

      {/* Histórico */}
      <Card padded={false} title="Histórico de análises">
        {history.map((h) => (
          <View key={h.id}>
            <Divider />
            <View style={{ paddingVertical: 12, paddingHorizontal: 16, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <T mono size={13} style={{ width: 92 }}>{fmtDate(h.created_at)}</T>
                <ScoreChip score={h.sentiment_score} />
                <T size={13} numberOfLines={1} style={{ flex: 1 }}>{h.operation_advice ?? "—"}</T>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <HistCell label="Tendência" value={h.trend_prediction ?? "—"} sans flex={2} />
                <HistCell label="Compra" value={fmtPrice(h.ideal_buy)} />
                <HistCell label="Stop" value={fmtPrice(h.stop_loss)} color="neg" />
                <HistCell label="Alvo" value={fmtPrice(h.take_profit)} color="pos" />
              </View>
            </View>
          </View>
        ))}
      </Card>

      <CvmCard code={latest.code} />

      <Disclaimer>Conteúdo gerado por IA a partir de dados do Yahoo Finance. Não é recomendação de investimento.</Disclaimer>
    </>
  );
}

function ChangeBadge({ value }: { value: number }) {
  const t = useTone(value >= 0 ? "su" : "dn");
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
      <T mono size={13} w={600} color={t.fg}>{fmtPct(value)}</T>
    </View>
  );
}

function ChecklistRow({ text }: { text: string }) {
  const item = checklistItem(text);
  const t = useTone(item.tone);
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ width: 20, height: 20, borderRadius: 6, backgroundColor: t.bg, alignItems: "center", justifyContent: "center" }}>
        <T mono size={12} w={700} color={t.fg}>{item.glyph}</T>
      </View>
      <T size={13} lh={1.45} style={{ flex: 1 }}>{item.text}</T>
    </View>
  );
}

function Inline({ label, text }: { label: string; text: string }) {
  return (
    <T size={13}>
      <T size={13} color="muted">{label}: </T>
      {text}
    </T>
  );
}

function InlineOptional({ label, text }: { label: string; text: string }) {
  if (!text) return null;
  return (
    <T size={13} lh={1.45}>
      <T size={13} color="muted">{label}: </T>
      {text}
    </T>
  );
}

function Advice({ title, text }: { title: string; text: string }) {
  const p = usePalette();
  if (!text) return null;
  return (
    <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: radius.input, padding: 14 }}>
      <T size={12} w={600} color="muted" style={{ marginBottom: 6 }}>{title}</T>
      <T size={13} lh={1.55}>{text}</T>
    </View>
  );
}

function MiniLevel({ label, value, color }: { label: string; value: string; color?: "pos" | "neg" }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, borderWidth: 1, borderColor: p.line, borderRadius: radius.input, padding: 12 }}>
      <T size={11} color="muted">{label}</T>
      <T mono size={17} w={600} color={value === "—" ? undefined : color} style={{ marginTop: 4 }}>{value}</T>
    </View>
  );
}

function SpaceBetween({ label, value, cls }: { label: string; value: string; cls: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <T size={13} color="muted">{label}</T>
      <T size={13} mono w={600} color={cls || undefined}>{value}</T>
    </View>
  );
}

function KeyValues({ items }: { items: KV[] }) {
  const pairs: KV[][] = [];
  for (let i = 0; i < items.length; i += 2) pairs.push(items.slice(i, i + 2));
  return (
    <View style={{ gap: 8 }}>
      {pairs.map((pair) => (
        <View key={pair[0].label} style={{ flexDirection: "row", gap: 16 }}>
          {pair.map((i) => (
            <View key={i.label} style={{ flex: 1, flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <T size={13} color="muted" numberOfLines={1} style={{ flexShrink: 1 }}>{i.label}</T>
              <T size={13} mono color={i.cls || undefined}>{i.value}</T>
            </View>
          ))}
          {pair.length === 1 && <View style={{ flex: 1 }} />}
        </View>
      ))}
    </View>
  );
}

function DotList({ title, items, color }: { title: string; items: string[]; color: string }): ReactNode {
  return (
    <View>
      <T size={12} color="muted" style={{ marginBottom: 6 }}>{title}</T>
      {items.length ? <Bullets items={items} color={color} /> : <T size={13} color="muted">Nenhum identificado.</T>}
    </View>
  );
}

function HistCell({ label, value, color, sans, flex = 1 }: { label: string; value: string; color?: "pos" | "neg"; sans?: boolean; flex?: number }) {
  return (
    <View style={{ flex, minWidth: 0 }}>
      <T size={11} color="muted">{label}</T>
      <T size={12} mono={!sans} numberOfLines={1} color={color}>{value}</T>
    </View>
  );
}

/** Vínculos da ação com terras raras (mesma base da aba Terras). Some se não houver. */
/** Fatos relevantes e comunicados à CVM dos últimos 6 meses (some se a rota falhar). */
function CvmCard({ code }: { code: string }) {
  const q = useCvmDocs(code);
  if (!q.data) return null;
  return (
    <Card title="Comunicados à CVM · 6 meses">
      <CvmDocList docs={q.data.docs} />
    </Card>
  );
}

function RareEarthCard({ code }: { code: string }) {
  const q = useRareEarths();
  const company = q.data?.companies.find((c) => c.naB3 && c.ticker === code);
  if (!company) return null;
  return (
    <Card
      title="Terras raras"
      aside={
        <Pressable onPress={() => router.navigate("/terras-raras")} accessibilityRole="link" hitSlop={6}>
          <T size={12} color="muted" style={{ textDecorationLine: "underline" }}>Ver o ecossistema</T>
        </Pressable>
      }
    >
      <View style={{ gap: 10 }}>
        {company.links.map((l, i) => (
          <View key={i} style={{ gap: 2 }}>
            <T size={13} w={600}>
              {LINK_LABELS[l.tipo]}
              {l.elementos.length > 0 ? <T mono size={12} color="muted">  {l.elementos.join(" · ")}</T> : null}
            </T>
            <T size={13} color="muted" lh={1.5}>{l.detalhe}</T>
            <Pressable onPress={() => void Linking.openURL(l.fonte.url)} accessibilityRole="link" hitSlop={6}>
              <T size={12} style={{ textDecorationLine: "underline" }}>Fonte</T>
            </Pressable>
          </View>
        ))}
      </View>
    </Card>
  );
}
