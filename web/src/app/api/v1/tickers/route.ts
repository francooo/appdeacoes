import { apiError, getRequestUser } from "@/lib/api-auth";
import { TICKERS } from "@/lib/tickers";

/** Catálogo de códigos da B3 para a busca (web e app). Muda pouco: o navegador guarda por 1 dia. */
export async function GET(req: Request) {
  if (!(await getRequestUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  return Response.json({ tickers: TICKERS }, { headers: { "Cache-Control": "private, max-age=86400" } });
}
