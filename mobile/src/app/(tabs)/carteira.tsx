import { useState, type ComponentProps, type ReactNode } from "react";
import { Alert, Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Loading, Screen } from "@/components/layout";
import { CvmDocItem } from "@/components/cvm-docs";
import { InfoTip } from "@/components/market";
import { T } from "@/components/text";
import { Card, Disclaimer, EmptyState, ErrorState, PageTitle, Pill } from "@/components/ui";
import { api, type CashInput, type PlanInput, type Portfolio, type TradeInput } from "@/lib/api";
import { usePortfolio, usePortfolioMutation, useRenewPreview, useTickers } from "@/lib/queries";
import {
  buysSummary,
  CASH_LABELS,
  cashDifference,
  cashDifferenceHint,
  cashEffect,
  docsFor,
  fmtIsoDay,
  fmtPct,
  fmtPrice,
  brlText,
  centsText,
  GLOSSARY as G,
  holdingExplanation,
  payerExplanation,
  type DividendPayer,
  type ReviewBadge,
  RISK_INFO,
  maskCents,
  PLAN_ORIGIN_LABELS,
  posNegClass,
  RANGE52_LABELS,
  RANGE52_TONES,
  range52Explanation,
  rangeExplanation,
  resultExplanation,
  searchTickers,
  TICKER_TYPE_LABEL,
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
  | { kind: "trade"; code?: string; side: "compra" | "venda"; maxQty?: number; defaultQty?: number }
  | { kind: "renew"; code: string }
  | { kind: "plan"; position: PositionView }
  | { kind: "cash" }
  | { kind: "check"; saldo: number }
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
          <Total label="Investido em ações" value={brl(t.invested)} />
          <Total label="Valor agora" value={brl(t.marketValue)} />
          <Total label="Em aberto" value={brlSigned(t.openResult)} color={posNegClass(t.openResult)} />
          <Total label="Realizado" value={brlSigned(t.realized)} color={posNegClass(t.realized)} />
        </View>
        <PrimaryButton label="Nova operação" onPress={() => setForm({ kind: "trade", side: "compra" })} />
        <CashCard data={data} onMove={() => setForm({ kind: "cash" })} onCheck={(saldo) => setForm({ kind: "check", saldo })} />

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
              payer={data.payers?.find((d) => d.code === p.code)}
              review={data.reviews?.find((r) => r.code === p.code)}
              onSell={() => setForm({ kind: "trade", code: p.code, side: "venda", maxQty: p.qty })}
              onBuy={() => setForm({ kind: "trade", code: p.code, side: "compra" })}
              onPlan={() => setForm({ kind: "plan", position: p })}
              onRenew={() => setForm({ kind: "renew", code: p.code })}
              onClose={() => setForm({ kind: "trade", code: p.code, side: "venda", maxQty: p.qty, defaultQty: p.qty })}
              onSize={(side, qty) => setForm({ kind: "trade", code: p.code, side, maxQty: side === "venda" ? p.qty : undefined, defaultQty: qty })}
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
        {form?.kind === "renew" && <RenewForm code={form.code} onClose={() => setForm(null)} />}
        {form?.kind === "plan" && <PlanForm p={form.position} onClose={() => setForm(null)} />}
        {form?.kind === "cash" && <CashForm onClose={() => setForm(null)} />}
        {form?.kind === "check" && <CheckForm saldo={form.saldo} onClose={() => setForm(null)} />}
      </Modal>
    </>
  );
}

function Total({ label, value, color, tip }: { label: string; value: string; color?: string; tip?: string }) {
  const p = usePalette();
  return (
    <View style={{ flexGrow: 1, flexBasis: "45%", borderWidth: 1, borderColor: p.line, borderRadius: radius.nav, padding: 10, backgroundColor: p.surface }}>
      {tip ? <InfoTip text={tip}>{label}</InfoTip> : <T size={11} color="muted">{label}</T>}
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
  payer,
  review,
  onSell,
  onBuy,
  onPlan,
  onRenew,
  onClose,
  onSize,
}: {
  p: PositionView;
  lastDoc?: CvmDocument;
  payer?: DividendPayer;
  review?: ReviewBadge;
  onSell: () => void;
  onBuy: () => void;
  onPlan: () => void;
  onRenew: () => void;
  onClose: () => void;
  onSize: (side: "compra" | "venda", qty: number) => void;
}) {
  const pal = usePalette();
  const s = p.status;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <T mono size={18} w={600}>{p.code}</T>
            {payer ? (
              <InfoTip text={payerExplanation(payer, p.price)} plain>
                <Pill tone="su" size="sm">Boa pagadora</Pill>
              </InfoTip>
            ) : null}
            {review ? (
              <InfoTip text={`${G.riscoManter}\nÚltima revisão: ${fmtIsoDay(review.reviewDate)}.`} plain>
                <Pill tone={RISK_INFO[review.risk].tone} size="sm">{RISK_INFO[review.risk].label}</Pill>
              </InfoTip>
            ) : null}
          </View>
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
      {s.key === "prazo" ? <Reassess p={p} review={review} onRenew={onRenew} onClose={onClose} /> : null}
      {p.sizing ? <SizingBox p={p} onSize={onSize} /> : null}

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
        {p.prazoStart && p.openedAt && p.prazoStart !== p.openedAt ? ` (prazo: ${p.prazoDays} desde ${fmtIsoDay(p.prazoStart).slice(0, 5)})` : ""}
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
        <Link label="Revisar posição" onPress={() => router.push({ pathname: "/revisao/[code]", params: { code: p.code } })} />
      </View>
    </Card>
  );
}

/** Quanto vender ou comprar agora (regra do 1% de risco), com o atalho para lançar a operação. */
function SizingBox({ p, onSize }: { p: PositionView; onSize: (side: "compra" | "venda", qty: number) => void }) {
  const pal = usePalette();
  const z = p.sizing!;
  const act = z.kind !== "manter" && z.qty > 0;
  const color = z.tone === "dn" ? "neg" : z.tone === "su" || z.tone === "up" ? "pos" : undefined;
  return (
    <View style={{ gap: 6, borderWidth: 1, borderColor: act ? pal.foreground : pal.line, borderRadius: radius.nav, padding: 10 }}>
      <InfoTip text={G.cartAcaoSugerida} size={11}>Ação sugerida</InfoTip>
      <T size={14} w={600} color={color}>{z.label}</T>
      <T size={12} color="muted" lh={1.5}>{z.detail}</T>
      {act ? (
        <View style={{ flexDirection: "row" }}>
          <SmallButton
            label={z.kind === "comprar" ? `Lançar compra de ${z.qty}` : `Lançar venda de ${z.qty}`}
            onPress={() => onSize(z.kind === "comprar" ? "compra" : "venda", z.qty)}
            primary
          />
        </View>
      ) : null}
    </View>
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

/** Prazo vencido: a reavaliação automática (revisão do dia) e as duas saídas. Com risco alto, "Encerrar" vem primeiro. */
function Reassess({ p, review, onRenew, onClose }: { p: PositionView; review?: ReviewBadge; onRenew: () => void; onClose: () => void }) {
  const pal = usePalette();
  const fresh = review && review.reviewDate === todayBRT() ? review : undefined;
  const high = fresh?.risk === "alto";
  const renew = <SmallButton key="renew" label="Renovar plano" onPress={onRenew} primary={!high} />;
  const close = <SmallButton key="close" label="Encerrar" onPress={onClose} primary={high} />;
  return (
    <View style={{ gap: 8, borderWidth: 1, borderColor: pal.line, borderRadius: radius.nav, padding: 10 }}>
      <InfoTip text={G.prazoVencido} size={12}>Reavaliação</InfoTip>
      {fresh ? (
        <>
          <View style={{ flexDirection: "row" }}>
            <Pill tone={RISK_INFO[fresh.risk].tone} size="sm">{`${RISK_INFO[fresh.risk].label} · hoje`}</Pill>
          </View>
          {fresh.resumo ? <T size={12} lh={1.5}>{fresh.resumo}</T> : null}
          <Link label="Ver revisão completa" onPress={() => router.push({ pathname: "/revisao/[code]", params: { code: p.code } })} />
        </>
      ) : (
        <T size={12} color="muted">Sendo preparada: puxe a tela para atualizar em instantes, ou toque em &quot;Revisar posição&quot; para gerar agora.</T>
      )}
      <View style={{ flexDirection: "row", gap: 8 }}>{high ? [close, renew] : [renew, close]}</View>
    </View>
  );
}

function SmallButton({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flex: 1,
        alignItems: "center",
        paddingVertical: 9,
        borderRadius: radius.nav,
        borderWidth: 1,
        borderColor: primary ? p.brand : p.line,
        backgroundColor: primary ? (pressed ? p.brandPressed : p.brand) : "transparent",
      })}
    >
      <T size={13} w={600} color={primary ? "#ffffff" : undefined}>{label}</T>
    </Pressable>
  );
}

/** Prévia do plano renovado (faixas a partir do preço de hoje); só grava ao confirmar. */
function RenewForm({ code, onClose }: { code: string; onClose: () => void }) {
  const q = useRenewPreview(code);
  const save = usePortfolioMutation(() => api.renewPlan(code));
  const pv = q.data?.preview;
  const plan = pv?.plan;
  return (
    <TopSheet title={`Renovar o plano de ${code}`} onClose={onClose}>
      {q.isPending ? <T size={13} color="muted">Calculando as faixas com o preço de agora…</T> : null}
      {q.error ? <T size={13} color="neg">{q.error.message}</T> : null}
      {pv && plan ? (
        <>
          <T size={13}>{`Preço de agora: ${brl(pv.price)} (cerca de 15 min de atraso).`}</T>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Level label="Stop" hint={G.cartStop} value={brl(plan.stop)} color="neg" />
            <Level label="Alvo 1" hint={G.cartAlvo1} value={brl(plan.alvo1)} color="pos" center />
            <Level label="Alvo 2" hint={G.cartAlvo2} value={brl(plan.alvo2)} color="pos" right />
          </View>
          <T size={13}>{`Prazo: ${plan.prazo_pregoes} pregões a partir de hoje, até por volta de ${pv.due}.`}</T>
          <T size={11} color="muted">{`${pv.note} Não é recomendação: renovar é manter a posição com um plano novo.`}</T>
        </>
      ) : null}
      {save.error ? <T size={13} color="neg">{save.error.message}</T> : null}
      <PrimaryButton
        label={save.isPending ? "Salvando…" : "Confirmar plano novo"}
        disabled={!pv || save.isPending}
        onPress={() => save.mutate(undefined, { onSuccess: onClose })}
      />
    </TopSheet>
  );
}

function TradeForm({ init, onClose }: { init: { code?: string; side: "compra" | "venda"; maxQty?: number; defaultQty?: number }; onClose: () => void }) {
  const p = usePalette();
  const [code, setCode] = useState(init.code ?? "");
  const [picked, setPicked] = useState(Boolean(init.code));
  const [side, setSide] = useState(init.side);
  const [qty, setQty] = useState(init.defaultQty ? String(init.defaultQty) : "");
  const catalog = useTickers();
  const found = !picked && code.trim() ? searchTickers(code, catalog.data?.tickers ?? [], [], 6) : [];
  // Código completo digitado à mão: não precisa da lista.
  const hits = found.length === 1 && found[0].code === code.trim().toUpperCase() ? [] : found;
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
      <View style={{ flexDirection: "row" }}>
        <Input
          label="Ação"
          value={code}
          onValue={(v) => {
            setCode(v);
            setPicked(false);
          }}
          editable={!init.code}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="PETR4 ou o nome"
          maxLength={40}
          autoFocus={!init.code}
        />
      </View>
      {hits.length > 0 ? (
        <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: radius.nav, overflow: "hidden" }}>
          <T size={11} color="muted" style={{ paddingHorizontal: 10, paddingTop: 8 }}>Sugestões da B3: toque para escolher</T>
          {hits.map((h) => (
            <Pressable
              key={h.code}
              accessibilityRole="button"
              onPress={() => {
                setCode(h.code);
                setPicked(true);
              }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 10, backgroundColor: pressed ? p.surface2 : "transparent" })}
            >
              <T mono size={14} w={600}>{h.code}</T>
              <T size={12} color="muted" numberOfLines={1} style={{ flex: 1 }}>{h.name ?? ""}</T>
              <T size={11} color="muted">{h.type ? TICKER_TYPE_LABEL[h.type] : "B3"}</T>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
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

/** Caixa na corretora: calculado pelo sistema, para conferir com o saldo de lá. */
function CashCard({ data, onMove, onCheck }: { data: Portfolio; onMove: () => void; onCheck: (saldo: number) => void }) {
  const [showMoves, setShowMoves] = useState(false);
  const revoke = usePortfolioMutation((id: number) => api.revokeCash(id));
  const c = data.cash;
  if (!c) return null; // servidor ainda sem o caixa
  const moves = data.moves ?? [];
  const check = c.lastCheck;
  return (
    <Card title="Caixa na corretora">
      <View style={{ gap: 10 }}>
        {!c.started ? (
          <T size={12} color="muted">
            Lance quanto você já colocou na corretora (um aporte com o total). O sistema desconta as compras, soma as vendas e mostra o caixa que deveria estar lá, para conferir com a corretora.
          </T>
        ) : (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Total label="Caixa" tip={G.cartCaixa} value={brl(c.saldo)} color={c.saldo < 0 ? "neg" : undefined} />
              <Total label="Aportado líquido" tip={G.cartAportado} value={brl(c.aportado)} />
              <Total label="Patrimônio" tip={G.cartPatrimonio} value={brl(c.patrimonio)} />
              <Total label="Resultado total" tip={G.cartResultadoTotal} value={brlSigned(c.resultadoTotal)} color={posNegClass(c.resultadoTotal)} />
            </View>
            {c.saldo < 0 && <T size={12} color="neg">O caixa ficou negativo: as compras passam do que foi aportado. Lance o aporte que falta.</T>}
            <T size={11} color="muted">
              {check
                ? `Última conferência em ${fmtIsoDay(check.checked_at.slice(0, 10))}: ${check.diferenca === 0 ? "conferiu com a corretora" : `diferença de ${brlSigned(check.diferenca)}`}.`
                : "Ainda não conferido com a corretora."}
              {` Compras ${brl(c.compras)} · vendas ${brl(c.vendas)} · proventos ${brl(c.proventos)} · taxas ${brl(c.taxas)}${c.ajustes !== 0 ? ` · ajustes ${brlSigned(c.ajustes)}` : ""}.`}
            </T>
          </>
        )}
        <View style={{ flexDirection: "row", gap: 16, flexWrap: "wrap" }}>
          <Link label="Novo movimento" onPress={onMove} />
          {c.started && <Link label="Conferir com a corretora" onPress={() => onCheck(c.saldo)} />}
          {moves.length > 0 && <Link label={showMoves ? "Esconder movimentos" : `Ver ${moves.length} movimentos`} onPress={() => setShowMoves((v) => !v)} />}
        </View>
        {showMoves &&
          moves.map((m) => (
            <View key={m.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, opacity: m.revoked_at ? 0.45 : 1 }}>
              <View style={{ flex: 1 }}>
                <T size={13}>
                  {`${CASH_LABELS[m.kind]}  `}
                  <T mono size={13} w={600} color={posNegClass(cashEffect(m)) || undefined}>{brlSigned(cashEffect(m))}</T>
                </T>
                <T size={11} color="muted">{`${fmtIsoDay(m.moved_at)}${m.revoked_at ? " · anulado" : ""}${m.note ? ` · ${m.note}` : ""}`}</T>
              </View>
              {!m.revoked_at && (
                <Link
                  label="Anular"
                  onPress={() =>
                    Alert.alert("Anular movimento?", `${CASH_LABELS[m.kind]} de ${brl(Math.abs(m.valor))} fica no histórico como anulado.`, [
                      { text: "Cancelar", style: "cancel" },
                      { text: "Anular", style: "destructive", onPress: () => revoke.mutate(m.id, { onError: (e) => Alert.alert("Não foi possível anular", e.message) }) },
                    ])
                  }
                />
              )}
            </View>
          ))}
      </View>
    </Card>
  );
}

const CASH_FORM_KINDS: CashInput["kind"][] = ["aporte", "retirada", "provento", "taxa"];

function CashForm({ onClose }: { onClose: () => void }) {
  const p = usePalette();
  const [kind, setKind] = useState<CashInput["kind"]>("aporte");
  const [valor, setValor] = useState("");
  const [date, setDate] = useState(todayBRT());
  const [note, setNote] = useState("");
  const save = usePortfolioMutation((m: CashInput) => api.addCash(m));
  return (
    <TopSheet title="Movimento de caixa" onClose={onClose}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {CASH_FORM_KINDS.map((k) => (
          <Pressable
            key={k}
            onPress={() => setKind(k)}
            style={{ flexGrow: 1, flexBasis: "45%", paddingVertical: 8, alignItems: "center", borderRadius: radius.nav, borderWidth: 1, borderColor: kind === k ? p.foreground : p.line }}
          >
            <T size={13} w={kind === k ? 600 : 400}>{CASH_LABELS[k]}</T>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Input label="Valor (R$)" value={valor} onValue={masked(setValor)} keyboardType="number-pad" placeholder="0,00" autoFocus />
        <Input label="Data (AAAA-MM-DD)" value={date} onValue={setDate} maxLength={10} />
      </View>
      <Input label="Observação (opcional)" value={note} onValue={setNote} maxLength={300} />
      <T size={11} color="muted">Lance o total que você já colocou na corretora como um aporte. Depois, cada novo depósito ou saque. A vírgula entra sozinha.</T>
      {save.error ? <T size={13} color="neg">{save.error.message}</T> : null}
      <PrimaryButton
        label={save.isPending ? "Salvando…" : "Salvar movimento"}
        disabled={save.isPending}
        onPress={() => save.mutate({ kind, valor: toNum(valor) ?? 0, moved_at: date.trim(), note: note.trim() || undefined }, { onSuccess: onClose })}
      />
    </TopSheet>
  );
}

function CheckForm({ saldo, onClose }: { saldo: number; onClose: () => void }) {
  const [text, setText] = useState("");
  const corretora = toNum(text);
  const diff = corretora == null ? null : cashDifference(saldo, corretora);
  const save = usePortfolioMutation((ajustar: boolean) => api.checkCash(corretora ?? 0, ajustar));
  return (
    <TopSheet title="Conferir com a corretora" onClose={onClose}>
      <Input label="Saldo disponível na corretora (R$)" value={text} onValue={masked(setText)} keyboardType="number-pad" placeholder="0,00" autoFocus />
      <T size={11} color="muted">O dinheiro parado na conta, sem contar as ações.</T>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Total label="Sistema" value={brl(saldo)} />
        <Total label="Corretora" value={brl(corretora)} />
      </View>
      <Total
        label="Diferença"
        value={diff == null ? "—" : diff === 0 ? "Confere ✓" : brlSigned(diff)}
        color={diff == null || diff === 0 ? undefined : posNegClass(diff)}
      />
      {diff != null && diff !== 0 ? <T size={12} color="muted">{cashDifferenceHint(diff)}</T> : null}
      {save.error ? <T size={13} color="neg">{save.error.message}</T> : null}
      <PrimaryButton label={save.isPending ? "Salvando…" : "Registrar conferência"} disabled={save.isPending || diff == null} onPress={() => save.mutate(false, { onSuccess: onClose })} />
      {diff != null && diff !== 0 ? <Link label="Registrar e lançar a diferença como ajuste" onPress={() => save.mutate(true, { onSuccess: onClose })} /> : null}
    </TopSheet>
  );
}
