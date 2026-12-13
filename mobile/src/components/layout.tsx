import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, Switch, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDailyReminder } from "@/lib/daily-reminder";
import { useIsOnline } from "@/lib/offline";
import { usePortfolioAlerts } from "@/lib/portfolio-alerts";
import { useSession } from "@/lib/session";
import { fmtDateTime, tradingStatus } from "@/lib/shared";
import { alpha, radius, usePalette } from "@/theme";
import { AlertCircle, Logo, LogOut, Search, WifiOff } from "./icons";
import { T } from "./text";
import { Divider, StatusDot } from "./ui";

/** Iniciais do nome (ou do e-mail): "Usuário Exemplo" → "UE". */
export function initials(nameOrEmail: string) {
  const base = nameOrEmail.includes("@") ? nameOrEmail.split("@")[0] : nameOrEmail;
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/** Cabeçalho das telas logadas: logo, status do pregão e avatar com o menu Sair. */
export function AppHeader() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const { user, signOut, biometric, setBiometric } = useSession();
  const reminder = useDailyReminder();
  const alerts = usePortfolioAlerts();
  const [menu, setMenu] = useState(false);
  const status = tradingStatus();
  const who = user?.name ?? user?.email ?? "";

  return (
    <View
      style={{
        paddingTop: insets.top + 8,
        paddingBottom: 10,
        paddingHorizontal: 16,
        backgroundColor: p.background,
        borderBottomWidth: 1,
        borderBottomColor: p.line,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      <Logo size={30} withName />
      <View style={{ flex: 1 }} />
      <Pressable onPress={() => router.push("/buscar")} accessibilityRole="button" accessibilityLabel="Buscar ação" hitSlop={10}>
        <Search size={20} color={p.foreground} />
      </Pressable>
      <StatusDot status={status} size={12} />
      <Pressable
        onPress={() => setMenu(true)}
        accessibilityRole="button"
        accessibilityLabel={`Conta de ${who}. Abrir menu`}
        hitSlop={8}
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: p.surface2,
          borderWidth: 1,
          borderColor: p.line,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <T size={11} w={600}>{initials(who)}</T>
      </Pressable>

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)} statusBarTranslucent>
        <View style={{ flex: 1 }}>
          {/* Fundo separado do painel: toques dentro do menu não o fecham. */}
          <Pressable
            onPress={() => setMenu(false)}
            accessibilityLabel="Fechar menu"
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.35)" }}
          />
          <View
            style={{
              position: "absolute",
              top: insets.top + 54,
              right: 16,
              // Largura fixa: sem ela, os textos que quebram linha eram medidos numa
              // largura e desenhados em outra, e o "Sair" vazava para fora do cartão.
              width: Math.min(300, screenW - 32),
              backgroundColor: p.surface,
              borderWidth: 1,
              borderColor: p.line,
              borderRadius: radius.input,
              padding: 6,
            }}
          >
            <View style={{ paddingHorizontal: 10, paddingVertical: 8 }}>
              {user?.name ? <T size={14} w={600}>{user.name}</T> : null}
              <T size={12} color="muted">{user?.email}</T>
            </View>
            <Divider style={{ marginVertical: 4 }} />
            {biometric.available && (
              <>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
                  <T size={14} w={500} style={{ flex: 1 }}>Desbloquear com {biometric.label}</T>
                  <Switch
                    value={biometric.enabled}
                    onValueChange={(v) => void setBiometric(v)}
                    accessibilityLabel={`Desbloquear com ${biometric.label}`}
                    trackColor={{ false: p.line, true: p.brand }}
                    thumbColor="#ffffff"
                  />
                </View>
                <Divider style={{ marginVertical: 4 }} />
              </>
            )}
            {reminder.supported && (
              <>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
                  <View style={{ flex: 1 }}>
                    <T size={14} w={500}>Aviso diário</T>
                    <T size={12} color={reminder.denied ? "neg" : "muted"}>
                      {reminder.denied ? "Permita notificações nos ajustes do celular." : "Dias úteis, às 19h"}
                    </T>
                  </View>
                  <Switch
                    value={reminder.enabled}
                    onValueChange={(v) => void reminder.set(v)}
                    accessibilityLabel="Aviso diário"
                    trackColor={{ false: p.line, true: p.brand }}
                    thumbColor="#ffffff"
                  />
                </View>
                <Divider style={{ marginVertical: 4 }} />
              </>
            )}
            {alerts.supported && (
              <>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
                  <View style={{ flex: 1 }}>
                    <T size={14} w={500}>Avisos da carteira</T>
                    <T size={12} color={alerts.denied ? "neg" : "muted"}>
                      {alerts.denied ? "Permita notificações nos ajustes do celular." : "Stop, alvos e reforço no pregão"}
                    </T>
                  </View>
                  <Switch
                    value={alerts.enabled}
                    onValueChange={(v) => void alerts.set(v)}
                    accessibilityLabel="Avisos da carteira"
                    trackColor={{ false: p.line, true: p.brand }}
                    thumbColor="#ffffff"
                  />
                </View>
                <Divider style={{ marginVertical: 4 }} />
              </>
            )}
            <Pressable
              onPress={() => {
                setMenu(false);
                router.push("/memoria");
              }}
              accessibilityRole="button"
              style={({ pressed }) => ({
                paddingHorizontal: 10,
                paddingVertical: 8,
                borderRadius: radius.nav,
                backgroundColor: pressed ? p.surface2 : "transparent",
              })}
            >
              <T size={14} w={500}>Memória do assistente</T>
              <T size={12} color="muted">O que ele sabe sobre você</T>
            </Pressable>
            <Pressable
              onPress={() => {
                setMenu(false);
                router.push("/tesouro");
              }}
              accessibilityRole="button"
              style={({ pressed }) => ({
                paddingHorizontal: 10,
                paddingVertical: 8,
                borderRadius: radius.nav,
                backgroundColor: pressed ? p.surface2 : "transparent",
              })}
            >
              <T size={14} w={500}>Tesouro Direto</T>
              <T size={12} color="muted">Taxas do dia e comparação com a média</T>
            </Pressable>
            <Divider style={{ marginVertical: 4 }} />
            <Pressable
              onPress={() => {
                setMenu(false);
                void signOut();
              }}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 10,
                paddingVertical: 10,
                borderRadius: radius.nav,
                backgroundColor: pressed ? p.surface2 : "transparent",
              })}
            >
              <LogOut size={16} color={p.foreground} />
              <T size={14} w={500}>Sair</T>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** "03/12/2026 18:42" → "03/12 18:42". */
const shortStamp = (ms: number) => fmtDateTime(new Date(ms).toISOString()).replace(/\/\d{4}/, "");

/**
 * Faixa de aviso quando a tela mostra dados salvos: sem internet, ou com a
 * última atualização falhando (servidor fora do ar).
 */
export function StaleBanner({ updatedAt, failed = false }: { updatedAt?: number; failed?: boolean }) {
  const p = usePalette();
  const online = useIsOnline();
  if (!updatedAt || (online && !failed)) return null;
  const fg = p.tone.ne.fg;
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: radius.input,
        borderWidth: 1,
        borderColor: alpha(p.tone.ne.bg, 0.4),
        backgroundColor: alpha(p.tone.ne.bg, 0.12),
      }}
    >
      {online ? <AlertCircle size={16} color={fg} /> : <WifiOff size={16} color={fg} />}
      <T size={13} w={500} color={fg} style={{ flex: 1 }}>
        {online ? "Não foi possível atualizar" : "Sem conexão"} · dados de {shortStamp(updatedAt)}
      </T>
    </View>
  );
}

/** Conteúdo rolável das telas, com "puxar para atualizar" e a faixa de dados salvos. */
export function Screen({
  children,
  refreshing = false,
  onRefresh,
  updatedAt,
  failed,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Quando os dados vieram (dataUpdatedAt do React Query); mostra a faixa se estiver offline. */
  updatedAt?: number;
  failed?: boolean;
}) {
  const p = usePalette();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.background }}
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 32 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={p.muted} colors={[p.brand]} /> : undefined
      }
    >
      <StaleBanner updatedAt={updatedAt} failed={failed} />
      {children}
    </ScrollView>
  );
}

/** Carregando. Sem internet e sem dados salvos, a busca fica pausada: explica em vez de girar. */
export function Loading({ paused = false }: { paused?: boolean }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: p.background, padding: 40, gap: 10 }}>
      {paused ? (
        <>
          <WifiOff size={28} color={p.muted} />
          <T w={600}>Sem conexão</T>
          <T size={13} color="muted" style={{ textAlign: "center" }}>
            Ainda não há dados salvos desta tela. Eles carregam sozinhos quando a internet voltar.
          </T>
        </>
      ) : (
        <ActivityIndicator color={p.muted} />
      )}
    </View>
  );
}
