"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { loadCompanyProfile } from "@/app/recomendacoes/actions";
import { openAssistant } from "@/components/assistant-launcher";
import { InfoTip } from "@/components/info-tip";
import { Pill, ScoreChip } from "@/components/ui";
import { companyFacts, keyNumbers, sectorLabel } from "@/lib/company";
import { fmtDayMonth, type Tone } from "@/lib/format";
import type { CompanyProfile } from "@/lib/types";

type Badge = { label: string; tone: Tone; detail: string };

/** O que a tela do swing já sabe da ação hoje (calculado no servidor). */
export type SwingToday = {
  score: number | null;
  setup: string | null;
  veredito: string | null;
  verdictTone: Tone;
  situation: Badge | null;
  trigger: Badge | null;
  tese: string | null;
  riscos: string[];
  news: string[];
};

type State = { status: "idle" | "loading" | "done"; profile: CompanyProfile | null; error: string | null };

/**
 * Código da ação clicável que abre o modal "Sobre a empresa": resumo da IA,
 * números-chave do Yahoo e o quadro do swing de hoje. O perfil só é buscado
 * quando o modal abre.
 */
export function CompanyButton({
  code,
  name,
  today,
  hasAnalysis,
  rareEarth,
  className = "",
}: {
  code: string;
  name: string | null;
  today: SwingToday;
  hasAnalysis: boolean;
  rareEarth: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<State>({ status: "idle", profile: null, error: null });
  const [, startTransition] = useTransition();

  const open = () => {
    ref.current?.showModal();
    if (state.status !== "idle") return;
    setState({ status: "loading", profile: null, error: null });
    startTransition(async () => {
      try {
        const r = await loadCompanyProfile(code);
        setState({ status: "done", profile: r.profile, error: r.error });
      } catch {
        setState({ status: "done", profile: null, error: "Não foi possível carregar o perfil." });
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={open}
        className={`cursor-pointer underline decoration-dotted underline-offset-4 hover:decoration-solid ${className}`}
        aria-haspopup="dialog"
        title={`Sobre a empresa ${code}`}
      >
        {code}
      </button>
      <dialog
        ref={ref}
        aria-label={`Sobre a empresa ${code}`}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        className="m-auto max-h-[88vh] w-[min(720px,94vw)] rounded-[14px] border border-line bg-surface p-0 text-foreground backdrop:bg-black/55"
      >
        <Body code={code} name={name} today={today} state={state} hasAnalysis={hasAnalysis} rareEarth={rareEarth} onClose={() => ref.current?.close()} />
      </dialog>
    </>
  );
}

function Body({
  code,
  name,
  today,
  state,
  hasAnalysis,
  rareEarth,
  onClose,
}: {
  code: string;
  name: string | null;
  today: SwingToday;
  state: State;
  hasAnalysis: boolean;
  rareEarth: boolean;
  onClose: () => void;
}) {
  const p = state.profile;
  const sector = p ? sectorLabel(p) : null;
  const facts = p ? companyFacts(p.info) : null;
  return (
    <div className="flex flex-col gap-5 p-5 text-left font-sans font-normal whitespace-normal sm:p-6">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono text-2xl font-semibold">{code}</span>
            {rareEarth && (
              <Link href="/terras-raras?b3=1&visao=empresa" className="no-underline">
                <Pill tone="up" size="sm">Terras raras</Pill>
              </Link>
            )}
          </div>
          <p className="mt-0.5 text-sm">{p?.info.name ?? name ?? ""}</p>
          {sector && <p className="mt-0.5 text-[13px] text-muted">{sector}</p>}
          {facts && <p className="text-xs text-muted">{facts}</p>}
        </div>
        <button type="button" onClick={onClose} className="btn-ghost shrink-0" aria-label="Fechar">
          Fechar
        </button>
      </div>

      {state.status === "loading" && <p className="text-[13px] text-muted">Carregando dados da empresa…</p>}
      {state.error && <p className="text-[13px] neg">{state.error}</p>}
      {state.status === "done" && !state.error && !p && (
        <p className="rounded-[10px] border border-line px-3 py-2 text-[13px] text-muted">
          Dados da empresa chegam na próxima análise diária.
        </p>
      )}

      {/* Resumo da IA */}
      {p?.summary && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">O que a empresa faz</h3>
            <span className="tag text-muted">Resumo por IA · {fmtDayMonth(p.updated_at)}</span>
          </div>
          <p className="text-[14px] leading-relaxed">{p.summary.o_que_faz}</p>
          {p.summary.pontos.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-[13px] leading-relaxed">
              {p.summary.pontos.map((t, i) => (
                <li key={i} className="flex gap-2">
                  <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[var(--muted)]" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {p && !p.summary && p.info.description && (
        <section className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold">Descrição (Yahoo Finance, em inglês)</h3>
          <p className="text-[13px] leading-relaxed text-muted">{p.info.description}</p>
        </section>
      )}

      {/* Números-chave */}
      {p && (
        <section className="flex flex-col gap-2.5">
          <h3 className="text-sm font-semibold">Números-chave</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {keyNumbers(p.info).map((k) => (
              <div key={k.label} className="rounded-[10px] border border-line px-3 py-2">
                <InfoTip text={k.hint}>
                  <span className="text-xs text-muted">{k.label}</span>
                </InfoTip>
                <p className={`mono mt-0.5 text-sm ${k.tone === "dn" ? "neg" : k.tone === "su" ? "pos" : ""}`}>{k.value}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Swing hoje */}
      <section className="flex flex-col gap-2.5">
        <h3 className="text-sm font-semibold">No swing hoje</h3>
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <ScoreChip score={today.score} />
          {today.setup && <span className="tag">{today.setup}</span>}
          {today.veredito && <Pill tone={today.verdictTone} size="sm">IA: {today.veredito}</Pill>}
          {today.trigger && (
            <InfoTip text={today.trigger.detail} className="info-tip--plain">
              <Pill tone={today.trigger.tone} size="sm">Gatilho: {today.trigger.label}</Pill>
            </InfoTip>
          )}
          {today.situation && (
            <InfoTip text={today.situation.detail} className="info-tip--plain">
              <Pill tone={today.situation.tone} size="sm">{today.situation.label}</Pill>
            </InfoTip>
          )}
        </div>
        {today.tese && (
          <p className="text-[13px] leading-relaxed">
            <span className="font-semibold">Tese da IA: </span>
            {today.tese}
          </p>
        )}
        {today.riscos.length > 0 && (
          <div className="text-[13px] leading-relaxed">
            <p className="font-semibold">Riscos</p>
            <ul className="mt-1 flex flex-col gap-1">
              {today.riscos.map((r, i) => (
                <li key={i} className="flex gap-2">
                  <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[var(--neg)]" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {today.news.length > 0 && (
          <div className="text-[13px] leading-relaxed">
            <p className="font-semibold">Notícias recentes</p>
            <ul className="mt-1 flex flex-col gap-1 text-muted">
              {today.news.slice(0, 4).map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Rodapé */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
        <span>Fonte: Yahoo Finance. Resumo e tese gerados por IA. Não é recomendação de investimento.</span>
        <span className="flex gap-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              openAssistant(code);
            }}
            className="font-semibold text-foreground underline"
          >
            Perguntar ao assistente
          </button>
          {hasAnalysis && (
            <Link href={`/acao/${code}`} className="font-semibold text-foreground underline">
              Ver análise completa
            </Link>
          )}
        </span>
      </div>
    </div>
  );
}
