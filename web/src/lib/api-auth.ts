import "server-only";
import { verifySessionToken, type SessionPayload } from "./session";

/** Resposta JSON de erro padrão da API v1. */
export function apiError(status: number, error: string) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Resposta JSON sem cache (os dados dependem do usuário e mudam todo dia). */
export function apiJson(data: unknown) {
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Lê o token do cabeçalho `Authorization: Bearer <token>` (app mobile).
 * Mesmo JWT do cookie da web: mesmo AUTH_SECRET e mesma validade.
 */
export async function getApiUser(req: Request): Promise<SessionPayload | null> {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return verifySessionToken(match?.[1].trim());
}

/** Usuário da requisição: token Bearer (app) ou cookie de sessão (web, mesma origem). */
export async function getRequestUser(req: Request): Promise<SessionPayload | null> {
  const fromBearer = await getApiUser(req);
  if (fromBearer) return fromBearer;
  const { cookies } = await import("next/headers");
  const { SESSION_COOKIE } = await import("./session");
  return verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
}
