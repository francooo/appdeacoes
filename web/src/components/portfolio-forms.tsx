"use client";

import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { brlText, centsText, maskCents } from "@/lib/money";
import { cashDifference, cashDifferenceHint } from "@/lib/portfolio";
import { addCashAction, addTradeAction, checkCashAction, revokeCashAction, refreshPlanAction, revokeTradeAction, updatePlanAction, type ActionState } from "@/app/carteira/actions";

const initial: ActionState = { error: null, ok: false };
const todayBRT = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** Diálogo nativo com cabeçalho e botão Fechar. */
function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(460px,94vw)] rounded-[14px] border border-line bg-surface p-0 text-foreground backdrop:bg-black/55"
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="btn-ghost">Fechar</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px]">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

/**
 * Campo de valor em reais com vírgula automática: "1766" aparece como "17,66".
 * O formulário recebe o número com ponto ("17.66") num campo oculto.
 */
export function MoneyInput({
  name,
  defaultValue,
  required,
  placeholder = "0,00",
  onValue,
}: {
  name: string;
  defaultValue?: number | null;
  required?: boolean;
  placeholder?: string;
  onValue?: (v: number | null) => void;
}) {
  const [text, setText] = useState(centsText(defaultValue));
  const value = maskCents(text).value;
  return (
    <>
      <input
        value={text}
        onChange={(e) => {
          const m = maskCents(e.target.value);
          setText(m.text);
          onValue?.(m.value);
        }}
        required={required}
        inputMode="numeric"
        placeholder={placeholder}
        className="input"
      />
      <input type="hidden" name={name} value={value == null ? "" : String(value)} />
    </>
  );
}

/** Botão que abre o formulário de compra ou venda. */
export function TradeButton({
  code,
  side = "compra",
  label,
  className = "btn-primary",
  maxQty,
}: {
  code?: string;
  side?: "compra" | "venda";
  label: string;
  className?: string;
  maxQty?: number;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(addTradeAction, initial);
  const [lastOk, setLastOk] = useState(state);
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState<number | null>(null);
  const [kind, setKind] = useState(side);
  // Fecha o diálogo quando a operação é salva (ajuste de estado na renderização).
  if (state !== lastOk) {
    setLastOk(state);
    if (state.ok) {
      setOpen(false);
      setQty("");
      setPrice(null);
    }
  }
  const close = () => {
    setOpen(false);
    setQty("");
    setPrice(null);
    setKind(side);
  };
  const n = Number(qty);
  const total = Number.isInteger(n) && n > 0 && price ? n * price : null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      <Dialog open={open} onClose={close} title={side === "venda" ? `Vender ${code ?? ""}` : "Nova operação"}>
        <form action={action} className="flex flex-col gap-3.5" key={open ? "aberto" : "fechado"}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ação">
              <input name="code" defaultValue={code} required readOnly={Boolean(code)} placeholder="PETR4" maxLength={7} className="input uppercase" />
            </Field>
            <Field label="Tipo">
              <select name="side" value={kind} onChange={(e) => setKind(e.target.value === "venda" ? "venda" : "compra")} className="input">
                <option value="compra">Compra</option>
                <option value="venda">Venda</option>
              </select>
            </Field>
            <Field label="Quantidade" hint={maxQty ? `Você tem ${maxQty.toLocaleString("pt-BR")}` : undefined}>
              <input name="qty" type="number" min={1} step={1} required inputMode="numeric" className="input" value={qty} onChange={(e) => setQty(e.target.value)} />
            </Field>
            <Field label="Preço (R$)" hint="A vírgula entra sozinha: 1766 = 17,66">
              <MoneyInput name="price" required placeholder="21,50" onValue={setPrice} />
            </Field>
            <Field label="Data">
              <input name="traded_at" type="date" defaultValue={todayBRT()} max={todayBRT()} required className="input" />
            </Field>
          </div>
          <Field label="Observação (opcional)">
            <input name="note" maxLength={300} className="input" />
          </Field>
          <p className="text-xs text-muted">
            Na primeira compra o sistema cria as faixas: o plano do swing, se a ação estiver nele hoje, ou pela volatilidade. Você pode editar depois.
          </p>
          {state.error && <p role="alert" className="alert-error">{state.error}</p>}
          <button type="submit" disabled={pending} className="btn-primary">
            {pending
              ? "Salvando…"
              : total != null
                ? `Salvar ${kind} de ${n.toLocaleString("pt-BR")} × ${brlText(price ?? 0)} = ${brlText(total)}`
                : "Salvar operação"}
          </button>
        </form>
      </Dialog>
    </>
  );
}

/** Editar stop, alvos e prazo; ou recalcular o plano sugerido. */
export function PlanButton({
  code,
  plan,
}: {
  code: string;
  plan: { stop: number | null; alvo1: number | null; alvo2: number | null; prazo_pregoes: number } | null;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updatePlanAction, initial);
  const [lastOk, setLastOk] = useState(state);
  const [refreshing, startRefresh] = useTransition();
  const [refreshError, setRefreshError] = useState<string | null>(null);
  if (state !== lastOk) {
    setLastOk(state);
    if (state.ok) setOpen(false);
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-xs underline">
        Editar plano
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Plano de ${code}`}>
        <form action={action} className="flex flex-col gap-3.5" key={open ? "aberto" : "fechado"}>
          <input type="hidden" name="code" value={code} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Stop (R$)"><MoneyInput name="stop" defaultValue={plan?.stop} /></Field>
            <Field label="Alvo 1 (R$)"><MoneyInput name="alvo1" defaultValue={plan?.alvo1} /></Field>
            <Field label="Alvo 2 (R$)"><MoneyInput name="alvo2" defaultValue={plan?.alvo2} /></Field>
            <Field label="Prazo (pregões)" hint="15 pregões = 3 semanas">
              <input name="prazo_pregoes" type="number" min={1} max={250} defaultValue={plan?.prazo_pregoes ?? 15} className="input" />
            </Field>
          </div>
          {(state.error || refreshError) && <p role="alert" className="alert-error">{state.error ?? refreshError}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className="btn-primary">{pending ? "Salvando…" : "Salvar plano"}</button>
            <button
              type="button"
              disabled={refreshing}
              className="btn-ghost"
              onClick={() =>
                startRefresh(async () => {
                  const r = await refreshPlanAction(code);
                  setRefreshError(r.error);
                  if (r.ok) setOpen(false);
                })
              }
            >
              {refreshing ? "Recalculando…" : "Recalcular sugerido"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

/** Anula um lançamento (fica no histórico). */
export function RevokeButton({ id, label, cash = false }: { id: number; label: string; cash?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        className="text-xs underline disabled:opacity-50"
        onClick={() => {
          if (!confirm(`Anular ${label}? O lançamento fica no histórico como anulado.`)) return;
          start(async () => {
            const r = await (cash ? revokeCashAction(id) : revokeTradeAction(id));
            setError(r.error);
          });
        }}
      >
        {pending ? "Anulando…" : "Anular"}
      </button>
      {error && <span className="text-xs neg">{error}</span>}
    </span>
  );
}

/** Fecha o diálogo quando a ação dá certo (ajuste de estado na renderização). */
function useCloseOnOk(state: ActionState, close: () => void) {
  const [last, setLast] = useState(state);
  if (state !== last) {
    setLast(state);
    if (state.ok) close();
  }
}

/** Lança aporte, retirada, proventos ou taxas. */
export function CashMoveButton({ label = "Novo movimento", className = "btn-ghost" }: { label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(addCashAction, initial);
  useCloseOnOk(state, () => setOpen(false));
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Movimento de caixa">
        <form action={action} className="flex flex-col gap-3.5" key={open ? "aberto" : "fechado"}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo">
              <select name="kind" defaultValue="aporte" className="input">
                <option value="aporte">Aporte (entrou na corretora)</option>
                <option value="retirada">Retirada (saiu da corretora)</option>
                <option value="provento">Proventos (dividendos/JCP)</option>
                <option value="taxa">Taxas (B3, corretora, IR)</option>
              </select>
            </Field>
            <Field label="Valor (R$)" hint="A vírgula entra sozinha">
              <MoneyInput name="valor" required />
            </Field>
            <Field label="Data">
              <input name="moved_at" type="date" defaultValue={todayBRT()} max={todayBRT()} required className="input" />
            </Field>
            <Field label="Observação (opcional)">
              <input name="note" maxLength={300} className="input" />
            </Field>
          </div>
          <p className="text-xs text-muted">
            Lance o total que você já colocou na corretora como um aporte. Depois, cada novo depósito ou saque.
          </p>
          {state.error && <p role="alert" className="alert-error">{state.error}</p>}
          <button type="submit" disabled={pending} className="btn-primary">
            {pending ? "Salvando…" : "Salvar movimento"}
          </button>
        </form>
      </Dialog>
    </>
  );
}

/** Compara o caixa do sistema com o saldo disponível da corretora. */
export function CashCheckButton({ saldoSistema }: { saldoSistema: number }) {
  const [open, setOpen] = useState(false);
  const [corretora, setCorretora] = useState<number | null>(null);
  const [state, action, pending] = useActionState(checkCashAction, initial);
  useCloseOnOk(state, () => {
    setOpen(false);
    setCorretora(null);
  });
  const diff = corretora == null ? null : cashDifference(saldoSistema, corretora);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-primary">
        Conferir com a corretora
      </button>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          setCorretora(null);
        }}
        title="Conferir com a corretora"
      >
        <form action={action} className="flex flex-col gap-3.5" key={open ? "aberto" : "fechado"}>
          <Field label="Saldo disponível na corretora (R$)" hint="O valor em dinheiro parado na conta, sem contar as ações">
            <MoneyInput name="saldo" required onValue={setCorretora} />
          </Field>
          <div className="grid grid-cols-3 gap-2 text-[13px]">
            <div><p className="text-muted">Sistema</p><p className="mono font-semibold">{brlText(saldoSistema)}</p></div>
            <div><p className="text-muted">Corretora</p><p className="mono font-semibold">{corretora == null ? "—" : brlText(corretora)}</p></div>
            <div>
              <p className="text-muted">Diferença</p>
              <p className={`mono font-semibold ${diff == null || diff === 0 ? "" : diff > 0 ? "pos" : "neg"}`}>
                {diff == null ? "—" : diff === 0 ? "Confere ✓" : `${diff > 0 ? "+" : "−"}${brlText(Math.abs(diff))}`}
              </p>
            </div>
          </div>
          {diff != null && diff !== 0 && <p className="text-xs text-muted">{cashDifferenceHint(diff)}</p>}
          {state.error && <p role="alert" className="alert-error">{state.error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" name="ajustar" value="false" disabled={pending || diff == null} className="btn-primary">
              {pending ? "Salvando…" : "Registrar conferência"}
            </button>
            {diff != null && diff !== 0 && (
              <button type="submit" name="ajustar" value="true" disabled={pending} className="btn-ghost">
                Registrar e lançar a diferença como ajuste
              </button>
            )}
          </div>
        </form>
      </Dialog>
    </>
  );
}
