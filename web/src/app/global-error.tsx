"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/report-error";

/**
 * Último recurso: erro no layout raiz. Substitui a tela padrão em inglês.
 * Não recebe o CSS global, por isso os estilos são inline.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportClientError(error, "global");
  }, [error]);

  const btn = { padding: "10px 16px", borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: "pointer", border: "1px solid #d4d4d4" } as const;
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 24 }}>
        <title>Algo deu errado · Análise de Ações</title>
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>Algo deu errado</h1>
          <p style={{ fontSize: 14, color: "#666", margin: "0 0 20px" }}>O erro foi registrado para correção. Tente de novo ou recarregue a página.</p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button type="button" onClick={() => retry()} style={{ ...btn, background: "#059669", color: "#fff", borderColor: "#059669" }}>
              Tentar de novo
            </button>
            <button type="button" onClick={() => location.reload()} style={{ ...btn, background: "#fff", color: "#111" }}>
              Recarregar
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
