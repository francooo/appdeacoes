import { router, Stack, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft } from "@/components/icons";
import { InfoTip } from "@/components/market";
import { T } from "@/components/text";
import { Bullets, Card, Disclaimer, Divider, ErrorState, Pill, Row } from "@/components/ui";
import { useReview, useReviewRefresh } from "@/lib/queries";
import {
  compareRows,
  fmtIsoDay,
  fmtPct,
  fmtPctAbs,
  fmtPrice,
  GLOSSARY as G,
  posNegClass,
  RISK_INFO,
  THESIS_LABEL,
  type PositionReview,
} from "@/lib/shared";
import { radius, usePalette } from "@/theme";

const brl = (v: number | null | undefined) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};

/** Revisão da posição: o que mudou desde a primeira compra (mesmos blocos da web). */
export default function ReviewScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { code } = useLocalSearchParams<{ code: string }>();
  const q = useReview(code);
  const refresh = useReviewRefresh(code);
  const review = q.data?.review;

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: p.line, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/carteira"))}
          accessibilityRole="button"
          hitSlop={10}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 4 }}
        >
          <ArrowLeft size={16} color={p.muted} />
          <T size={14} color="muted">Voltar</T>
        </Pressable>
        {review ? (
          <Pressable onPress={() => refresh.mutate()} disabled={refresh.isPending} hitSlop={10} accessibilityRole="button">
            <T size={13} w={600} style={{ textDecorationLine: "underline" }}>{refresh.isPending ? "Gerando…" : "Atualizar"}</T>
          </Pressable>
        ) : null}
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 90 }}>
        <View style={{ gap: 2 }}>
          <T size={12} color="muted">Revisão da posição · o que mudou desde a sua compra</T>
          <T mono size={26} w={600}>{code}</T>
        </View>
        {q.isPending ? (
          <View style={{ gap: 10, alignItems: "center", marginTop: 24 }}>
            <ActivityIndicator color={p.brand} />
            <T size={13} color="muted" style={{ textAlign: "center" }}>Comparando o dia da compra com hoje e pedindo a leitura da IA… (até 1 minuto)</T>
          </View>
        ) : !review ? (
          <ErrorState message={q.error?.message ?? "Não foi possível gerar a revisão."} onRetry={q.refetch} />
        ) : (
          <Body r={review} />
        )}
        {refresh.error ? <T size={13} color="neg">{refresh.error.message}</T> : null}
      </ScrollView>
    </View>
  );
}

function Body({ r }: { r: PositionReview }) {
  const pal = usePalette();
  const risk = RISK_INFO[r.risk];
  const p = r.period;
  return (
    <>
      <Card style={{ gap: 10 }}>
        <InfoTip text={G.riscoManter} plain>
          <Pill tone={risk.tone} size="md">{risk.label}</Pill>
        </InfoTip>
        <T size={12} color="muted">
          {`Revisão de ${fmtIsoDay(r.reviewDate)} · 1ª compra em ${fmtIsoDay(r.openedAt)} · médio ${brl(r.avgPrice)} · agora ${brl(r.price)}`}
        </T>
        {r.ai ? (
          <T size={15} lh={1.55}>{r.ai.resumo}</T>
        ) : (
          <T size={13} color="muted">A leitura da IA não respondeu; o risco é o das regras do sistema.</T>
        )}
      </Card>

      {r.signals.length > 0 && (
        <Card title="Sinais do sistema" style={{ gap: 8 }}>
          {r.signals.map((s) => (
            <View key={s.key} style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ marginTop: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: s.level === "alto" ? pal.neg : s.level === "medio" ? pal.muted : pal.pos }} />
              <T size={13} lh={1.5} style={{ flex: 1 }}>{s.text}</T>
            </View>
          ))}
        </Card>
      )}

      <Card title={`Na compra (${fmtIsoDay(r.compra.date)}) × hoje`}>
        {compareRows(r.compra, r.hoje).map((row, i) => (
          <View key={row.key}>
            {i > 0 && <Divider />}
            <View style={{ paddingVertical: 8, gap: 2 }}>
              {row.key === "rs" ? <InfoTip text={G.forcaRelativa} size={12}>{row.label}</InfoTip> : <T size={12} color="muted">{row.label}</T>}
              <T size={13} mono color="muted">{`Na compra: ${row.then}`}</T>
              <T size={13} mono color={row.better == null ? undefined : row.better ? "pos" : "neg"}>
                {`Hoje: ${row.better == null ? "" : row.better ? "▲ " : "▼ "}${row.now}`}
              </T>
            </View>
          </View>
        ))}
      </Card>

      <Card title="Seus aportes contra o preço de agora">
        {r.aportes.map((a, i) => (
          <View key={`${a.date}-${i}`}>
            {i > 0 && <Divider />}
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 7 }}>
              <View style={{ flex: 1 }}>
                <T size={13} mono>{`${fmtIsoDay(a.date)} · ${a.qty} × ${brl(a.price)}`}</T>
                {a.trendThen ? <T size={11} color="muted">{`No dia: ${a.trendThen}${a.rsiThen != null ? `, RSI ${Math.round(a.rsiThen)}` : ""}`}</T> : null}
              </View>
              <T size={13} mono color={posNegClass(a.resultPct) || undefined}>{`${fmtPct(a.resultPct)}\n${brl(a.result)}`}</T>
            </View>
          </View>
        ))}
      </Card>

      <Card title={`No meio do caminho (${fmtIsoDay(p.from)} → ${fmtIsoDay(p.to)})`} style={{ gap: 10 }}>
        <Row gap={8}>
          <Mini label={r.code} value={fmtPct(p.stockChg)} color={posNegClass(p.stockChg)} />
          <Mini label="Ibovespa" value={fmtPct(p.ibovChg)} color={posNegClass(p.ibovChg)} />
        </Row>
        <Row gap={8}>
          <Mini label="CDI (estimado)" value={fmtPct(p.cdiChg)} />
          <Mini label="Maior queda" value={fmtPct(p.maxDrawdown)} color="neg" />
        </Row>
        {p.selicThen != null || p.selicNow != null ? (
          <T size={13} color="muted">
            {p.selicThen === p.selicNow ? `Selic sem mudança: ${fmtPctAbs(p.selicNow)} a.a.` : `Selic: ${fmtPctAbs(p.selicThen)} → ${fmtPctAbs(p.selicNow)} a.a.`}
          </T>
        ) : null}
        {p.dividends.length > 0 ? (
          <T size={13}>{`Proventos no período: ${p.dividends.map((d) => `${brl(d.value)} em ${fmtIsoDay(d.date)}`).join("; ")}.`}</T>
        ) : null}
        {p.docs.length > 0 ? (
          <View style={{ gap: 4 }}>
            <T size={12} color="muted">Fatos relevantes e comunicados à CVM</T>
            {p.docs.map((d) => (
              <T key={d.link} size={13} style={{ textDecorationLine: "underline" }} onPress={() => void Linking.openURL(d.link)}>
                {`${fmtIsoDay(d.data)} · ${d.assunto ?? d.categoria}`}
              </T>
            ))}
          </View>
        ) : (
          <T size={13} color="muted">Nenhum fato relevante ou comunicado à CVM no período.</T>
        )}
        {p.news.length > 0 ? (
          <View style={{ gap: 4 }}>
            <T size={12} color="muted">Notícias</T>
            {p.news.map((n) => (
              <T key={n.link} size={13} style={{ textDecorationLine: "underline" }} onPress={() => void Linking.openURL(n.link)}>
                {`${n.titulo}${n.veiculo ? ` · ${n.veiculo}` : ""}`}
              </T>
            ))}
          </View>
        ) : null}
      </Card>

      <Card title="Tese da compra" style={{ gap: 6 }}>
        {r.thesis ? (
          <>
            <T size={12} color="muted">
              {`Swing de ${fmtIsoDay(r.thesis.date)}: ${r.thesis.setup ?? "setup não registrado"}, nota ${r.thesis.score ?? "—"}. Hoje: ${r.thesis.nowInRanking ? `no ranking, nota ${r.thesis.nowScore ?? "—"}` : "fora do ranking"}.`}
            </T>
            {r.thesis.tese ? <T size={13} lh={1.5}>{r.thesis.tese}</T> : null}
            {r.ai ? <T size={13} w={600}>{THESIS_LABEL[r.ai.tese_original_vale]}</T> : null}
          </>
        ) : (
          <T size={13} color="muted">Compra sem tese registrada do swing.</T>
        )}
      </Card>

      {r.ai ? (
        <Card title="O que mudou" style={{ gap: 10 }}>
          <Section title="Para pior" items={r.ai.mudou_para_pior} color={pal.neg} />
          <Section title="Para melhor" items={r.ai.mudou_para_melhor} color={pal.pos} />
          <Section title="Seguiu igual" items={r.ai.seguiu_igual} color={pal.muted} />
          <Section title="O que vigiar" items={r.ai.o_que_vigiar} color={pal.foreground} />
        </Card>
      ) : null}

      {r.fundamentals ? (
        <Card title="Fundamentos (Yahoo Finance)" style={{ gap: 6 }}>
          <T size={13} mono>
            {[
              `P/L ${r.fundamentals.pe?.toFixed(1).replace(".", ",") ?? "—"}`,
              `P/VP ${r.fundamentals.pb?.toFixed(2).replace(".", ",") ?? "—"}`,
              `ROE ${fmtPctAbs(r.fundamentals.roe, 1)}`,
              `DY 12m ${fmtPctAbs(r.fundamentals.dy12)}`,
            ].join(" · ")}
          </T>
          {r.prevFundamentals ? (
            <T size={12} color="muted">
              {`Na revisão de ${fmtIsoDay(r.prevFundamentals.date)}: P/L ${r.prevFundamentals.pe?.toFixed(1).replace(".", ",") ?? "—"} · P/VP ${r.prevFundamentals.pb?.toFixed(2).replace(".", ",") ?? "—"} · ROE ${fmtPctAbs(r.prevFundamentals.roe, 1)}`}
            </T>
          ) : null}
          <T size={11} color="muted">Não existe foto dos fundamentos no dia da compra: a comparação é com a revisão anterior, quando houver.</T>
        </Card>
      ) : null}

      <Disclaimer>
        Comparação por regras fixas e leitura gerada por IA (Groq; os dados desta posição são enviados a ela). Preços do Yahoo Finance com cerca de 15 minutos de atraso. Não é recomendação de compra ou venda.
      </Disclaimer>
    </>
  );
}

function Mini({ label, value, color }: { label: string; value: string; color?: string }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, borderWidth: 1, borderColor: p.line, borderRadius: radius.input, padding: 10 }}>
      <T size={11} color="muted">{label}</T>
      <T mono size={15} w={600} color={color || undefined} style={{ marginTop: 4 }}>{value}</T>
    </View>
  );
}

function Section({ title, items, color }: { title: string; items: string[]; color: string }) {
  if (!items.length) return null;
  return (
    <View style={{ gap: 4 }}>
      <T size={12} w={600} color="muted">{title}</T>
      <Bullets items={items} color={color} />
    </View>
  );
}
