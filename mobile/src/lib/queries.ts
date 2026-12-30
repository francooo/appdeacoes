import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "./api";
import type { SwingKind } from "./shared";

/** Dados mudam uma vez por dia (18:30); 5 minutos de cache evitam recargas à toa. */
const STALE = 5 * 60 * 1000;

export const useMarketToday = () => useQuery({ queryKey: ["market-today"], queryFn: api.marketToday, staleTime: STALE });
export const useCvmDocs = (code: string) =>
  useQuery({ queryKey: ["cvm", code], queryFn: () => api.cvmDocs(code), staleTime: 30 * 60 * 1000 });
export const useTesouro = () => useQuery({ queryKey: ["tesouro"], queryFn: api.tesouro, staleTime: 30 * 60 * 1000 });
export const useDashboard = () => useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard, staleTime: STALE });
/** A tela Swing traz a cotação de agora: com o app aberto, atualiza a cada 5 minutos. */
/** Melhores para dividendos: ranking semanal; a cotação de agora atualiza com o app aberto. */
export const useDividends = () =>
  useQuery({ queryKey: ["dividends"], queryFn: api.dividends, staleTime: STALE, refetchInterval: STALE });

/** Swing de ações (padrão) ou de FIIs. A chave "swing" das ações é a mesma de antes (cache offline). */
export const useSwing = (kind: SwingKind = "acoes") =>
  useQuery({
    queryKey: kind === "fiis" ? ["swing", "fiis"] : ["swing"],
    queryFn: () => api.swing(kind),
    staleTime: STALE,
    refetchInterval: STALE,
  });
/** Base de terras raras: muda pouco; preço das ações da B3 atualiza a cada 30 min com o app aberto. */
export const useRareEarths = () =>
  useQuery({ queryKey: ["terras-raras"], queryFn: api.rareEarths, staleTime: 30 * 60 * 1000, refetchInterval: 30 * 60 * 1000 });
/** Catálogo da B3 para a busca: muda pouco, guarda por 1 dia. */
export const useTickers = () =>
  useQuery({ queryKey: ["tickers"], queryFn: api.tickers, staleTime: 24 * 60 * 60 * 1000, gcTime: 24 * 60 * 60 * 1000 });
export const useStock = (code: string) =>
  useQuery({ queryKey: ["stock", code], queryFn: () => api.stock(code), staleTime: STALE });

/** Perfil da empresa (modal do swing): só busca com o modal aberto; 404 = ainda não gerado, sem nova tentativa. */
export const useCompany = (code: string, enabled: boolean) =>
  useQuery({
    queryKey: ["company", code],
    queryFn: () => api.company(code),
    enabled,
    staleTime: 12 * 60 * 60 * 1000,
    retry: (count, e) => !(e instanceof ApiError && e.status === 404) && count < 2,
  });

/** Carteira: cotação muda durante o pregão; com a tela aberta, atualiza a cada 5 minutos. */
export const usePortfolio = () =>
  useQuery({ queryKey: ["portfolio"], queryFn: api.portfolio, staleTime: STALE, refetchInterval: STALE });

/**
 * Revisão da posição: o POST devolve a do dia (ou gera, chamando a IA, até ~1 min).
 * Ao gerar, a etiqueta de risco na Carteira muda: recarrega a carteira.
 */
export function useReview(code: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ["review", code],
    queryFn: async () => {
      const r = await api.positionReview(code);
      void qc.invalidateQueries({ queryKey: ["portfolio"] });
      return r;
    },
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
}

export function useReviewRefresh(code: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.positionReview(code, true),
    onSuccess: (r) => {
      qc.setQueryData(["review", code], r);
      void qc.invalidateQueries({ queryKey: ["portfolio"] });
    },
  });
}

/** Gravações da carteira: ao terminar, recarrega a carteira. */
/** Prévia do plano renovado: busca uma vez ao abrir, sem nova tentativa (erro vem com o motivo). */
export const useRenewPreview = (code: string) =>
  useQuery({ queryKey: ["renew", code], queryFn: () => api.renewPreview(code), staleTime: 0, gcTime: 0, retry: false });

export function usePortfolioMutation<T>(fn: (arg: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ["portfolio"] }) });
}
