"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Pill } from "@/components/ui";
import { fmtPrice, type Tone } from "@/lib/format";

type Msg = { role: "user" | "assistant"; content: string; check?: EntryCheck | null };

/** Resultado de verificar_entrada (calculado pelo servidor), para o cartão de números. */
type EntryCheck = {
  codigo: string;
  preco_informado: number;
  gatilho?: { situacao: string; chave?: string; explicacao?: string };
  zona?: { situacao: string; chave: string; explicacao: string } | null;
  ganho_risco_a_este_preco: number | null;
  ganho_risco_minimo: number;
  falta_ate_gatilho: number | null;
  plano: { gatilho_preco: number | null; entrada_maxima: number | null; stop: number | null; alvo_1: number | null; plano_do_fechamento_de: string | null };
};

const TRIGGER_TONE: Record<string, Tone> = { momento: "su", abaixo: "ne", esticada: "ne", sem_volume: "ne", aguardando: "ne", invalidado: "dn" };
const ZONE_TONE: Record<string, Tone> = { zona: "su", esticada: "ne", alvo: "ne", stop: "dn" };

const brl = (v: number | null | undefined) => (v == null ? "—" : `R$ ${fmtPrice(v)}`);

/** Tela em que o usuário está (vai junto com a pergunta). */
export type ScreenContext = { tela: string; codigo?: string };

const SUGGESTIONS: Record<string, (code?: string) => string[]> = {
  carteira: (c) => ["Como está minha carteira?", c ? `O que significa a faixa da ${c}?` : "O que significa a coluna Faixas?", "Alguma ação minha chegou no alvo ou no stop?"],
  swing: () => ["Quais ações estão no momento de entrada?", "Quais a IA manda operar hoje?", "O que é G/R?"],
  "terras-raras": () => ["Quais empresas da B3 têm ligação com terras raras?", "Para que serve o disprósio?", "Quem produz terras raras no Brasil?"],
  acao: (c) => [`${c ?? "Essa ação"} está a R$ . Já posso entrar?`, `O que faz a empresa ${c ?? ""}?`.trim(), `Qual a entrada máxima de ${c ?? "essa ação"}?`],
  painel: () => ["Como está o Ibovespa hoje?", "Quais ações do painel têm a maior nota?", "O que significa a nota?"],
};

/**
 * Chat do assistente. A conversa fica só na memória da página (nada é salvo); cada
 * envio manda o histórico e a tela atual para POST /api/v1/assistant.
 */
export function AssistantChat({
  initialCode,
  context,
  compact = false,
}: {
  initialCode?: string;
  context?: ScreenContext;
  /** Dentro do painel flutuante: sem cartão externo e ocupando a altura toda. */
  compact?: boolean;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState(initialCode ? `${initialCode} está a R$ ` : "");
  const [seenCode, setSeenCode] = useState(initialCode);
  // Aberto de novo com outra ação (ex.: modal da empresa): começa a pergunta com ela.
  if (initialCode !== seenCode) {
    setSeenCode(initialCode);
    if (initialCode) setText(`${initialCode} está a R$ `);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Chaves obrigatórias: no Chrome atual scrollIntoView devolve uma Promise, e o React
  // trataria esse retorno como função de limpeza (derrubava a página no envio seguinte).
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, busy]);

  const code = initialCode ?? context?.codigo;
  const suggestions = (SUGGESTIONS[context?.tela ?? ""] ?? (() => [
    `${code ?? "EMBJ3"} está a R$ 111,20. Já posso entrar?`,
    `Qual a entrada máxima de ${code ?? "SLCE3"}?`,
    "Como está minha carteira?",
  ]))(code);

  async function send(content: string) {
    const clean = content.trim();
    if (!clean || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: clean }];
    setMsgs(next);
    setText("");
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.map(({ role, content: c }) => ({ role, content: c })), contexto: context }),
      });
      const body = (await res.json().catch(() => null)) as { reply?: string; tools?: { name: string; result: unknown }[]; error?: string } | null;
      if (!res.ok || !body?.reply) throw new Error(body?.error ?? "O assistente não respondeu. Tente de novo.");
      const checks = (body.tools ?? []).filter((t) => t.name === "verificar_entrada").map((t) => t.result as EntryCheck);
      const check = [...checks].reverse().find((c) => c && typeof c.preco_informado === "number" && c.plano) ?? null;
      setMsgs([...next, { role: "assistant", content: body.reply, check }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro no assistente.");
      setMsgs(msgs);
      setText(clean);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(text);
  };

  return (
    <section className={compact ? "flex min-h-0 flex-1 flex-col overflow-hidden" : "card flex min-h-[60vh] flex-col overflow-hidden"}>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
        {msgs.length === 0 && (
          <div className="flex flex-col gap-3 text-[13px] text-muted">
            <p>
              Pergunte sobre qualquer parte do sistema: swing, carteira, painel, terras raras, empresas ou o significado de
              uma coluna. Para saber se pode entrar, informe o preço que está vendo na corretora. As contas são do sistema;
              a IA só explica.
            </p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => void send(s)} className="rounded-full border border-line px-3 py-1.5 text-xs text-foreground hover:border-foreground">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="max-w-[85%] self-end rounded-[14px] rounded-br-[4px] bg-foreground px-3.5 py-2 text-[14px] text-background">
              {m.content}
            </div>
          ) : (
            <div key={i} className="flex max-w-[92%] flex-col gap-2 self-start">
              {m.check && <CheckCard c={m.check} />}
              <div className="rounded-[14px] rounded-bl-[4px] border border-line px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-line">
                {m.content}
              </div>
            </div>
          ),
        )}
        {busy && <p className="self-start text-[13px] text-muted">Consultando o plano e calculando…</p>}
        <div ref={endRef} />
      </div>

      {error && <p className="border-t border-line px-5 py-2 text-[13px] neg">{error}</p>}
      <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-line p-3">
        <textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(text);
            }
          }}
          rows={2}
          maxLength={2000}
          placeholder="Ex.: EMBJ3 está a 111,20 com volume forte. Já posso entrar?"
          aria-label="Pergunta ao assistente"
          className="min-h-[44px] flex-1 resize-none rounded-[10px] border border-line bg-transparent px-3 py-2 text-[14px] outline-none focus:border-foreground"
        />
        <button type="submit" disabled={busy || !text.trim()} className="btn-primary h-[44px] px-4">
          Enviar
        </button>
      </form>
      <p className="px-4 pb-3 text-center text-[11px] text-muted">
        Conversa não é salva. Perguntas sobre a sua carteira enviam posições e preço médio à IA (Groq) durante a resposta. Não é recomendação de investimento.
      </p>
    </section>
  );
}

function CheckCard({ c }: { c: EntryCheck }) {
  const tg = c.gatilho;
  const z = c.zona;
  const rr = typeof c.ganho_risco_a_este_preco === "number" ? c.ganho_risco_a_este_preco : null;
  const closeDate = typeof c.plano.plano_do_fechamento_de === "string" ? c.plano.plano_do_fechamento_de : null;
  return (
    <div className="rounded-[14px] border border-line bg-surface p-3.5 text-[13px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mono font-semibold">{c.codigo}</span>
        <span className="text-muted">a {brl(c.preco_informado)} (informado por você)</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {tg && <Pill tone={TRIGGER_TONE[tg.chave ?? ""] ?? "ne"} size="sm">Gatilho: {tg.situacao}</Pill>}
        {z && <Pill tone={ZONE_TONE[z.chave] ?? "ne"} size="sm">{z.situacao}</Pill>}
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-5">
        <Num label="Gatilho" value={brl(c.plano.gatilho_preco)} />
        <Num label="Entrada até" value={brl(c.plano.entrada_maxima)} />
        <Num label="Stop" value={brl(c.plano.stop)} cls="neg" />
        <Num label="Alvo 1" value={brl(c.plano.alvo_1)} cls="pos" />
        <Num
          label="G/R a este preço"
          value={rr == null ? "—" : `${rr.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}×`}
          cls={rr == null ? "" : rr >= c.ganho_risco_minimo ? "pos" : "neg"}
        />
      </div>
      {closeDate && (
        <p className="mt-2 text-[11px] text-muted">Plano calculado com o fechamento de {closeDate.split("-").reverse().slice(0, 2).join("/")}.</p>
      )}
    </div>
  );
}

function Num({ label, value, cls = "" }: { label: string; value: string; cls?: string }) {
  return (
    <div>
      <p className="text-[11px] text-muted">{label}</p>
      <p className={`mono ${cls}`}>{value}</p>
    </div>
  );
}
