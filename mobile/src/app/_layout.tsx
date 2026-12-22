// Fontes importadas por peso: o índice do pacote embutiria todos os 18 pesos.
import { Geist_400Regular } from "@expo-google-fonts/geist/400Regular";
import { Geist_500Medium } from "@expo-google-fonts/geist/500Medium";
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold";
import { Geist_700Bold } from "@expo-google-fonts/geist/700Bold";
import { GeistMono_400Regular } from "@expo-google-fonts/geist-mono/400Regular";
import { GeistMono_500Medium } from "@expo-google-fonts/geist-mono/500Medium";
import { GeistMono_600SemiBold } from "@expo-google-fonts/geist-mono/600SemiBold";
import { GeistMono_700Bold } from "@expo-google-fonts/geist-mono/700Bold";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { useFonts } from "expo-font";
import * as Notifications from "expo-notifications";
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { useColorScheme } from "react-native";
import { LockScreen } from "@/components/lock";
import { reminderSupported } from "@/lib/daily-reminder";
import { CACHE_BUSTER, CACHE_MAX_AGE, persister } from "@/lib/offline";
import { SessionProvider, useSession } from "@/lib/session";
import { usePalette } from "@/theme";
import { KeyboardProvider } from "react-native-keyboard-controller";
// Define a tarefa de segundo plano da carteira no carregamento do app.
import "@/lib/portfolio-alerts";
import { AssistantFab } from "@/components/assistant-fab";
import { AssistantProvider } from "@/lib/assistant-context";
import { ErrorNotice } from "@/components/error-boundary";
import { reportClientError } from "@/lib/api";

SplashScreen.preventAutoHideAsync();

/**
 * Último recurso (Expo Router): um erro de exibição em qualquer tela mostra este aviso
 * em vez de fechar o app, e é registrado no servidor.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportClientError(error, "app");
  }, [error]);
  return (
    <ErrorNotice
      title="Algo deu errado"
      text="O erro foi registrado para correção. Toque para tentar de novo."
      action="Tentar de novo"
      onPress={() => void retry()}
    />
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    GeistMono_400Regular,
    GeistMono_500Medium,
    GeistMono_600SemiBold,
    GeistMono_700Bold,
  });
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // gcTime precisa cobrir o prazo do cache salvo, senão ele é descartado antes de ir ao disco.
        defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, gcTime: CACHE_MAX_AGE } },
      }),
  );

  if (!fontsLoaded) return null;
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: CACHE_MAX_AGE, buster: CACHE_BUSTER }}
    >
      {/* Mede o teclado de verdade: no Android edge-to-edge o sistema não empurra mais a tela. */}
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
        <SessionProvider>
          <AssistantProvider>
            <RootStack />
          </AssistantProvider>
        </SessionProvider>
      </KeyboardProvider>
    </PersistQueryClientProvider>
  );
}

/** Rotas protegidas: sem sessão só o login fica acessível; com sessão, o resto. */
function RootStack() {
  const scheme = useColorScheme();
  const p = usePalette();
  const { ready, locked, token } = useSession();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const base = scheme === "light" ? DefaultTheme : DarkTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, background: p.background, card: p.surface, text: p.foreground, border: p.line, primary: p.pos },
  };

  return (
    <ThemeProvider value={theme}>
      <StatusBar style={scheme === "light" ? "dark" : "light"} />
      {reminderSupported && <OpenFromReminder active={!!token && !locked} />}
      {locked ? (
        <LockScreen />
      ) : (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.background } }}>
          <Stack.Protected guard={!!token}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="acao/[code]" />
            <Stack.Screen name="memoria" />
            <Stack.Screen name="tesouro" />
            <Stack.Screen name="revisao/[code]" />
          </Stack.Protected>
          <Stack.Protected guard={!token}>
            <Stack.Screen name="login" />
          </Stack.Protected>
        </Stack>
      )}
      {/* Botão flutuante do assistente em todas as telas logadas (some no login e no bloqueio). */}
      {!!token && !locked && <AssistantFab />}
    </ThemeProvider>
  );
}

/** Toque no aviso diário: abre o Painel (depois do desbloqueio, se houver). Só no celular. */
function OpenFromReminder({ active }: { active: boolean }) {
  const response = Notifications.useLastNotificationResponse();
  const target = response?.notification.request.content.data?.url;
  useEffect(() => {
    if (active && target === "/") router.navigate("/");
    if (active && target === "/carteira") router.navigate("/carteira");
  }, [active, target, response]);
  return null;
}
