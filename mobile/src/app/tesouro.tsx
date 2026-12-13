import { router, Stack } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft } from "@/components/icons";
import { InfoTip } from "@/components/market";
import { T } from "@/components/text";
import { Card, Disclaimer, EmptyState, ErrorState, Kpi, KpiValue, Pill } from "@/components/ui";
import { useTesouro } from "@/lib/queries";
import {
  fmtIsoDay,
  fmtPrice,
  fmtTesouroRate,
  GLOSSARY as G,
  groupTesouro,
  tesouroExplanation,
  tesouroMinimum,
  tesouroSignal,
  type TesouroTitle,
} from "@/lib/shared";
import { usePalette } from "@/theme";

const pct = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);

/** Tesouro Direto: Selic, CDI e IPCA e os títulos do dia, agrupados por tipo. */
export default function TesouroScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const q = useTesouro();
  const groups = q.data ? groupTesouro(q.data.titles) : [];
  const day = q.data?.titles[0]?.data ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: p.line }}>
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
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 90 }}>
        <View style={{ gap: 4 }}>
          <T size={22} w={700}>Tesouro Direto</T>
          <T size={13} color="muted" lh={1.5}>
            {day ? `Taxas da manhã de ${fmtIsoDay(day)} (Tesouro Transparente, arquivo oficial).` : "Taxas oficiais do Tesouro Transparente."}
          </T>
        </View>

        {q.isPending ? (
          <ActivityIndicator color={p.brand} style={{ marginTop: 24 }} />
        ) : q.data === undefined ? (
          <ErrorState message={q.error?.message ?? "Não foi possível carregar."} onRetry={q.refetch} />
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Kpi label="Selic" hint={G.tdSelic}>
                <KpiValue>{pct(q.data.rates.selic)}</KpiValue>
              </Kpi>
              <Kpi label="CDI" hint={G.tdCdi}>
                <KpiValue>{pct(q.data.rates.cdi)}</KpiValue>
              </Kpi>
              <Kpi label="IPCA 12m" hint={G.tdIpca}>
                <KpiValue>{pct(q.data.rates.ipca12m)}</KpiValue>
              </Kpi>
            </View>

            {groups.length === 0 ? (
              <EmptyState title="Sem taxas carregadas ainda">
                O workflow “Tesouro Direto · taxas do dia” carrega as taxas todo dia útil às 11h.
              </EmptyState>
            ) : (
              groups.map((g) => (
                <Card key={g.key} title={g.label} style={{ gap: 10 }}>
                  <T size={12} color="muted" lh={1.5}>{g.hint}</T>
                  {g.titles.map((t) => (
                    <TitleRow key={`${t.tipo}-${t.vencimento}`} t={t} />
                  ))}
                </Card>
              ))
            )}
          </>
        )}

        <Disclaimer>
          Taxas de referência do arquivo oficial do Tesouro Transparente, atualizado todo dia útil com o dia anterior: o preço no site do
          Tesouro muda ao longo do dia e nem todo título da lista está à venda. Selic, CDI e IPCA: Banco Central. Não é recomendação de
          investimento.
        </Disclaimer>
      </ScrollView>
    </View>
  );
}

function TitleRow({ t }: { t: TesouroTitle }) {
  const p = usePalette();
  const sig = tesouroSignal(t);
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: p.line, paddingTop: 10, gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <InfoTip text={tesouroExplanation(t)} plain>
          <T size={14} w={600}>{`${t.tipo.replace("Tesouro ", "")} ${t.vencimento.slice(0, 4)}`}</T>
        </InfoTip>
        <T mono size={14} w={600}>{fmtTesouroRate(t.tipo, t.taxa_compra)}</T>
      </View>
      <T size={12} color="muted">
        {`Vence ${fmtIsoDay(t.vencimento)} · título R$ ${fmtPrice(t.pu_compra)} · mínimo R$ ${fmtPrice(tesouroMinimum(t.pu_compra))}`}
      </T>
      <T size={12} color="muted">{`12 meses: ${pct(t.min12m)} – ${pct(t.max12m)}`}</T>
      {sig ? (
        <View style={{ flexDirection: "row" }}>
          <InfoTip text={G.tdSinal} plain>
            <Pill tone={sig.tone} size="sm">{sig.label}</Pill>
          </InfoTip>
        </View>
      ) : null}
    </View>
  );
}
