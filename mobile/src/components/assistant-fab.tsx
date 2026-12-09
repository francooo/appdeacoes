import { useGlobalSearchParams, useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, Keyboard, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AssistantPanel } from "@/components/assistant-panel";
import { ErrorBoundary, ErrorNotice } from "@/components/error-boundary";
import { Chat } from "@/components/icons";
import { useTabBarHeight } from "@/components/tab-bar";
import { T } from "@/components/text";
import type { ScreenContext } from "@/lib/api";
import { useAssistant } from "@/lib/assistant-context";
import { usePalette } from "@/theme";

/** Tela atual pelo caminho do expo-router: (tabs)/carteira → carteira; acao/[code] → ação + código. */
function useScreenContext(): ScreenContext | undefined {
  const segments = useSegments() as string[];
  const params = useGlobalSearchParams<{ code?: string }>();
  if (segments[0] === "acao" && params.code) return { tela: "acao", codigo: String(params.code).toUpperCase() };
  if (segments[0] === "(tabs)") {
    const tab = segments[1] ?? "index";
    if (tab === "index") return { tela: "painel" };
    if (["swing", "carteira", "terras-raras", "buscar"].includes(tab)) return { tela: tab };
  }
  return undefined;
}

/**
 * Botão flutuante do assistente em todas as telas logadas e o painel que ele abre.
 * O painel é uma camada da própria tela (View absoluta, sem Modal), para o ajuste
 * do teclado funcionar; fica montado depois da primeira abertura, então a conversa
 * continua ao fechar e reabrir. O Voltar do Android fecha o painel.
 */
export function AssistantFab() {
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const tabBar = useTabBarHeight();
  const segments = useSegments() as string[];
  const { visible, code, open, close } = useAssistant();
  const context = useScreenContext();
  const [mounted, setMounted] = useState(false);
  // Trocar a chave remonta o chat do zero (usado pelo "Recomeçar conversa").
  const [chatKey, setChatKey] = useState(0);
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      Keyboard.dismiss();
      close();
      return true;
    });
    return () => sub.remove();
  }, [visible, close]);

  const onTabs = segments[0] === "(tabs)";
  const bottom = (onTabs ? tabBar : insets.bottom) + 14;

  return (
    <>
      {!visible && (
        <Pressable
          onPress={() => open()}
          accessibilityRole="button"
          accessibilityLabel="Abrir o assistente"
          style={({ pressed }) => ({
            position: "absolute",
            right: 16,
            bottom,
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: pressed ? pal.brandPressed : pal.brand,
            alignItems: "center",
            justifyContent: "center",
            elevation: 6,
            shadowColor: "#000",
            shadowOpacity: 0.25,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 3 },
          })}
        >
          <Chat size={24} color="#ffffff" />
          <T size={9} w={600} color="#ffffff" style={{ marginTop: -1 }}>IA</T>
        </Pressable>
      )}
      {mounted && (
        <View style={[StyleSheet.absoluteFill, { display: visible ? "flex" : "none" }]} pointerEvents={visible ? "auto" : "none"}>
          {/* Um erro no chat fica só no painel: o app continua aberto. */}
          <ErrorBoundary
            key={chatKey}
            where="assistente"
            fallback={() => (
              <ErrorNotice
                title="O assistente teve um problema."
                text="O app continua funcionando. O erro foi registrado para correção."
                action="Recomeçar conversa"
                onPress={() => setChatKey((k) => k + 1)}
              />
            )}
          >
            <AssistantPanel
              initialCode={code}
              context={context}
              onClose={() => {
                Keyboard.dismiss();
                close();
              }}
            />
          </ErrorBoundary>
        </View>
      )}
    </>
  );
}
