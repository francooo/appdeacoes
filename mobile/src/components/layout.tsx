import { useState, type ReactNode } from "react";
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/lib/session";
import { tradingStatus } from "@/lib/shared";
import { radius, usePalette } from "@/theme";
import { Logo, LogOut } from "./icons";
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
  const { user, signOut } = useSession();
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
        <Pressable onPress={() => setMenu(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)" }}>
          <View
            style={{
              position: "absolute",
              top: insets.top + 54,
              right: 16,
              minWidth: 220,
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
        </Pressable>
      </Modal>
    </View>
  );
}

/** Conteúdo rolável das telas, com "puxar para atualizar". */
export function Screen({
  children,
  refreshing = false,
  onRefresh,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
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
      {children}
    </ScrollView>
  );
}

export function Loading() {
  const p = usePalette();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: p.background, padding: 40 }}>
      <ActivityIndicator color={p.muted} />
    </View>
  );
}
