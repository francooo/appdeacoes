import { router } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { InfoTip } from "@/components/market";
import { T } from "@/components/text";
import { Pill, ScoreChip, Tag } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAssistant } from "@/lib/assistant-context";
import { useCompany, useDashboard, useRareEarths } from "@/lib/queries";
import {
  companyFacts,
  fmtDayMonth,
  keyNumbers,
  pickSituation,
  sectorLabel,
  triggerState,
  verdictTone,
  type LiveQuote,
  type SwingPick,
} from "@/lib/shared";
import { radius, usePalette } from "@/theme";

type Ctx = { quote?: LiveQuote; day: string | null; marketOpen: boolean };

/**
 * Código da ação tocável: abre a folha "Sobre a empresa" (mesmo conteúdo do modal
 * da web). O perfil só é buscado com a folha aberta e fica no cache offline.
 */
export function CompanyCode({ p, size = 14, ...ctx }: { p: SwingPick; size?: number } & Ctx) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={8} accessibilityRole="button" accessibilityHint="Abre o resumo da empresa">
        <T mono size={size} w={600} style={{ textDecorationLine: "underline", textDecorationStyle: "dotted" }}>
          {p.code}
        </T>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        {open && <Sheet p={p} {...ctx} onClose={() => setOpen(false)} />}
      </Modal>
    </>
  );
}

function Sheet({ p, quote, day, marketOpen, onClose }: { p: SwingPick; onClose: () => void } & Ctx) {
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const q = useCompany(p.code, true);
  const assistant = useAssistant();
  const dashboard = useDashboard();
  const rare = useRareEarths();
  const profile = q.data?.profile ?? null;
  const notYet = q.error instanceof ApiError && q.error.status === 404;
  const hasAnalysis = dashboard.data?.analyses.some((a) => a.code === p.code) ?? false;
  const rareEarth = rare.data?.companies.some((c) => c.naB3 && c.ticker === p.code) ?? false;
  const st = pickSituation(p, quote?.price);
  const tg = triggerState(p, quote, day, marketOpen);
  const ai = p.ai;
  const sector = profile ? sectorLabel(profile) : null;
  const facts = profile ? companyFacts(profile.info) : null;

  return (
    <View style={{ flex: 1, justifyContent: "flex-end" }}>
      <Pressable onPress={onClose} accessibilityLabel="Fechar" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.5)" }]} />
      <View
        style={{
          maxHeight: "88%",
          backgroundColor: pal.surface,
          borderTopLeftRadius: radius.card + 4,
          borderTopRightRadius: radius.card + 4,
          borderWidth: 1,
          borderColor: pal.line,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: 16, paddingBottom: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <T mono size={22} w={600}>{p.code}</T>
              {rareEarth && (
                <Pressable onPress={() => { onClose(); router.navigate("/terras-raras"); }} accessibilityRole="link">
                  <Pill tone="up" size="sm">Terras raras</Pill>
                </Pressable>
              )}
            </View>
            <T size={14}>{profile?.info.name ?? p.name ?? ""}</T>
            {sector ? <T size={12} color="muted">{sector}</T> : null}
            {facts ? <T size={11} color="muted">{facts}</T> : null}
          </View>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Fechar">
            <T size={13} w={600}>Fechar</T>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 + insets.bottom, gap: 18 }}>
          {q.isPending && <T size={13} color="muted">Carregando dados da empresa…</T>}
          {notYet && (
            <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: radius.nav, padding: 10 }}>
              <T size={13} color="muted">Dados da empresa chegam na próxima análise diária.</T>
            </View>
          )}
          {q.isError && !notYet && !profile && <T size={13} color="neg">{q.error.message}</T>}

          {profile?.summary && (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <T size={14} w={600}>O que a empresa faz</T>
                <Tag>{`Resumo por IA · ${fmtDayMonth(profile.updated_at)}`}</Tag>
              </View>
              <T size={14} lh={1.55}>{profile.summary.o_que_faz}</T>
              {profile.summary.pontos.map((t, i) => (
                <View key={i} style={{ flexDirection: "row", gap: 8 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: pal.muted, marginTop: 7 }} />
                  <T size={13} lh={1.5} style={{ flex: 1 }}>{t}</T>
                </View>
              ))}
            </View>
          )}
          {profile && !profile.summary && profile.info.description ? (
            <View style={{ gap: 6 }}>
              <T size={14} w={600}>Descrição (Yahoo Finance, em inglês)</T>
              <T size={13} color="muted" lh={1.5}>{profile.info.description}</T>
            </View>
          ) : null}

          {profile && (
            <View style={{ gap: 8 }}>
              <T size={14} w={600}>Números-chave</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {keyNumbers(profile.info).map((k) => (
                  <View key={k.label} style={{ width: "48%", flexGrow: 1, borderWidth: 1, borderColor: pal.line, borderRadius: radius.nav, padding: 10 }}>
                    <InfoTip text={k.hint} size={11}>{k.label}</InfoTip>
                    <T mono size={14} style={{ marginTop: 2 }} color={k.tone === "dn" ? "neg" : k.tone === "su" ? "pos" : undefined}>
                      {k.value}
                    </T>
                  </View>
                ))}
              </View>
            </View>
          )}

          <View style={{ gap: 8 }}>
            <T size={14} w={600}>No swing hoje</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
              <ScoreChip score={p.score} />
              {p.setup ? <Tag>{p.setup}</Tag> : null}
              {ai?.veredito ? <Pill tone={verdictTone(ai.veredito)} size="sm">{`IA: ${ai.veredito}`}</Pill> : null}
              {tg ? (
                <InfoTip text={tg.detail} plain>
                  <Pill tone={tg.tone} size="sm">{`Gatilho: ${tg.label}`}</Pill>
                </InfoTip>
              ) : null}
              {st ? (
                <InfoTip text={st.detail} plain>
                  <Pill tone={st.tone} size="sm">{st.label}</Pill>
                </InfoTip>
              ) : null}
            </View>
            {ai?.tese ? (
              <T size={13} lh={1.5}>
                <T size={13} w={600}>Tese da IA: </T>
                {ai.tese}
              </T>
            ) : null}
            {ai?.riscos?.length ? (
              <View style={{ gap: 4 }}>
                <T size={13} w={600}>Riscos</T>
                {ai.riscos.map((r, i) => (
                  <View key={i} style={{ flexDirection: "row", gap: 8 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: pal.neg, marginTop: 7 }} />
                    <T size={13} lh={1.5} style={{ flex: 1 }}>{r}</T>
                  </View>
                ))}
              </View>
            ) : null}
            {ai?.news?.length ? (
              <View style={{ gap: 4 }}>
                <T size={13} w={600}>Notícias recentes</T>
                {ai.news.slice(0, 4).map((n, i) => (
                  <T key={i} size={12} color="muted" lh={1.5}>{n}</T>
                ))}
              </View>
            ) : null}
          </View>

          <View style={{ borderTopWidth: 1, borderTopColor: pal.line, paddingTop: 10, gap: 8 }}>
            {hasAnalysis && (
              <Pressable
                onPress={() => {
                  onClose();
                  router.push({ pathname: "/acao/[code]", params: { code: p.code } });
                }}
                accessibilityRole="link"
              >
                <T size={13} w={600} style={{ textDecorationLine: "underline" }}>Ver análise completa</T>
              </Pressable>
            )}
            <Pressable
              onPress={() => {
                onClose();
                assistant.open(p.code);
              }}
              accessibilityRole="link"
            >
              <T size={13} w={600} style={{ textDecorationLine: "underline" }}>Perguntar ao assistente</T>
            </Pressable>
            <T size={11} color="muted">Fonte: Yahoo Finance. Resumo e tese gerados por IA. Não é recomendação de investimento.</T>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
