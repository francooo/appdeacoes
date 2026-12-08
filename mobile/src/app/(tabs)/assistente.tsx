import { useLocalSearchParams } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Reanimated, { useAnimatedStyle } from "react-native-reanimated";
import { useTabBarHeight } from "@/components/tab-bar";
import { T } from "@/components/text";
import { Pill } from "@/components/ui";
import { api, type ChatTurn } from "@/lib/api";
import { useIsOnline } from "@/lib/offline";
import { fmtPrice, type Tone } from "@/lib/shared";
import { radius, usePalette } from "@/theme";

type Msg = ChatTurn & { check?: EntryCheck | null };

/** Resultado de verificar_entrada (calculado no servidor), para o cartão de números. */
type EntryCheck = {
  codigo: string;
  preco_informado: number;
  gatilho?: { situacao: string; chave?: string };
  zona?: { situacao: string; chave: string } | null;
  ganho_risco_a_este_preco: number | null;
  ganho_risco_minimo: number;
  plano: { gatilho_preco: number | null; entrada_maxima: number | null; stop: number | null; alvo_1: number | null; plano_do_fechamento_de: string | null };
};

const TRIGGER_TONE: Record<string, Tone> = { momento: "su", abaixo: "ne", esticada: "ne", sem_volume: "ne", aguardando: "ne", invalidado: "dn" };
const ZONE_TONE: Record<string, Tone> = { zona: "su", esticada: "ne", alvo: "ne", stop: "dn" };
const brl = (v: number | null | undefined) => (v == null ? "—" : `R$ ${fmtPrice(v)}`);

/**
 * Assistente de IA: a conversa fica só nesta tela (nada é salvo). As contas são
 * feitas no servidor com o mesmo código do Swing; a IA só explica.
 */
export default function AssistantScreen() {
  const pal = usePalette();
  const online = useIsOnline();
  const { codigo } = useLocalSearchParams<{ codigo?: string }>();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  // Aberto a partir da folha "Sobre a empresa": já começa a pergunta com o código
  // (ajuste de estado durante a renderização quando o parâmetro muda).
  const [seenCode, setSeenCode] = useState<string | undefined>(undefined);
  if (codigo !== seenCode) {
    setSeenCode(codigo);
    if (codigo) setText(`${codigo} está a R$ `);
  }

  const suggestions = [
    `${codigo ?? "EMBJ3"} está a R$ 111,20. Já posso entrar?`,
    `Qual a entrada máxima de ${codigo ?? "SLCE3"}?`,
  ];

  async function send(content: string) {
    const clean = content.trim();
    if (!clean || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: clean }];
    setMsgs(next);
    setText("");
    setError(null);
    setBusy(true);
    try {
      const r = await api.assistant(next.map(({ role, content: c }) => ({ role, content: c })));
      const checks = r.tools.filter((t) => t.name === "verificar_entrada").map((t) => t.result as EntryCheck);
      const check = [...checks].reverse().find((c) => c && typeof c.preco_informado === "number" && c.plano) ?? null;
      setMsgs([...next, { role: "assistant", content: r.reply, check }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro no assistente.");
      setMsgs(msgs);
      setText(clean);
    } finally {
      setBusy(false);
    }
  }

  // Teclado: a tela fica entre o cabeçalho e a barra de abas, e o teclado sobe do
  // fundo da tela cobrindo a barra de abas. Então o espaço a abrir embaixo é
  // altura do teclado − altura da barra de abas. Os dois valores vêm do sistema
  // (insets), sem medir posição de tela: o campo fica sempre colado no teclado.
  const tabBar = useTabBarHeight();
  const keyboard = useReanimatedKeyboardAnimation();
  const avoidKeyboard = useAnimatedStyle(() => ({ paddingBottom: Math.max(0, -keyboard.height.value - tabBar) }));

  return (
    <Reanimated.View style={[{ flex: 1, backgroundColor: pal.background }, avoidKeyboard]}>
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        // Quando o teclado abre a área encolhe: mantém a última mensagem à vista.
        onLayout={() => scrollRef.current?.scrollToEnd({ animated: false })}
        contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <T size={22} w={600}>Assistente</T>
        {msgs.length === 0 && (
          <View style={{ gap: 10 }}>
            <T size={13} color="muted" lh={1.5}>
              Informe o preço que você está vendo na corretora e pergunte se já dá para entrar. O assistente confere o
              gatilho, a zona de entrada e o ganho/risco com o plano do swing. As contas são do sistema; a IA só explica.
            </T>
            {suggestions.map((s) => (
              <Pressable
                key={s}
                onPress={() => void send(s)}
                disabled={!online}
                style={{ borderWidth: 1, borderColor: pal.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, alignSelf: "flex-start" }}
              >
                <T size={12}>{s}</T>
              </Pressable>
            ))}
          </View>
        )}
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <View key={i} style={{ alignSelf: "flex-end", maxWidth: "85%", backgroundColor: pal.foreground, borderRadius: radius.card, borderBottomRightRadius: 4, paddingHorizontal: 12, paddingVertical: 8 }}>
              <T size={14} color={pal.background}>{m.content}</T>
            </View>
          ) : (
            <View key={i} style={{ alignSelf: "flex-start", maxWidth: "94%", gap: 8 }}>
              {m.check ? <CheckCard c={m.check} /> : null}
              <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: radius.card, borderBottomLeftRadius: 4, paddingHorizontal: 12, paddingVertical: 9 }}>
                <T size={14} lh={1.5}>{m.content}</T>
              </View>
            </View>
          ),
        )}
        {busy && <T size={13} color="muted">Consultando o plano e calculando…</T>}
      </ScrollView>

      {!online && (
        <T size={13} color="muted" style={{ paddingHorizontal: 16, paddingBottom: 6 }}>O assistente precisa de conexão com a internet.</T>
      )}
      {error && <T size={13} color="neg" style={{ paddingHorizontal: 16, paddingBottom: 6 }}>{error}</T>}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: pal.line, backgroundColor: pal.surface }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Ex.: EMBJ3 está a 111,20. Posso entrar?"
          placeholderTextColor={pal.placeholder}
          multiline
          maxLength={2000}
          editable={online}
          accessibilityLabel="Pergunta ao assistente"
          style={{ flex: 1, minHeight: 44, maxHeight: 120, borderWidth: 1, borderColor: pal.line, borderRadius: radius.nav, paddingHorizontal: 12, paddingVertical: 10, color: pal.foreground, fontSize: 15 }}
        />
        <Pressable
          onPress={() => void send(text)}
          disabled={busy || !text.trim() || !online}
          accessibilityRole="button"
          style={{ height: 44, paddingHorizontal: 16, borderRadius: radius.nav, justifyContent: "center", backgroundColor: pal.brand, opacity: busy || !text.trim() || !online ? 0.5 : 1 }}
        >
          <T size={14} w={600} color="#ffffff">Enviar</T>
        </Pressable>
      </View>
      <T size={10} color="muted" style={{ textAlign: "center", paddingVertical: 4, backgroundColor: pal.surface }}>
        Conversa não é salva. Perguntas sobre a sua carteira enviam posições e preço médio à IA (Groq). Não é recomendação de investimento.
      </T>
    </Reanimated.View>
  );
}

function CheckCard({ c }: { c: EntryCheck }) {
  const pal = usePalette();
  const rr = c.ganho_risco_a_este_preco;
  const cells: [string, string, string?][] = [
    ["Gatilho", brl(c.plano.gatilho_preco)],
    ["Entrada até", brl(c.plano.entrada_maxima)],
    ["Stop", brl(c.plano.stop), "neg"],
    ["Alvo 1", brl(c.plano.alvo_1), "pos"],
    ["G/R a este preço", rr == null ? "—" : `${rr.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}×`, rr == null ? undefined : rr >= c.ganho_risco_minimo ? "pos" : "neg"],
  ];
  return (
    <View style={{ borderWidth: 1, borderColor: pal.line, borderRadius: radius.card, backgroundColor: pal.surface, padding: 12, gap: 8 }}>
      <T size={13}>
        <T mono size={13} w={600}>{c.codigo}</T>
        <T size={13} color="muted">{`  a ${brl(c.preco_informado)} (informado por você)`}</T>
      </T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {c.gatilho ? <Pill tone={TRIGGER_TONE[c.gatilho.chave ?? ""] ?? "ne"} size="sm">{`Gatilho: ${c.gatilho.situacao}`}</Pill> : null}
        {c.zona ? <Pill tone={ZONE_TONE[c.zona.chave] ?? "ne"} size="sm">{c.zona.situacao}</Pill> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 6 }}>
        {cells.map(([label, value, color]) => (
          <View key={label} style={{ width: "33%" }}>
            <T size={11} color="muted">{label}</T>
            <T mono size={13} color={color}>{value}</T>
          </View>
        ))}
      </View>
      {c.plano.plano_do_fechamento_de ? (
        <T size={11} color="muted">{`Plano com o fechamento de ${c.plano.plano_do_fechamento_de.split("-").reverse().slice(0, 2).join("/")}.`}</T>
      ) : null}
    </View>
  );
}
