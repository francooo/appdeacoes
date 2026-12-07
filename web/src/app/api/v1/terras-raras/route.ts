import { apiError, apiJson, getApiUser } from "@/lib/api-auth";
import { getRareEarths } from "@/lib/terras-raras/load";

/**
 * Terras raras: elementos, empresas e vínculos ativos da base curada, com a
 * cotação de agora e a nota da análise diária das ações da B3.
 */
export async function GET(req: Request) {
  if (!(await getApiUser(req))) return apiError(401, "Sessão expirada. Entre novamente.");
  return apiJson(await getRareEarths());
}
