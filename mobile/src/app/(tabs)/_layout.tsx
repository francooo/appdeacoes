import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chat, Gem, Grid, TrendUp, Wallet } from "@/components/icons";
import { AppHeader } from "@/components/layout";
import { TAB_BAR_BASE } from "@/components/tab-bar";
import { fonts, usePalette } from "@/theme";

/** Abas das telas logadas: Painel, Swing, Carteira, Terras (raras) e Assistente; Buscar abre pela lupa do cabeçalho (equivale à navegação da web). */
export default function TabsLayout() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        header: () => <AppHeader />,
        sceneStyle: { backgroundColor: p.background },
        tabBarActiveTintColor: p.foreground,
        tabBarInactiveTintColor: p.muted,
        tabBarLabelStyle: { fontFamily: fonts.sans[500], fontSize: 11 },
        tabBarStyle: {
          backgroundColor: p.surface,
          borderTopColor: p.line,
          height: TAB_BAR_BASE + insets.bottom,
          paddingTop: 6,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Painel", tabBarIcon: ({ color, size }) => <Grid color={color as string} size={size - 2} /> }}
      />
      <Tabs.Screen
        name="swing"
        options={{ title: "Swing", tabBarIcon: ({ color, size }) => <TrendUp color={color as string} size={size - 2} /> }}
      />
      <Tabs.Screen
        name="carteira"
        options={{ title: "Carteira", tabBarIcon: ({ color, size }) => <Wallet color={color as string} size={size - 2} /> }}
      />
      <Tabs.Screen
        name="terras-raras"
        options={{ title: "Terras", tabBarIcon: ({ color, size }) => <Gem color={color as string} size={size - 2} /> }}
      />
      <Tabs.Screen
        name="assistente"
        options={{ title: "Assistente", tabBarIcon: ({ color, size }) => <Chat color={color as string} size={size - 2} /> }}
      />
      {/* Buscar sai da barra (lupa no cabeçalho), mas continua como rota. */}
      <Tabs.Screen name="buscar" options={{ title: "Buscar", href: null }} />
    </Tabs>
  );
}
