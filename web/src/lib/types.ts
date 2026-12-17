/**
 * Tipos dos dados do banco, sem dependência de servidor.
 * Usados pela web (db.ts) e pelo app mobile (via alias @shared).
 */

export type Analysis = {
  id: string;
  code: string;
  name: string | null;
  report_type: string | null;
  sentiment_score: number | null;
  operation_advice: string | null;
  trend_prediction: string | null;
  analysis_summary: string | null;
  raw_result: Record<string, unknown> | null;
  news_content: string | null;
  ideal_buy: number | null;
  secondary_buy: number | null;
  stop_loss: number | null;
  take_profit: number | null;
  created_at: string;
};

export type DailyBar = {
  date: string;
  close: number | null;
  pct_chg: number | null;
  ma5: number | null;
  ma10: number | null;
  ma20: number | null;
  volume: number | null;
};

export type SwingRun = {
  id: string;
  created_at: string;
  universe_size: number | null;
  screened: number | null;
  ibov_chg20: number | null;
  ibov_trend: string | null;
};

export type SwingAI = {
  veredito?: string;
  confianca?: string;
  tese?: string;
  gatilho_entrada?: string;
  /** Fechamento mínimo do gatilho (varreduras novas; nas antigas vem do texto). */
  gatilho_preco?: number | null;
  /** Volume mínimo do gatilho, em múltiplos da média de 20 dias. */
  gatilho_volume?: number | null;
  gestao?: string;
  horizonte?: string;
  riscos?: string[];
  checklist?: string[];
  news?: string[];
  model?: string;
};

export type SwingPick = {
  rank: number;
  code: string;
  name: string | null;
  setup: string | null;
  score: number | null;
  price: number | null;
  entry: number | null;
  stop: number | null;
  target: number | null;
  target2: number | null;
  risk_pct: number | null;
  reward_pct: number | null;
  rsi: number | null;
  atr_pct: number | null;
  fin_volume: number | null;
  rs20: number | null;
  selected: boolean;
  metrics: Record<string, unknown> | null;
  ai: SwingAI | null;
  /** Só no swing de FIIs: fundamentos da CVM + Yahoo usados no filtro de qualidade. */
  fundamentals?: FiiFundamentals | null;
};

/** Tipo da varredura: ações (swing de ações) ou FIIs. */
export type SwingKind = "acoes" | "fiis";

export type FiiFundamentals = {
  p_vp: number | null;
  dy_12m_pct: number | null;
  proventos_12m: number | null;
  pagamentos_12m: number;
  ultimo_provento: number | null;
  ultimo_provento_data: string | null;
  vp_cota: number | null;
  vp_12m_pct: number | null;
  segmento: string | null;
  mandato: string | null;
  gestao: string | null;
  cotistas: number | null;
  patrimonio: number | null;
  taxa_adm_mes_pct: number | null;
  informe_cvm: string | null;
};

export type MarketKey = "ibov" | "usd" | "brent";

export type MarketQuote = {
  key: MarketKey;
  label: string;
  date: string;
  close: number;
  changePct: number | null;
  high: number | null;
  low: number | null;
  series: number[];
};

/** Perfil da empresa (b3/company_profiles.py): dados do Yahoo + resumo da IA. */
export type CompanyInfo = {
  name: string;
  sector: string | null;
  industry: string | null;
  description: string | null;
  website: string | null;
  employees: number | null;
  city: string | null;
  state: string | null;
  market_cap: number | null;
  pe: number | null;
  pb: number | null;
  /** Em %. */
  roe: number | null;
  /** Em %. */
  net_margin: number | null;
  /** Em %. */
  dividend_yield: number | null;
  /** Em vezes (dívida ÷ patrimônio). */
  debt_to_equity: number | null;
  /** Em %. */
  revenue_growth: number | null;
  recommendation: string | null;
  analysts: number | null;
  target_mean: number | null;
  currency: string | null;
};

export type CompanySummary = { setor: string | null; o_que_faz: string; pontos: string[]; model?: string };

export type CompanyProfile = {
  code: string;
  updated_at: string;
  info: CompanyInfo;
  summary: CompanySummary | null;
};

/** Fechamento diário do mercado (b3/market_close.py). Variações em %. */
export type MarketCloseItem = { codigo: string; preco: number; variacao_pct: number };
export type MarketClose = {
  date: string;
  texto: string;
  /** Modelo da IA que escreveu o texto; null quando o texto foi montado pelo script. */
  model: string | null;
  data: {
    data: string;
    indices: { simbolo: string; nome: string; data: string; fechamento: number; variacao_pct: number | null }[];
    maiores_altas: MarketCloseItem[];
    maiores_quedas: MarketCloseItem[];
    acoes_acompanhadas: number;
    swing_indicacoes: number | null;
  };
};
