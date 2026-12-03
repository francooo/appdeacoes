import { apiError, apiJson } from "@/lib/api-auth";
import { verifyCredentials } from "@/lib/credentials";
import { createSessionToken } from "@/lib/session";

/** Login do app mobile: devolve o mesmo JWT que a web guarda no cookie. */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError(400, "Corpo da requisição inválido.");
  }
  const { email, password } = (body ?? {}) as { email?: unknown; password?: unknown };
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return apiError(400, "Informe e-mail e senha.");
  }

  const session = await verifyCredentials(email, password);
  if (!session) return apiError(401, "E-mail ou senha inválidos.");

  const token = await createSessionToken(session);
  return apiJson({ token, user: { email: session.email, name: session.name } });
}
