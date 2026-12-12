import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft } from "@/components/icons";
import { T } from "@/components/text";
import { api, type Memory, type MemoryType } from "@/lib/api";
import { radius, usePalette } from "@/theme";

const MEMORY_LABEL: Record<MemoryType, string> = { perfil: "Perfil", objetivo: "Objetivo", preferencia: "Preferência", interesse: "Interesse" };

/** "O que o assistente sabe sobre mim": interruptor da memória e fatos com revogação. */
export default function MemoryScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const [enabled, setEnabled] = useState(false);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [limit, setLimit] = useState(40);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Carrega uma vez ao abrir (o estado só muda quando a resposta chega).
  useEffect(() => {
    let alive = true;
    api
      .memories()
      .then((r) => {
        if (!alive) return;
        setEnabled(r.enabled);
        setMemories(r.memories);
        setLimit(r.limite);
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : "Não foi possível carregar."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally {
      setBusy(false);
    }
  }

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
          <T size={22} w={700}>Memória do assistente</T>
          <T size={13} color="muted" lh={1.5}>
            O que o assistente sabe sobre você. Só entram fatos que você aprovou no cartão &quot;Guardar isto?&quot;; as conversas não são guardadas.
          </T>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: p.line, borderRadius: radius.card, backgroundColor: p.surface, padding: 14 }}>
          <View style={{ flex: 1 }}>
            <T size={15} w={600}>Usar memória</T>
            <T size={12} color="muted">
              {enabled ? "Ligada: o assistente usa os fatos abaixo e pode propor novos." : "Desligada: o assistente não usa nem propõe fatos."}
            </T>
          </View>
          <Switch
            value={enabled}
            disabled={busy || loading}
            onValueChange={(v) =>
              void run(async () => {
                await api.setMemoryEnabled(v);
                setEnabled(v);
              })
            }
            accessibilityLabel="Usar memória"
            trackColor={{ false: p.line, true: p.brand }}
            thumbColor="#ffffff"
          />
        </View>

        {error && <T size={13} color="neg">{error}</T>}

        {loading ? (
          <ActivityIndicator color={p.muted} />
        ) : (
          <View style={{ gap: 8 }}>
            <T size={12} color="muted">{`Fatos guardados: ${memories.length} de ${limit}`}</T>
            {memories.length === 0 ? (
              <T size={14} color="muted" lh={1.5}>
                Nenhum fato ainda. Com a memória ligada, conte ao assistente algo como &quot;meu prazo é de 2 a 4 semanas&quot; e toque em Guardar.
              </T>
            ) : (
              memories.map((m) => (
                <View key={m.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: p.line, borderRadius: radius.card, padding: 12 }}>
                  <View style={{ flex: 1 }}>
                    <T size={11} w={600} color="muted">{(MEMORY_LABEL[m.tipo] ?? m.tipo).toUpperCase()}</T>
                    <T size={14}>{m.texto}</T>
                  </View>
                  <Pressable
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        await api.revokeMemory(m.id);
                        setMemories((ms) => ms.filter((x) => x.id !== m.id));
                      })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Revogar: ${m.texto}`}
                    hitSlop={8}
                    style={{ borderWidth: 1, borderColor: p.line, borderRadius: radius.nav, paddingVertical: 6, paddingHorizontal: 10 }}
                  >
                    <T size={13} w={500}>Revogar</T>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        )}

        <T size={12} color="muted" lh={1.5}>
          Com a memória ligada, os fatos guardados vão à IA (Groq) junto com cada pergunta. Revogar tira o fato das próximas respostas; ele fica só no histórico interno.
        </T>
      </ScrollView>
    </View>
  );
}
