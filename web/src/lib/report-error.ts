/**
 * Manda um erro de tela para o log da Vercel (POST /api/v1/client-error).
 * Só mensagem, pilha, onde aconteceu e a URL; nunca conteúdo de conversa ou carteira.
 * Falha em silêncio: relatar erro não pode gerar outro erro.
 */
export function reportClientError(error: unknown, where: string) {
  try {
    const e = error instanceof Error ? error : new Error(String(error));
    void fetch("/api/v1/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        message: e.message.slice(0, 500),
        stack: (e.stack ?? "").slice(0, 2000),
        digest: (e as Error & { digest?: string }).digest,
        where,
        path: typeof location === "undefined" ? undefined : location.pathname,
      }),
    }).catch(() => {});
  } catch {
    /* nada */
  }
}
