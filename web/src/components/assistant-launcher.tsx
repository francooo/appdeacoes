"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AssistantChat, type ScreenContext } from "@/components/assistant-chat";
import { ErrorBoundary } from "@/components/error-boundary";

/** Abre o assistente de qualquer lugar: window.dispatchEvent(new CustomEvent(OPEN_ASSISTANT, { detail: { codigo } })). */
export const OPEN_ASSISTANT = "abrir-assistente";

export function openAssistant(codigo?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_ASSISTANT, { detail: { codigo } }));
}

/** Tela atual a partir da URL: "/carteira" → carteira; "/acao/SLCE3" → ação + código. */
function screenFromPath(path: string): ScreenContext | undefined {
  const acao = /^\/acao\/([A-Za-z0-9]{4,7})/.exec(path);
  if (acao) return { tela: "acao", codigo: acao[1].toUpperCase() };
  if (path === "/") return { tela: "painel" };
  const first = path.split("/")[1];
  return ["swing", "carteira", "terras-raras"].includes(first) ? { tela: first } : undefined;
}

/**
 * Botão flutuante do assistente em todas as páginas logadas (fica no layout raiz,
 * então a conversa continua ao trocar de página). Some na tela de login.
 */
export function AssistantLauncher() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState<string | undefined>(undefined);
  // Trocar a chave remonta o chat do zero (usado pelo "Recomeçar conversa").
  const [chatKey, setChatKey] = useState(0);

  useEffect(() => {
    const onOpen = (e: Event) => {
      setCode((e as CustomEvent<{ codigo?: string }>).detail?.codigo);
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener(OPEN_ASSISTANT, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_ASSISTANT, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (path === "/login") return null;
  const context = screenFromPath(path);
  const where: Record<string, string> = { painel: "Painel", swing: "Swing Trade", carteira: "Carteira", "terras-raras": "Terras Raras", acao: "Ação" };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => {
            setCode(undefined);
            setOpen(true);
          }}
          aria-label="Abrir o assistente"
          title="Assistente"
          className="group fixed right-5 bottom-5 z-40 flex items-center gap-2 rounded-full bg-[var(--color-brand,#059669)] px-4 py-3.5 text-white shadow-lg transition hover:brightness-110 print:hidden"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" />
          </svg>
          <span className="max-w-0 overflow-hidden text-sm font-semibold whitespace-nowrap transition-all group-hover:max-w-[120px]">Assistente</span>
        </button>
      )}

      {/* Painel: fica montado depois da primeira abertura, para a conversa não se perder ao fechar. */}
      <div
        className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`}
        aria-hidden={!open}
      >
        <div
          onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-black/40 transition-opacity ${open ? "opacity-100" : "opacity-0"}`}
        />
        <aside
          role="dialog"
          aria-label="Assistente"
          className={`absolute top-0 right-0 flex h-full w-full flex-col border-l border-line bg-surface shadow-2xl transition-transform sm:w-[440px] ${open ? "translate-x-0" : "translate-x-full"}`}
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Assistente</p>
              <p className="text-xs text-muted">
                {context ? `Você está em: ${where[context.tela]}${context.codigo ? ` · ${context.codigo}` : ""}` : "Pergunte sobre qualquer parte do sistema"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Link href="/memoria" onClick={() => setOpen(false)} className="btn-ghost text-[13px]" title="O que o assistente sabe sobre você">
                Memória
              </Link>
              <button type="button" onClick={() => setOpen(false)} className="btn-ghost" aria-label="Fechar o assistente">
                Fechar
              </button>
            </div>
          </div>
          {/* Um erro no chat fica só no painel: a página continua de pé. */}
          <ErrorBoundary
            key={chatKey}
            where="assistente"
            fallback={() => (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="text-sm font-semibold">O assistente teve um problema.</p>
                <p className="text-xs text-muted">A página continua funcionando. O erro foi registrado para correção.</p>
                <button type="button" className="btn-primary px-4 py-2" onClick={() => setChatKey((k) => k + 1)}>
                  Recomeçar conversa
                </button>
              </div>
            )}
          >
            <AssistantChat compact initialCode={code} context={context} />
          </ErrorBoundary>
        </aside>
      </div>
    </>
  );
}
