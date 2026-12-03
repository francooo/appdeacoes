import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, TextInput, View } from "react-native";
import { ChevronRight, Search } from "@/components/icons";
import { Loading, StaleBanner } from "@/components/layout";
import { T } from "@/components/text";
import { Divider, ErrorState, ScoreChip } from "@/components/ui";
import { useDashboard } from "@/lib/queries";
import { fmtMoney, fmtPct, pickNum, posNegClass } from "@/lib/shared";
import { fonts, radius, usePalette } from "@/theme";

/** "Ação" → "acao": busca sem acento e sem diferença de maiúsculas, como na web. */
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export default function SearchScreen() {
  const p = usePalette();
  const q = useDashboard();
  const [term, setTerm] = useState("");

  const results = useMemo(() => {
    const list = [...(q.data?.analyses ?? [])].sort((a, b) => a.code.localeCompare(b.code));
    const t = norm(term.trim());
    if (!t) return list;
    return list.filter((a) => norm(a.code).includes(t) || norm(a.name ?? "").includes(t));
  }, [q.data, term]);

  if (q.isPending) return <Loading paused={q.fetchStatus === "paused"} />;
  if (q.data === undefined) {
    return (
      <View style={{ flex: 1, padding: 16, backgroundColor: p.background }}>
        <ErrorState message={q.error.message} onRetry={q.refetch} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <View style={{ padding: 16, paddingBottom: 8, gap: 12 }}>
        <StaleBanner updatedAt={q.dataUpdatedAt} failed={q.isError} />
        <View style={{ justifyContent: "center" }}>
          <View style={{ position: "absolute", left: 12, zIndex: 1 }}>
            <Search size={16} color={p.muted} />
          </View>
          <TextInput
            value={term}
            onChangeText={setTerm}
            placeholder="Buscar ação, ex.: VALE3"
            placeholderTextColor={p.placeholder}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel="Buscar ação"
            onSubmitEditing={() => {
              if (results.length === 1) router.push({ pathname: "/acao/[code]", params: { code: results[0].code } });
            }}
            style={{
              height: 44,
              borderWidth: 1,
              borderColor: p.line,
              borderRadius: radius.input,
              backgroundColor: p.surface,
              color: p.foreground,
              paddingLeft: 36,
              paddingRight: 12,
              fontFamily: fonts.sans[400],
              fontSize: 15,
            }}
          />
        </View>
        <T size={12} color="muted" style={{ marginTop: -4 }}>
          {term.trim() ? `${results.length} ${results.length === 1 ? "resultado" : "resultados"}` : `${results.length} ações analisadas`}
        </T>
      </View>

      <FlatList
        data={results}
        keyExtractor={(a) => a.code}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 24 }}
        ItemSeparatorComponent={() => <Divider style={{ marginLeft: 16 }} />}
        ListEmptyComponent={
          <T size={13} color="muted" style={{ padding: 16 }}>
            Nenhuma ação encontrada para “{term.trim()}”.
          </T>
        }
        renderItem={({ item: a }) => {
          const price = pickNum(a.raw_result, "current_price");
          const change = pickNum(a.raw_result, "change_pct");
          return (
            <Pressable
              onPress={() => router.push({ pathname: "/acao/[code]", params: { code: a.code } })}
              accessibilityRole="link"
              accessibilityLabel={`${a.code}, ${a.name ?? ""}`}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 12,
                paddingHorizontal: 16,
                backgroundColor: pressed ? p.surface2 : "transparent",
              })}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <T mono size={15} w={600}>{a.code}</T>
                <T size={12} color="muted" numberOfLines={1}>{a.name}</T>
              </View>
              <ScoreChip score={a.sentiment_score} />
              <View style={{ alignItems: "flex-end", minWidth: 84 }}>
                <T mono size={13}>{fmtMoney(price, a.raw_result)}</T>
                <T mono size={12} color={posNegClass(change) || "muted"}>{fmtPct(change)}</T>
              </View>
              <ChevronRight size={16} color={p.muted} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}
