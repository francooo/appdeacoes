import { useState, type ComponentProps, type ReactNode } from "react";
import { Alert, Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Loading, Screen } from "@/components/layout";
import { CvmDocItem } from "@/components/cvm-docs";
import { InfoTip } from "@/components/market";
import { T } from "@/components/text";
import { Card, Disclaimer, EmptyState, ErrorState, PageTitle, Pill } from "@/components/ui";
import { api, type PlanInput, type Portfolio, type TradeInput } from "@/lib/api";
import { usePortfolio, usePortfolioMutation } from "@/lib/queries";
import {
  buysSummary,
  docsFor,
  fmtIsoDay,
  fmtPct,
  fmtPrice,
  brlText,
  centsText,
  GLOSSARY as G,
  holdingExplanation,
  maskCents,
  PLAN_ORIGIN_LABELS,
  posNegClass,
  RANGE52_LABELS,
  RANGE52_TONES,
  range52Explanation,
  rangeExplanation,
  resultExplanation,
  type CvmDocument,
  type PositionView,
} from "@/lib/shared";
import { radius, usePalette } from "@/theme";

const brl = (v: number | null | undefined) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};
const brlSigned = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}R$ ${fmtPrice(Math.abs(v))}`);
const todayBRT = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
/** Texto da máscara de reais ("1.234,56") → número; vazio → null. */
const toNum = (s: string) => maskCents(s).value;
/** Aplica a máscara (vírgula automática: 1766 → 17,66) ao digitar. */
const masked = (set: (s: string) => void) => (s: string) => set(maskCents(s).text);

type Form =
  | { kind: "trade"; code?: string; side: "compra" | "venda"; maxQty?: number }
  | { kind: "plan"; position: PositionView }
  | null;

export default function PortfolioScreen() {
  const q = usePortfolio();
  const [form, setForm] = useState<Form>(null);
  const [showHistory, setShowHistory] = useState(false);

  if (q.isPending) return <Loading paused={q.fetchStatus === "paused"} />;
  if (q.data === undefined) {
    return (
      <Screen onRefresh={q.refetch} refreshing={q.isRefetching}>
        <ErrorState message={q.error.message} onRetry={q.refetch} />
      </Screen>
    );
  }
  const data = q.data;
  const t = data.totals;

  return (
    <>
      <Screen onRefresh={q.refetch} refreshing={q.isRefetching} updatedAt={q.dataUpdatedAt} failed={q.isError}>
        <PageTitle title="Carteira" subtitle="Suas operações e o que o plano manda fazer agora. Cotação ~15 min atrasada." />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Total label="Investido" value={brl(t.invested)} />
          <Total label="Valor agora" value={brl(t.marketValue)} />
          <Total label="Em aberto" value={brlSigned(t.openResult)} color={posNegClass(t.openResult)} />
          <Total label="Realizado" value={brlSigned(t.realized)} color={posNegClass(t.realized)} />
        </View>
        <PrimaryButton label="Nova operação" onPress={() => setForm({ kind: "trade", side: "compra" })} />

        {data.open.length === 0 ? (
          <EmptyState title="Nenhuma ação em carteira">
            Lance a sua primeira compra em &quot;Nova operação&quot;. O sistema cria o stop e os alvos e passa a dizer quando realizar, vender ou reforçar.
          </EmptyState>
        ) : (
          data.open.map((p) => (
            <PositionCard
              key={p.code}
              p={p}
              lastDoc={docsFor(p.code, data.docs ?? [])[0]}
              onSell={() => setForm({ kind: "trade", code: p.code, side: "venda", maxQty: p.qty })}
              onBuy={() => setForm({ kind: "trade", code: p.code, side: "compra" })}
              onPlan={() => setForm({ kind: "plan", position: p })}
            />
          ))
        )}

        {data.trades.length > 0 && (
          <Card title="Histórico" aside={
            <Pressable onPress={() => setShowHistory((v) => !v)} hitSlop={8}>
              <T size={12} style={{ textDecorationLine: "underline" }}>{showHistory ? "Esconder" : `Ver ${data.trades.length} lançamentos`}</T>
            </Pressable>
          }>
            {showHistory ? <History data={data} /> : <T size={12} color="muted">Compras e vendas lançadas, com a opção de anular.</T>}
          </Card>
        )}

        {data.closed.length > 0 && (
          <Card title="Encerradas">
            <View style={{ gap: 8 }}>
              {data.closed.map((c) => (
                <View key={c.code} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <T mono size={13} w={600}>{c.code}</T>
                  <T mono size={13} color={posNegClass(c.realized) || undefined}>{brlSigned(c.realized)}</T>
                </View>
              ))}
            </View>
          </Card>
        )}

        <Disclaimer>
          Orientações por regras fixas sobre o plano de cada ação, com cotação de cerca de 15 minutos de atraso. Não substituem a ordem de stop na corretora. Não é recomendação de investimento.
        </Disclaimer>
      </Screen>

      <Modal visible={form !== null} transparent animationType="fade" onRequestClose={() => setForm(null)} statusBarTranslucent>
        {form?.kind === "trade" && <TradeForm init={form} onClose={() => setForm(null)} />}
        {form?.kind === "plan" && <PlanForm p={form.position} onClose={() => setForm(null)} />}
      </Modal>
    </>
  );
}

function Total({ label, value, color }: { label: string; value: string; color?: string }) {
  const p = usePalette();
  return (
    <View style={{ flexGrow: 1, flexBasis: "45%", borderWidth: 1, borderColor: p.line, borderRadius: radius.nav, padding: 10, backgroundColor: p.surface }}>
      <T size={11} color="muted">{label}</T>
      <T mono size={15} w={600} color={color || undefined}>{value}</T>
    </View>
  );
}

function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => ({ backgroundColor: pressed ? p.brandPressed : p.brand, borderRadius: radius.nav, paddingVertical: 12, alignItems: "center", opacity: disabled ? 0.6 : 1 })}
    >
      <T size={14} w={600} color="#ffffff">{label}</T>
    </Pressable>
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button">
      <T size={13} w={600} style={{ textDecorationLine: "underline" }}>{label}</T>
    </Pressable>
  );
}

function PositionCard({
  p,
  lastDoc,
  onSell,
  onBuy,
  onPlan,
}: {
  p: PositionView;
  lastDoc?: CvmDocument;
  onSell: () => void;
  onBuy: () => void;
  onPlan: () => void;
}) {
  const pal = usePalette();
  const s = p.status;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <T mono size={18} w={600}>{p.code}</T>
          <T size={12} color="muted">{`${p.qty.toLocaleString("pt-BR")} ações · médio ${brl(p.avgPrice)}`}</T>
          {(p.buys?.length ?? 0) > 1 ? <T size={11} color="muted">{`${p.buys.length} compras: ${buysSummary(p.buys)}`}</T> : null}
          {p.plan ? <T size={11} color="muted">{PLAN_ORIGIN_LABELS[p.plan.origem]}</T> : null}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <T mono size={15} w={600}>{brl(p.price)}</T>
          <InfoTip text={resultExplanation(p)} plain>
            <T mono size={12} color={posNegClass(p.openResult) || undefined}>{`${brlSigned(p.openResult)} (${fmtPct(p.openResultPct)})`}</T>
          </InfoTip>
        </View>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <InfoTip text={s.detail} plain>
          <Pill tone={s.tone} size="md">{s.label}</Pill>
        </InfoTip>
        <InfoTip text={G.cartOrientacao} size={11}>Como funciona</InfoTip>
      </View>
      <T size={12} color="muted" lh={1.5}>{s.detail}</T>

      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <InfoTip text={G.cartFaixas} size={11}>Faixas</InfoTip>
          <InfoTip text={rangeExplanation(p)} size={11}>Onde o preço está</InfoTip>
        </View>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: pal.line, overflow: "visible" }}>
          {s.progress != null && (
            <View
              style={{
                position: "absolute",
                top: -4,
                left: `${s.progress * 100}%`,
                marginLeft: -7,
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: pal.foreground,
                borderWidth: 2,
                borderColor: pal.surface,
              }}
            />
          )}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Level label="Stop" hint={G.cartStop} value={brl(p.plan?.stop)} color="neg" />
          <Level label="Alvo 1" hint={G.cartAlvo1} value={brl(p.plan?.alvo1)} color="pos" center />
          <Level label="Alvo 2" hint={G.cartAlvo2} value={brl(p.plan?.alvo2)} color="pos" right />
        </View>
      </View>

      {p.range52 ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <InfoTip text={G.cart52} size={11}>52 semanas</InfoTip>
          <InfoTip text={range52Explanation(p.code, p.price, p.range52)} plain>
            <T mono size={12} color="muted">{`mín. ${brl(p.range52.min)} · máx. ${brl(p.range52.max)}`}</T>
          </InfoTip>
          {p.range52.evento ? <Pill tone={RANGE52_TONES[p.range52.evento]}>{RANGE52_LABELS[p.range52.evento]}</Pill> : null}
        </View>
      ) : null}

      <InfoTip text={holdingExplanation(p)} plain>
      <T size={12} color="muted">
        {p.tradingDays != null ? `${p.tradingDays} pregões (${(p.weeks ?? 0).toLocaleString("pt-BR")} semanas)` : "—"}
        {p.plan ? ` de ${p.plan.prazo_pregoes} no plano` : ""}
        {s.next ? ` · ${s.next.label}: falta ${fmtPct(s.next.distPct, 1)}` : ""}
      </T>
      </InfoTip>

      {lastDoc ? (
        <View style={{ gap: 4, borderTopWidth: 1, borderTopColor: pal.line, paddingTop: 10 }}>
          <T size={11} color="muted">Último comunicado à CVM (30 dias)</T>
          <CvmDocItem d={lastDoc} />
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: 18, flexWrap: "wrap" }}>
        <Link label="Vender" onPress={onSell} />
        <Link label="Comprar mais" onPress={onBuy} />
        <Link label="Editar plano" onPress={onPlan} />
      </View>
    </Card>
  );
}

function Level({ label, hint, value, color, center, right }: { label: string; hint: string; value: string; color: string; center?: boolean; right?: boolean }) {
  return (
    <View style={{ alignItems: right ? "flex-end" : center ? "center" : "flex-start" }}>
      <InfoTip text={hint} size={10}>{label}</InfoTip>
      <T mono size={12} color={color}>{value}</T>
    </View>
  );
}

function History({ data }: { data: Portfolio }) {
  const revoke = usePortfolioMutation((id: number) => api.revokeTrade(id));
  return (
    <View style={{ gap: 10 }}>
      {[...data.trades].reverse().map((tr) => (
        <View key={tr.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, opacity: tr.revoked_at ? 0.45 : 1 }}>
          <View style={{ flex: 1 }}>
            <T size={13}>
              <T mono size={13} w={600}>{tr.code}</T>
              {`  ${tr.side === "compra" ? "Compra" : "Venda"} de ${tr.qty.toLocaleString("pt-BR")} a ${brl(tr.price)}`}
            </T>
            <T size={11} color="muted">{`${fmtIsoDay(tr.traded_at)}${tr.revoked_at ? " · anulado" : ""}${tr.note ? ` · ${tr.note}` : ""}`}</T>
          </View>
          {!tr.revoked_at && (
            <Link
              label="Anular"
              onPress={() =>
                Alert.alert("Anular lançamento?", `A ${tr.side} de ${tr.qty} ${tr.code} fica no histórico como anulada.`, [
                  { text: "Cancelar", style: "cancel" },
                  {
                    text: "Anular",
                    style: "destructive",
                    onPress: () => revoke.mutate(tr.id, { onError: (e) => Alert.alert("Não foi possível anular", e.message) }),
                  },
                ])
              }
            />
          )}
        </View>
      ))}
    </View>
  );
}

/** Painel do formulário no ALTO da tela: o teclado (que sobe de baixo) nunca o cobre. */
function TopSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)" }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 12, paddingBottom: 24 }}>
        <View style={{ backgroundColor: p.surface, borderRadius: radius.card, borderWidth: 1, borderColor: p.line, padding: 16, gap: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T size={16} w={600}>{title}</T>
            <Link label="Fechar" onPress={onClose} />
          </View>
          {children}
        </View>
      </ScrollView>
      <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Fechar" />
    </View>
  );
}

function Input({ label, value, onValue, ...rest }: { label: string; value: string; onValue: (v: string) => void } & Omit<Partial<ComponentProps<typeof TextInput>>, "value" | "onChange">) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, minWidth: 130, gap: 4 }}>
      <T size={12} w={500}>{label}</T>
      <TextInput
        value={value}
        onChangeText={onValue}
        placeholderTextColor={p.placeholder}
        style={{ borderWidth: 1, borderColor: p.line, borderRadius: radius.nav, paddingHorizontal: 10, paddingVertical: 9, color: p.foreground, fontSize: 15 }}
        {...rest}
      />
    </View>
  );
}

function TradeForm({ init, onClose }: { init: { code?: string; side: "compra" | "venda"; maxQty?: number }; onClose: () => void }) {
  const p = usePalette();
  const [code, setCode] = useState(init.code ?? "");
  const [side, setSide] = useState(init.side);
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");
  const [date, setDate] = useState(todayBRT());
  const [note, setNote] = useState("");
  const save = usePortfolioMutation((t: TradeInput) => api.addTrade(t));
  const n = Number(qty);
  const pv = toNum(price);
  const total = Number.isInteger(n) && n > 0 && pv ? n * pv : null;
  const submit = () =>
    save.mutate(
      { code: code.trim().toUpperCase(), side, qty: Number(qty), price: toNum(price) ?? 0, traded_at: date.trim(), note: note.trim() || undefined },
      { onSuccess: onClose },
    );
  return (
    <TopSheet title={init.code && init.side === "venda" ? `Vender ${init.code}` : "Nova operação"} onClose={onClose}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {(["compra", "venda"] as const).map((s) => (
          <Pressable
            key={s}
            onPress={() => setSide(s)}
            style={{ flex: 1, paddingVertical: 8, alignItems: "center", borderRadius: radius.nav, borderWidth: 1, borderColor: side === s ? p.foreground : p.line }}
          >
            <T size={13} w={side === s ? 600 : 400}>{s === "compra" ? "Compra" : "Venda"}</T>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Input label="Ação" value={code} onValue={setCode} editable={!init.code} autoCapitalize="characters" placeholder="PETR4" maxLength={7} autoFocus={!init.code} />
        <Input label={init.maxQty ? `Quantidade (tem ${init.maxQty})` : "Quantidade"} value={qty} onValue={setQty} keyboardType="number-pad" autoFocus={Boolean(init.code)} />
        <Input label="Preço (R$)" value={price} onValue={masked(setPrice)} keyboardType="number-pad" placeholder="21,50" />
        <Input label="Data (AAAA-MM-DD)" value={date} onValue={setDate} maxLength={10} />
      </View>
      <Input label="Observação (opcional)" value={note} onValue={setNote} maxLength={300} />
      <T size={11} color="muted">A vírgula do preço entra sozinha: digite 1766 para R$ 17,66.</T>
      {save.error ? <T size={13} color="neg">{save.error.message}</T> : null}
      <PrimaryButton
        label={
          save.isPending
            ? "Salvando…"
            : total != null
              ? `Salvar ${side} de ${n.toLocaleString("pt-BR")} × ${brlText(pv ?? 0)} = ${brlText(total)}`
              : "Salvar operação"
        }
        onPress={submit}
        disabled={save.isPending}
      />
      <T size={11} color="muted">Na primeira compra o sistema cria as faixas: o plano do swing, se a ação estiver nele hoje, ou pela volatilidade.</T>
    </TopSheet>
  );
}

function PlanForm({ p, onClose }: { p: PositionView; onClose: () => void }) {
  const [stop, setStop] = useState(centsText(p.plan?.stop));
  const [a1, setA1] = useState(centsText(p.plan?.alvo1));
  const [a2, setA2] = useState(centsText(p.plan?.alvo2));
  const [prazo, setPrazo] = useState(String(p.plan?.prazo_pregoes ?? 15));
  const save = usePortfolioMutation((x: PlanInput) => api.updatePlan(p.code, x));
  const recalc = usePortfolioMutation(() => api.refreshPlan(p.code));
  const error = save.error ?? recalc.error;
  return (
    <TopSheet title={`Plano de ${p.code}`} onClose={onClose}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Input label="Stop (R$)" value={stop} onValue={masked(setStop)} keyboardType="number-pad" />
        <Input label="Alvo 1 (R$)" value={a1} onValue={masked(setA1)} keyboardType="number-pad" />
        <Input label="Alvo 2 (R$)" value={a2} onValue={masked(setA2)} keyboardType="number-pad" />
        <Input label="Prazo (pregões)" value={prazo} onValue={setPrazo} keyboardType="number-pad" />
      </View>
      {error ? <T size={13} color="neg">{error.message}</T> : null}
      <PrimaryButton
        label={save.isPending ? "Salvando…" : "Salvar plano"}
        disabled={save.isPending}
        onPress={() => save.mutate({ stop: toNum(stop), alvo1: toNum(a1), alvo2: toNum(a2), prazo_pregoes: Number(prazo) || 15 }, { onSuccess: onClose })}
      />
      <Link label={recalc.isPending ? "Recalculando…" : "Recalcular sugerido (swing ou volatilidade)"} onPress={() => recalc.mutate(undefined, { onSuccess: onClose })} />
    </TopSheet>
  );
}
