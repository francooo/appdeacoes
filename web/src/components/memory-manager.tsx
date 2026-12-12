"use client";

import { useState } from "react";

type Memory = { id: number; tipo: "perfil" | "objetivo" | "preferencia" | "interesse"; texto: string; criado_em: string };

export const MEMORY_LABEL: Record<Memory["tipo"], string> = { perfil: "Perfil", objetivo: "Objetivo", preferencia: "Preferência", interesse: "Interesse" };

/** Interruptor "Usar memória" e lista de fatos com revogação (web). */
export function MemoryManager({ initialEnabled, initialMemories, limit }: { initialEnabled: boolean; initialMemories: Memory[]; limit: number }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [memories, setMemories] = useState(initialMemories);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(url: string, init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Não foi possível concluir.");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    const next = !enabled;
    if (await call("/api/v1/assistant/memories", { method: "PATCH", body: JSON.stringify({ enabled: next }) })) setEnabled(next);
  }

  async function revoke(id: number) {
    if (await call(`/api/v1/assistant/memories/${id}/revoke`, { method: "POST", body: JSON.stringify({ motivo: "revogado pelo usuário" }) })) {
      setMemories((ms) => ms.filter((m) => m.id !== id));
    }
  }

  return (
    <section className="card flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="font-semibold">Usar memória</p>
          <p className="text-[13px] text-muted">
            {enabled ? "Ligada: o assistente usa os fatos abaixo e pode propor novos." : "Desligada: o assistente não usa nem propõe fatos."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Usar memória"
          disabled={busy}
          onClick={() => void toggle()}
          className={`relative h-7 w-12 shrink-0 rounded-full transition ${enabled ? "bg-[var(--color-brand,#059669)]" : "bg-line"}`}
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${enabled ? "left-6" : "left-1"}`} />
        </button>
      </div>

      {error && <p className="text-[13px] neg">{error}</p>}

      <div className="border-t border-line pt-4">
        <p className="mb-2 text-[13px] text-muted">
          Fatos guardados: {memories.length} de {limit}
        </p>
        {memories.length === 0 ? (
          <p className="text-[14px] text-muted">
            Nenhum fato ainda. Com a memória ligada, conte ao assistente algo como &quot;meu prazo é de 2 a 4 semanas&quot; e toque em Guardar.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {memories.map((m) => (
              <li key={m.id} className="flex items-start justify-between gap-3 rounded-[10px] border border-line px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">{MEMORY_LABEL[m.tipo]}</p>
                  <p className="text-[14px]">{m.texto}</p>
                </div>
                <button type="button" disabled={busy} onClick={() => void revoke(m.id)} className="btn-ghost shrink-0 text-[13px]">
                  Revogar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
