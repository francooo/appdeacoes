import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/lib/session";
import { radius, usePalette } from "@/theme";
import { Logo } from "./icons";
import { T } from "./text";
import { initials } from "./layout";

/**
 * Tela de bloqueio ao abrir o app com a biometria ligada. Pede a digital ou o
 * rosto logo de início; se o usuário cancelar, pode tentar de novo ou entrar
 * com a senha (o que encerra a sessão salva).
 */
export function LockScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { user, biometric, unlock, signOut } = useSession();
  // Começa ocupado: o pedido de biometria abre sozinho ao montar a tela.
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);

  const finish = (ok: boolean) => {
    setBusy(false);
    if (!ok) setFailed(true);
  };
  const tryUnlock = () => {
    setBusy(true);
    void unlock().then(finish);
  };

  useEffect(() => {
    void unlock().then(finish);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const who = user?.name ?? user?.email ?? "";

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: p.background,
        paddingTop: insets.top + 48,
        paddingBottom: insets.bottom + 32,
        paddingHorizontal: 24,
        alignItems: "center",
        gap: 28,
      }}
    >
      <Logo size={56} />
      <View style={{ alignItems: "center", gap: 10, marginTop: 24 }}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: p.surface2,
            borderWidth: 1,
            borderColor: p.line,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <T size={18} w={600}>{initials(who)}</T>
        </View>
        {user?.name ? <T size={18} w={600}>{user.name}</T> : null}
        <T size={13} color="muted">{user?.email}</T>
      </View>

      <View style={{ flex: 1 }} />

      <View style={{ alignSelf: "stretch", gap: 12 }}>
        {failed && (
          <T size={13} color="muted" style={{ textAlign: "center" }} accessibilityRole="alert">
            Não foi possível confirmar. Tente de novo ou entre com a senha.
          </T>
        )}
        <Pressable
          onPress={tryUnlock}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy }}
          style={({ pressed }) => ({
            minHeight: 46,
            borderRadius: radius.input,
            backgroundColor: pressed ? p.brandPressed : p.brand,
            alignItems: "center",
            justifyContent: "center",
            opacity: busy ? 0.6 : 1,
          })}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <T size={15} w={600} color="#ffffff">Desbloquear com {biometric.label}</T>
          )}
        </Pressable>
        <Pressable
          onPress={() => void signOut()}
          accessibilityRole="button"
          style={({ pressed }) => ({
            minHeight: 44,
            borderRadius: radius.input,
            borderWidth: 1,
            borderColor: p.line,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? p.surface2 : "transparent",
          })}
        >
          <T size={14} w={500}>Entrar com a senha</T>
        </Pressable>
      </View>
    </View>
  );
}
