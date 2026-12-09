"use client";

import Link from "next/link";
import { useEffect } from "react";
import { reportClientError } from "@/lib/report-error";

/** Erro dentro de uma página: mostra o aviso em pt-BR e registra o erro. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportClientError(error, "pagina");
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-xl font-semibold">Algo deu errado nesta tela</h1>
      <p className="text-sm text-muted">O erro foi registrado para correção. Tente de novo ou volte ao painel.</p>
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn-primary px-4 py-2" onClick={() => retry()}>
          Tentar de novo
        </button>
        <Link href="/" className="btn-ghost px-4 py-2">
          Voltar ao painel
        </Link>
      </div>
    </main>
  );
}
