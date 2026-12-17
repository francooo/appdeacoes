"use server";

import { cookies } from "next/headers";
import { getCompanyProfile } from "@/lib/db";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

/** Perfil da empresa para o modal do swing trade. Só para quem está logado. */
export async function loadCompanyProfile(code: string) {
  const session = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return { error: "Sessão expirada. Entre novamente.", profile: null };
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,7}$/.test(clean)) return { error: "Código inválido.", profile: null };
  return { error: null, profile: await getCompanyProfile(clean) };
}
