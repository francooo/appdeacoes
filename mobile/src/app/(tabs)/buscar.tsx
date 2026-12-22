import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, TextInput, View } from "react-native";
import { ChevronRight, Search } from "@/components/icons";
import { Loading, StaleBanner } from "@/components/layout";
import { T } from "@/components/text";
import { Divider, ErrorState, ScoreChip, Tag } from "@/components/ui";
import { useDashboard, useTickers } from "@/lib/queries";
import { asB3Code, fmtMoney, fmtPct, pickNum, posNegClass, searchTickers, TICKER_TYPE_LABEL, type Analysis, type SearchHit } from "@/lib/shared";
import { fonts, radius, usePalette } from "@/theme";

type Item = { code: string; analysis?: Analysis; hit?: SearchHit };

const open = (code: string) => router.push({ pathname: "/acao/[code]", params: { code } });

/**
 * Busca: sem texto, lista as ações com análise da IA; com texto, procura em todo o
 * catálogo da B3 (ações, units, FIIs, ETFs), com as analisadas primeiro.
 */
export default function SearchScreen() {
  const p = usePalette();
  const q = useDashboard();
  const catalog = useTickers();
  const [term, setTerm] = useState("");

  const results = useMemo<Item[]>(() => {
    const analyses = q.data?.analyses ?? [];
    const byCode = new Map(analyses.map((a) => [a.code, a]));
    if (!term.trim()) return [...analyses].sort((a, b) => a.code.localeCompare(b.code)).map((a) => ({ code: a.code, analysis: a }));
    return searchTickers(term, catalog.data?.tickers ?? [], analyses, 40).map((h) => ({ code: h.code, analysis: byCode.get(h.code), hit: h }));
  }, [q.data, catalog.data, term]);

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
              const typed = asB3Code(term);
              if (typed && results[0]?.code !== typed) open(typed);
              else if (results.length >= 1 && term.trim()) open(results[0].code);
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
          {term.trim()
            ? catalog.isPending
              ? "Carregando a lista da B3…"
              : `${results.length} ${results.length === 1 ? "resultado" : "resultados"}`
            : `${results.length} ações com análise da IA · digite para buscar qualquer código da B3`}
        </T>
      </View>

      <FlatList
        data={results}
        keyExtractor={(a) => a.code}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 24 }}
        ItemSeparatorComponent={() => <Divider style={{ marginLeft: 16 }} />}
        ListEmptyComponent={
          asB3Code(term) ? (
            <Pressable onPress={() => open(asB3Code(term) as string)} accessibilityRole="link" style={{ padding: 16 }}>
              <T size={13} color="muted">
                {`${asB3Code(term)} não está na lista da B3 que temos. `}
                <T size={13} style={{ textDecorationLine: "underline" }}>Abrir mesmo assim</T>
              </T>
            </Pressable>
          ) : (
            <T size={13} color="muted" style={{ padding: 16 }}>
              Nenhuma ação encontrada para “{term.trim()}”.
            </T>
          )
        }
        renderItem={({ item }) => {
          const a = item.analysis;
          if (!a) return <CatalogRow hit={item.hit as SearchHit} />;
          const price = pickNum(a.raw_result, "current_price");
          const change = pickNum(a.raw_result, "change_pct");
          return (
            <Pressable
              onPress={() => open(a.code)}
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

/** Papel sem análise da IA: abre a ficha com os dados públicos do Yahoo. */
function CatalogRow({ hit }: { hit: SearchHit }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={() => open(hit.code)}
      accessibilityRole="link"
      accessibilityLabel={`${hit.code}, ${hit.name ?? ""}`}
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
        <T mono size={15} w={600}>{hit.code}</T>
        {hit.name ? <T size={12} color="muted" numberOfLines={1}>{hit.name}</T> : null}
      </View>
      <Tag>{hit.type ? TICKER_TYPE_LABEL[hit.type] : "B3"}</Tag>
      <ChevronRight size={16} color={p.muted} />
    </Pressable>
  );
}
