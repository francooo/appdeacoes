/**
 * Base de estudo do assistente: textos curtos e curados sobre investimentos.
 * A IA explica A PARTIR destes trechos (ferramenta "estudar"); não inventa regra.
 * Mudança aqui entra por PR, como a base de terras raras.
 *
 * Regras de imposto mudam: cada trecho de tributação diz a partir de quando vale
 * e a resposta deve sugerir conferir na Receita Federal ou com um contador.
 * Revisado em: dez/2026.
 */

export type KnowledgeEntry = { id: string; titulo: string; tags: string[]; texto: string; fonte: string };

export const KNOWLEDGE: KnowledgeEntry[] = [
  // ------------------------------------------------------------------ FIIs
  {
    id: "fii-o-que-e",
    titulo: "O que é um fundo imobiliário (FII)",
    tags: ["fii", "fundo imobiliario", "cota", "aluguel", "rendimento", "imoveis"],
    texto:
      "FII é um fundo negociado na bolsa (código terminado em 11) que investe em imóveis ou em títulos ligados a imóveis. Quem compra a cota vira cotista e recebe, em geral todo mês, parte do resultado do fundo (aluguéis ou juros). Por lei, o fundo distribui ao menos 95% do lucro apurado em regime de caixa, no mínimo a cada semestre. A cota oscila na bolsa como uma ação.",
    fonte: "Lei 8.668/1993 (art. 10) e material educacional da CVM (Portal do Investidor)",
  },
  {
    id: "fii-tipos",
    titulo: "Tipos de FII: tijolo, papel, híbrido e fundo de fundos",
    tags: ["fii", "tijolo", "papel", "cri", "hibrido", "fof", "fundo de fundos", "shopping", "logistica", "lajes"],
    texto:
      "Tijolo: é dono de imóveis (shoppings, galpões logísticos, lajes corporativas, agências) e vive de aluguel; riscos principais são vacância e inadimplência. Papel: compra títulos de dívida imobiliária (CRI, LCI) e vive de juros, muitas vezes atrelados ao CDI ou à inflação; risco principal é o crédito de quem deve. Híbrido: mistura os dois. Fundo de fundos (FOF): compra cotas de outros FIIs. O segmento de cada fundo aparece no informe mensal da CVM.",
    fonte: "Material educacional da CVM e B3 sobre FIIs",
  },
  {
    id: "fii-indicadores",
    titulo: "Indicadores de FII: P/VP, dividend yield, vacância e liquidez",
    tags: ["fii", "p/vp", "pvp", "valor patrimonial", "dividend yield", "dy", "vacancia", "liquidez", "indicadores"],
    texto:
      "P/VP = preço da cota ÷ valor patrimonial da cota. Abaixo de 1, a bolsa paga menos do que o patrimônio contábil; acima de 1, paga mais. Não é sinal de compra sozinho: o patrimônio pode estar superavaliado ou o fundo pode ter problemas. Dividend yield (DY) de 12 meses = proventos pagos em 12 meses ÷ preço; rendimento passado não garante o futuro. Vacância é a parte dos imóveis sem inquilino (fundos de tijolo). Liquidez é o volume negociado por dia: fundos pouco negociados são mais difíceis de vender sem desconto.",
    fonte: "Definições de mercado; P/VP e DY no sistema calculados com dados da CVM e do Yahoo",
  },
  {
    id: "fii-riscos",
    titulo: "Riscos de FII",
    tags: ["fii", "risco", "vacancia", "inadimplencia", "juros", "credito", "concentracao"],
    texto:
      "Riscos comuns: vacância e inadimplência (tijolo); calote dos devedores dos CRIs (papel); juros altos, que derrubam o preço das cotas porque a renda fixa fica mais atrativa; concentração em poucos imóveis ou inquilinos; liquidez baixa; e emissões de novas cotas abaixo do valor de mercado, que diluem o cotista. Fundo imobiliário não tem garantia do FGC.",
    fonte: "Material educacional da CVM (Portal do Investidor)",
  },
  // ------------------------------------------------------------------ exterior
  {
    id: "reit",
    titulo: "REITs: os fundos imobiliários dos EUA",
    tags: ["reit", "reits", "eua", "exterior", "imobiliario", "vnq", "dividendos"],
    texto:
      "REIT (Real Estate Investment Trust) é a empresa ou fundo imobiliário listado dos EUA. É obrigado a distribuir ao menos 90% do lucro tributável. Exemplos de ETF que reúnem vários REITs: VNQ. Para o investidor brasileiro, há câmbio (o dólar entra no resultado) e os dividendos de ações americanas sofrem retenção de 30% de imposto nos EUA para não residentes, em regra.",
    fonte: "IRS/SEC (regra dos 90%) e tratado de retenção na fonte dos EUA para não residentes",
  },
  {
    id: "etf",
    titulo: "ETFs: fundos de índice",
    tags: ["etf", "indice", "bova11", "ivvb11", "spy", "fundo de indice", "diversificacao"],
    texto:
      "ETF é um fundo negociado na bolsa que replica um índice (ex.: BOVA11 replica o Ibovespa; IVVB11 replica o S&P 500 em reais; SPY é o S&P 500 nos EUA). Dá diversificação com uma só compra e tem taxa baixa. O resultado acompanha o índice, para cima e para baixo; não há gestor escolhendo ações.",
    fonte: "B3 e material educacional da CVM sobre ETFs",
  },
  {
    id: "bdr",
    titulo: "BDRs: ações de fora negociadas na B3",
    tags: ["bdr", "exterior", "acoes americanas", "aapl34", "b3"],
    texto:
      "BDR (Brazilian Depositary Receipt) é um recibo negociado na B3 que representa ações de empresas estrangeiras (ex.: AAPL34 para a Apple). Permite investir em empresas de fora em reais, pela corretora brasileira. O preço segue a ação lá fora e o câmbio.",
    fonte: "B3 e material educacional da CVM sobre BDRs",
  },
  // ------------------------------------------------------------------ renda fixa e juros
  {
    id: "selic-cdi",
    titulo: "Selic e CDI: os juros de referência",
    tags: ["selic", "cdi", "juros", "copom", "renda fixa", "taxa basica"],
    texto:
      "A Selic meta é a taxa básica de juros, definida pelo Copom do Banco Central a cada cerca de 45 dias. O CDI é a taxa dos empréstimos entre bancos e anda colado na Selic. Muitos investimentos de renda fixa rendem um percentual do CDI (ex.: 100% do CDI). Quando os juros sobem, a renda fixa fica mais atrativa e ações e FIIs costumam sofrer; quando caem, o efeito tende a ser o inverso.",
    fonte: "Banco Central do Brasil",
  },
  {
    id: "tesouro-direto",
    titulo: "Tesouro Direto: Selic, Prefixado e IPCA+",
    tags: ["tesouro", "tesouro direto", "selic", "prefixado", "ipca", "renda fixa", "marcacao a mercado"],
    texto:
      "Tesouro Selic: acompanha a Selic e oscila pouco; serve para reserva. Tesouro Prefixado: taxa fixa definida na compra. Tesouro IPCA+: paga a inflação mais uma taxa fixa. Prefixado e IPCA+ sofrem marcação a mercado: se vendidos antes do vencimento, podem render mais ou menos que o contratado. São títulos do governo federal.",
    fonte: "Tesouro Nacional (tesourodireto.com.br)",
  },
  {
    id: "fgc",
    titulo: "FGC: o que tem e o que não tem garantia",
    tags: ["fgc", "garantia", "cdb", "lci", "lca", "poupanca", "risco"],
    texto:
      "O Fundo Garantidor de Créditos cobre até R$ 250 mil por CPF por instituição (com teto global de R$ 1 milhão a cada 4 anos) em produtos como poupança, CDB, LCI e LCA. Não cobre ações, FIIs, ETFs, fundos de investimento, debêntures nem títulos do Tesouro (estes têm o risco do governo federal).",
    fonte: "FGC (fgc.org.br)",
  },
  // ------------------------------------------------------------------ impostos (pessoa física)
  {
    id: "ir-acoes",
    titulo: "Imposto de renda em ações (pessoa física)",
    tags: ["imposto", "ir", "acoes", "isencao", "20 mil", "swing trade", "day trade", "darf", "ganho de capital"],
    texto:
      "Operações comuns (incluindo swing trade): 15% sobre o lucro. Vendas de ações no mercado à vista que somem até R$ 20 mil no mês ficam isentas (a isenção não vale para FIIs, ETFs, BDRs nem day trade). Day trade: 20% sobre o lucro, sem isenção. O imposto é pago pelo próprio investidor via DARF até o último dia útil do mês seguinte à venda com lucro. Prejuízos podem ser compensados com lucros futuros do mesmo tipo de operação.",
    fonte: "Receita Federal (regras de renda variável em vigor em 2026). Confira na Receita ou com um contador.",
  },
  {
    id: "ir-fii",
    titulo: "Imposto de renda em FIIs (pessoa física)",
    tags: ["imposto", "ir", "fii", "rendimento", "isento", "ganho de capital", "20%"],
    texto:
      "Lucro na venda de cotas de FII: 20%, sem a isenção de R$ 20 mil, pago via DARF. Os rendimentos mensais são isentos para pessoa física quando o fundo tem cotas negociadas em bolsa e pelo menos 100 cotistas, e o investidor (com parentes até o 2º grau) não tem 10% ou mais das cotas nem direito a 10% ou mais dos rendimentos.",
    fonte: "Lei 11.033/2004 (art. 3º) com a redação da Lei 14.754/2023. Regras em vigor em 2026; confira na Receita ou com um contador.",
  },
  {
    id: "ir-dividendos-2026",
    titulo: "Dividendos de ações e a nova retenção de 2026",
    tags: ["imposto", "dividendos", "jcp", "juros sobre capital proprio", "50 mil", "2026", "retencao"],
    texto:
      "Dividendos de ações seguem isentos na regra geral, mas a Lei 15.270/2025 criou, a partir de 2026, a retenção de 10% na fonte quando uma mesma empresa paga mais de R$ 50 mil em lucros e dividendos no mês à mesma pessoa física, e um imposto mínimo para rendas altas no ajuste anual. Juros sobre capital próprio (JCP) têm imposto retido na fonte.",
    fonte: "Lei 15.270/2025. Regra nova: confira os detalhes atualizados na Receita ou com um contador.",
  },
  {
    id: "ir-exterior",
    titulo: "Imposto em investimentos no exterior (conta lá fora)",
    tags: ["imposto", "exterior", "offshore", "conta no exterior", "stocks", "reit", "15%", "anual"],
    texto:
      "Desde 2024, rendimentos e ganhos de aplicações financeiras no exterior da pessoa física são tributados em 15%, apurados uma vez por ano na declaração de ajuste. Dividendos de ações americanas ainda sofrem retenção nos EUA; a compensação desse imposto segue as regras da Receita. BDRs comprados na B3 seguem a regra de renda variável do Brasil (15% no lucro, sem a isenção de R$ 20 mil).",
    fonte: "Lei 14.754/2023. Confira na Receita ou com um contador.",
  },
  {
    id: "come-cotas",
    titulo: "Come-cotas",
    tags: ["come-cotas", "come cotas", "fundos", "imposto", "maio", "novembro"],
    texto:
      "Come-cotas é a cobrança antecipada de imposto de renda nos fundos de investimento abertos, em maio e novembro, que reduz a quantidade de cotas. Não se aplica a ações, FIIs nem ETFs de ações negociados em bolsa.",
    fonte: "Receita Federal (tributação de fundos). Confira na Receita ou com um contador.",
  },
  // ------------------------------------------------------------------ conceitos gerais
  {
    id: "diversificacao",
    titulo: "Diversificação e tamanho de posição",
    tags: ["diversificacao", "risco", "carteira", "tamanho de posicao", "gestao de risco", "alocacao"],
    texto:
      "Diversificar é espalhar o dinheiro entre ativos que não caem todos juntos (setores, classes como ações, FIIs e renda fixa, e países). No trade, uma regra comum de gestão de risco é limitar a perda de cada operação a uma pequena parte do capital (ex.: 1% a 2%), ajustando a quantidade pela distância até o stop.",
    fonte: "Princípios gerais de gestão de risco",
  },
  {
    id: "dividendos-acoes",
    titulo: "Dividendos e JCP de ações: data-com e data-ex",
    tags: ["dividendos", "jcp", "data com", "data ex", "proventos", "acoes"],
    texto:
      "Para receber um provento é preciso ter a ação no fim do pregão da data-com. No dia seguinte (data-ex) a ação passa a ser negociada sem o direito e o preço costuma cair perto do valor do provento. Dividend yield alto pode vir de lucro que não se repete ou de queda forte do preço.",
    fonte: "B3 e material educacional da CVM",
  },
  {
    id: "valuation-basico",
    titulo: "Indicadores de ações: P/L, P/VP, ROE e dívida",
    tags: ["p/l", "pl", "p/vp", "roe", "divida", "valuation", "fundamentos", "margem"],
    texto:
      "P/L = preço ÷ lucro por ação: quantos anos de lucro atual o preço representa. P/VP = preço ÷ patrimônio por ação. ROE = lucro ÷ patrimônio: a rentabilidade do capital dos sócios. Dívida líquida/EBITDA mede quantos anos de geração de caixa pagam a dívida. Compare sempre com empresas do mesmo setor e com o histórico da própria empresa.",
    fonte: "Definições de mercado",
  },
];

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9/%\s]/g, " ");

const STOP = new Set(["o", "a", "os", "as", "de", "da", "do", "das", "dos", "e", "em", "no", "na", "que", "um", "uma", "para", "por", "com", "como", "qual", "quais", "sobre", "me", "eu", "se", "ou"]);

/** Palavras da busca, sem acento e com plural simples removido. */
function terms(q: string) {
  return normalize(q)
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));
}

/** Trechos mais relevantes para o tema (título vale 3, tags 2, texto 1). */
export function searchKnowledge(query: string, limit = 3) {
  const qs = terms(query);
  if (qs.length === 0) return [];
  return KNOWLEDGE.map((e) => {
    const title = normalize(e.titulo);
    const tags = normalize(e.tags.join(" "));
    const body = normalize(e.texto);
    const score = qs.reduce((acc, t) => acc + (title.includes(t) ? 3 : 0) + (tags.includes(t) ? 2 : 0) + (body.includes(t) ? 1 : 0), 0);
    return { e, score };
  })
    .filter((x) => x.score >= 2) // uma palavra só no corpo do texto não basta
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ e }) => ({ titulo: e.titulo, texto: e.texto, fonte: e.fonte }));
}
