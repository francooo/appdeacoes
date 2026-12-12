import { useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Reanimated, { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T } from "@/components/text";
import { Pill } from "@/components/ui";
import { router } from "expo-router";
import { api, type ChatTurn, type MemoryProposal, type ScreenContext } from "@/lib/api";
import { useIsOnline } from "@/lib/offline";
import { fmtPrice, type Tone } from "@/lib/shared";
import { radius, usePalette } from "@/theme";

type Msg = ChatTurn & { check?: EntryCheck | null; proposals?: MemoryProposal[] };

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

const SCREEN_LABEL: Record<string, string> = { painel: "Painel", swing: "Swing", carteira: "Carteira", "terras-raras": "Terras Raras", acao: "Ação", buscar: "Buscar" };

const SUGGESTIONS: Record<string, (code?: string) => string[]> = {
  carteira: (c) => ["Como está minha carteira?", c ? `O que significa a faixa da ${c}?` : "O que significa a barra de faixas?", "Alguma ação minha chegou no alvo ou no stop?"],
  swing: () => ["Quais ações estão no momento de entrada?", "Quais a IA manda operar hoje?", "O que é G/R?"],
  "terras-raras": () => ["Quais empresas da B3 têm ligação com terras raras?", "Para que serve o disprósio?"],
  acao: (c) => [`${c ?? "Essa ação"} está a R$ . Já posso entrar?`, `O que faz a empresa ${c ?? ""}?`.trim()],
  painel: () => ["Como está o Ibovespa hoje?", "Quanto está a Selic e o CDI?", "XPML11 compensa contra o CDI?"],
};

/**
 * Painel do assistente (aberto pelo botão flutuante). A conversa fica só na
 * memória do app (nada é salvo). As contas são feitas no servidor; a IA só explica.
 */
export function AssistantPanel({ initialCode, context, onClose }: { initialCode?: string; context?: ScreenContext; onClose: () => void }) {
  const pal = usePalette();
  const online = useIsOnline();
  const insets = useSafeAreaInsets();
  const codigo = initialCode;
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

  const code = codigo ?? context?.codigo;
  const suggestions = (SUGGESTIONS[context?.tela ?? ""] ?? (() => [`${code ?? "EMBJ3"} está a R$ 111,20. Já posso entrar?`, "Como está minha carteira?"]))(code);

  async function send(content: string) {
    const clean = content.trim();
    if (!clean || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: clean }];
    setMsgs(next);
    setText("");
    setError(null);
    setBusy(true);
    try {
      const r = await api.assistant(next.map(({ role, content: c }) => ({ role, content: c })), context);
      const checks = r.tools.filter((t) => t.name === "verificar_entrada").map((t) => t.result as EntryCheck);
      const check = [...checks].reverse().find((c) => c && typeof c.preco_informado === "number" && c.plano) ?? null;
      const proposals = r.tools
        .filter((t) => t.name === "propor_memoria")
        .map((t) => (t.result as { proposta?: MemoryProposal } | null)?.proposta)
        .filter((x): x is MemoryProposal => !!x && typeof x.texto === "string");
      setMsgs([...next, { role: "assistant", content: r.reply, check, proposals }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro no assistente.");
      setMsgs(msgs);
      setText(clean);
    } finally {
      setBusy(false);
    }
  }

  // Teclado: o painel cobre a tela inteira (até a borda de baixo), então o espaço a
  // abrir embaixo é a própria altura do teclado (vinda dos insets do sistema); sem
  // teclado, respeita a área segura de baixo.
  const keyboard = useReanimatedKeyboardAnimation();
  const bottomInset = insets.bottom;
  const avoidKeyboard = useAnimatedStyle(() => ({ paddingBottom: Math.max(bottomInset, -keyboard.height.value) }));

  return (
    <Reanimated.View style={[{ flex: 1, backgroundColor: pal.background, paddingTop: insets.top }, avoidKeyboard]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: pal.line }}>
        <View style={{ flex: 1 }}>
          <T size={17} w={600}>Assistente</T>
          <T size={12} color="muted">
            {context ? `Você está em: ${SCREEN_LABEL[context.tela] ?? context.tela}${context.codigo ? ` · ${context.codigo}` : ""}` : "Pergunte sobre qualquer parte do app"}
          </T>
        </View>
        <Pressable
          onPress={() => {
            onClose();
            router.push("/memoria");
          }}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Memória do assistente"
        >
          <T size={14} color="muted">Memória</T>
        </Pressable>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Fechar o assistente">
          <T size={14} w={600}>Fechar</T>
        </Pressable>
      </View>
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        // Quando o teclado abre a área encolhe: mantém a última mensagem à vista.
        onLayout={() => scrollRef.current?.scrollToEnd({ animated: false })}
        contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        {msgs.length === 0 && (
          <View style={{ gap: 10 }}>
            <T size={13} color="muted" lh={1.5}>
              Pergunte sobre o app (swing, carteira, painel, terras raras, empresas) e também sobre ações do mundo, ETFs,
              REITs, FIIs, juros, inflação, notícias e conceitos como imposto e P/VP. Para saber se pode entrar, informe o
              preço que está vendo na corretora. As contas são do sistema; a IA só explica.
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
              {m.proposals?.map((x) => <ProposalCard key={x.texto} p={x} />)}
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
        A conversa não é salva. Fatos aprovados na memória e, nas perguntas sobre a carteira, posições e preço médio vão à IA (Groq). Não é recomendação de investimento.
      </T>
    </Reanimated.View>
  );
}

const MEMORY_LABEL: Record<MemoryProposal["tipo"], string> = { perfil: "Perfil", objetivo: "Objetivo", preferencia: "Preferência", interesse: "Interesse" };

/** Cartão "Guardar isto?": grava o fato só com o toque do usuário. */
function ProposalCard({ p }: { p: MemoryProposal }) {
  const pal = usePalette();
  const [state, setState] = useState<"idle" | "saving" | "saved" | "discarded">("idle");
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setState("saving");
    setError(null);
    try {
      await api.addMemory(p);
      setState("saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível guardar.");
      setState("idle");
    }
  }

  if (state === "discarded") return null;
  return (
    <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: pal.line, borderRadius: radius.card, backgroundColor: pal.surface, padding: 12, gap: 6 }}>
      <T size={11} w={600} color="muted">{`GUARDAR ISTO? · ${(MEMORY_LABEL[p.tipo] ?? p.tipo).toUpperCase()}`}</T>
      <T size={14}>{p.texto}</T>
      {state === "saved" ? (
        <T size={13} color="pos">Guardado. Veja ou revogue em Memória.</T>
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => void save()}
            disabled={state === "saving"}
            accessibilityRole="button"
            style={{ backgroundColor: pal.brand, borderRadius: radius.nav, paddingVertical: 7, paddingHorizontal: 14, opacity: state === "saving" ? 0.6 : 1 }}
          >
            <T size={13} w={600} color="#ffffff">{state === "saving" ? "Guardando…" : "Guardar"}</T>
          </Pressable>
          <Pressable
            onPress={() => setState("discarded")}
            disabled={state === "saving"}
            accessibilityRole="button"
            style={{ borderWidth: 1, borderColor: pal.line, borderRadius: radius.nav, paddingVertical: 7, paddingHorizontal: 14 }}
          >
            <T size={13} w={500}>Descartar</T>
          </Pressable>
        </View>
      )}
      {error ? <T size={12} color="neg">{error}</T> : null}
    </View>
  );
}

function CheckCard({ c }: { c: EntryCheck }) {
  const pal = usePalette();
  const rr = typeof c.ganho_risco_a_este_preco === "number" ? c.ganho_risco_a_este_preco : null;
  const closeDate = typeof c.plano.plano_do_fechamento_de === "string" ? c.plano.plano_do_fechamento_de : null;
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
      {closeDate ? (
        <T size={11} color="muted">{`Plano com o fechamento de ${closeDate.split("-").reverse().slice(0, 2).join("/")}.`}</T>
      ) : null}
    </View>
  );
}
