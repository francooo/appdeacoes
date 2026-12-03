import "server-only";
import bcrypt from "bcryptjs";
import { findUserByEmail } from "./db";
import type { SessionPayload } from "./session";

let dummyHash: string | undefined;

/**
 * Confere e-mail e senha. Retorna os dados da sessão ou null.
 * Compara a senha mesmo quando o e-mail não existe, para não revelar
 * pelo tempo de resposta quais e-mails estão cadastrados.
 */
export async function verifyCredentials(
  rawEmail: string,
  password: string,
): Promise<SessionPayload | null> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !password) return null;

  const user = await findUserByEmail(email);
  dummyHash ??= await bcrypt.hash("dummy-password", 12);
  const ok = await bcrypt.compare(password, user?.password_hash ?? dummyHash);
  if (!user || !ok) return null;

  return { userId: user.id, email: user.email, name: user.name };
}
