import { cookies } from "next/headers";
import { apiError, getApiUser } from "@/lib/api-auth";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

/**
 * Recebe erros de tela da web e do app e grava no log da Vercel (console.error).
 * Nada vai para o banco. Só aceita com sessão e no máximo 10 por hora por usuário.
 */

const LIMIT_PER_HOUR = 10;
const usage = new Map<string, number[]>();

function allow(key: string) {
  const now = Date.now();
  const recent = (usage.get(key) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= LIMIT_PER_HOUR) return false;
  recent.push(now);
  usage.set(key, recent);
  return true;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);

export async function POST(req: Request) {
  const user =
    (await getApiUser(req)) ?? (await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value));
  if (!user) return apiError(401, "Sessão expirada.");
  if (!allow(String(user.userId))) return new Response(null, { status: 204 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const message = text(body?.message, 500);
  if (!message) return apiError(400, "Erro sem mensagem.");

  console.error(
    "[client-error]",
    JSON.stringify({
      user: user.userId,
      where: text(body?.where, 60),
      path: text(body?.path, 200),
      platform: text(body?.platform, 20) ?? "web",
      version: text(body?.version, 20),
      digest: text(body?.digest, 60),
      message,
      stack: text(body?.stack, 2000),
    }),
  );
  return new Response(null, { status: 204 });
}
