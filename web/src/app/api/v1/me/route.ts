import { apiError, apiJson, getApiUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  const user = await getApiUser(req);
  if (!user) return apiError(401, "Sessão expirada. Entre novamente.");
  return apiJson({ user: { email: user.email, name: user.name } });
}
