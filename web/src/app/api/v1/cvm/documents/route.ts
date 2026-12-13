import type { NextRequest } from "next/server";
import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getCvmDocuments } from "@/lib/db";

/** Fatos relevantes e comunicados à CVM de uma ação: ?code=PETR4&days=90 (até 365). */
export async function GET(req: NextRequest) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  const code = (req.nextUrl.searchParams.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-Z]{4}\d{1,2}$/.test(code)) return apiError(400, "Código da ação inválido (ex.: PETR4).");
  const days = Math.min(365, Math.max(1, Number(req.nextUrl.searchParams.get("days")) || 90));
  return apiJson({ docs: await getCvmDocuments([code], days, 10) });
}
