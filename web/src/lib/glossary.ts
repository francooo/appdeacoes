/** Explicações curtas exibidas nos balões (InfoTip) da tela de swing trade. */

export const GLOSSARY = {
  nota: "Pontuação técnica de 0 a 100: tendência, momento, força contra o Ibovespa e setup. Quanto maior, melhor o quadro gráfico.",
  setup:
    "Padrão gráfico encontrado. Rompimento: passou da máxima de 20 dias com volume alto. Pullback: recuou até a MM20 em tendência de alta. Tendência de alta: sobe de forma consistente.",
  preco: "Preço de fechamento do pregão anterior, usado na varredura para calcular entrada, stop e alvos.",
  agora: "Cotação do pregão de hoje, com cerca de 15 minutos de atraso (Yahoo Finance). Atualiza a cada 5 minutos.",
  entradaAte:
    "Maior preço de compra que ainda vale a pena. Acima dele, o ganho até o alvo 1 fica menor que 1,5× o risco até o stop. Calculado com o stop e o alvo da varredura.",
  gatilhoAgora:
    "Confere o gatilho de entrada da IA com a cotação de agora. \"Momento de entrada\": preço acima do gatilho, ainda na zona de entrada e, com o pregão encerrado, volume suficiente. O gatilho é de fechamento: durante o pregão o resultado é provisório; confirme perto das 17h.",
  prazo:
    "Quantos pregões você pretende ficar na operação. Ex.: comprar segunda e vender quarta = 3 pregões. Muda as colunas de saída e de ganho/risco no prazo.",
  saidaPrazo:
    "Saída realista no prazo escolhido: o alvo 1, se ele cabe na oscilação típica da ação nesse prazo (ATR × raiz dos pregões); senão, até onde essa oscilação costuma chegar. Verde: o alvo 1 cabe no prazo. É uma estimativa, não uma previsão de alta.",
  semPerda:
    "Preço mínimo de venda para não ter prejuízo, comprando ao preço de agora ou no gatilho de entrada (o que for maior): inclui os custos estimados da B3 (cerca de 0,06% ida e volta, sem corretagem). Abaixo disso é perda; no stop, a perda máxima planejada.",
  grPrazo:
    "Ganho até a saída no prazo dividido pelo risco até o stop, comprando ao preço de agora ou no gatilho de entrada (o que for maior: abaixo do gatilho não se compra). Verde a partir de 1,5×; vermelho abaixo de 1× (arrisca mais do que pode ganhar no prazo).",
  melhorPrazo:
    "Entre as ações com veredito Operar exibidas, a de maior ganho/risco no prazo escolhido. Âmbar quando mesmo a melhor arrisca mais do que pode ganhar (abaixo de 1×). Não é garantia de resultado.",
  situacao:
    "Onde o preço de agora está em relação ao plano: Na zona de entrada, Esticada (acima do \"Entrada até\"), Alvo 1 atingido ou Stop atingido. Muda durante o pregão; o veredito da IA não.",
  entrada:
    "Preço de referência da análise (último fechamento). A compra só deve ser feita quando o gatilho de entrada acontecer.",
  stop: "Preço de saída para limitar o prejuízo. Se a ação cair até esse valor, venda e encerre a operação. Vale por preço, não por prazo: pode acontecer no 1º dia ou no 10º.",
  alvo2r:
    "Preço para realizar o lucro. R é o seu risco (entrada − stop); 2R é ganhar o dobro do que arrisca. Ex.: entrada R$ 10 e stop R$ 9 → R = R$ 1 → alvo R$ 12.",
  alvo1: "Primeiro alvo de lucro = 2R: ganho de 2× o risco (entrada − stop). Costuma-se vender parte da posição aqui.",
  alvo2: "Segundo alvo de lucro = 3R: ganho de 3× o risco. Para a parte da posição que você manteve após o alvo 1.",
  risco: "Quanto o preço cai, em %, até o stop. É a perda por ação se o stop for acionado.",
  rsi: "Índice de força (0–100). Entre 50 e 68 indica alta saudável; acima de 70, sobrecomprado (risco de correção).",
  atr: "Oscilação média diária da ação (14 dias). Quanto maior, mais volátil e mais distante o stop precisa ficar.",
  vsIbov: "Desempenho da ação nos últimos 20 dias menos o do Ibovespa, em pontos percentuais. Positivo = mais forte que o mercado.",
  riscoManter:
    "Risco de manter a posição, comparando o dia da primeira compra com hoje. As regras do sistema dão o mínimo (stop atingido, queda maior que 2× a volatilidade ou perda da MM200 = alto; perda da MM50, força relativa negativa, saída do swing, liquidez pela metade ou prazo estourado = moderado); a IA pode subir o nível, nunca baixar. Não é ordem de compra ou venda.",
  forcaRelativa: "Variação da ação em 20 pregões menos a do Ibovespa no mesmo período. Positiva: a ação está rendendo mais que o mercado.",
  drawdown: "Maior queda de um topo até um fundo desde a primeira compra, pelo fechamento diário.",
  teseOriginal: "O que o swing dizia da ação no dia do plano: setup, nota, tese, gatilho e riscos da IA. A revisão diz se essa tese continua valendo.",
  divNota: "Nota de renda (0–100) calculada pelo sistema. Ações: DY médio de 5 anos (25), DY 12m (15), constância (15), crescimento dos proventos (10), payout entre 25% e 80% (15), ROE (10) e dívida líquida/EBITDA (10). FIIs: DY 12m contra o CDI líquido (30), estabilidade dos proventos (20), pagamentos em 12 meses (15), P/VP (15), VP preservado (10), liquidez e cotistas (10).",
  divTeto: "Preço máximo para o provento render o DY exigido, que acompanha a renda fixa (CDI líquido de IR = CDI × 0,85). Ações: DY exigido = maior entre 6% e metade do CDI líquido; teto = menor valor entre a média dos proventos dos 3 últimos anos e os de 12 meses, ÷ DY exigido. FIIs: DY exigido = 85% do CDI líquido; teto = proventos de 12 meses ÷ DY exigido.",
  divMargem: "Quanto o preço de agora está abaixo (+) ou acima (−) do preço teto: teto ÷ preço − 1.",
  divDy12: "Proventos pagos nos últimos 12 meses ÷ preço (Yahoo Finance). Em ações, inclui dividendos e JCP (o JCP tem 15% de IR na fonte); em FIIs, é isento de IR para pessoa física.",
  divDy5: "Média do DY dos 5 últimos anos completos (proventos do ano ÷ preço médio do ano). Mostra se o DY de hoje é recorrente ou um pico.",
  divAnos: "Em quantos dos 5 últimos anos completos a empresa pagou proventos. Só entram ações que pagaram em pelo menos 4.",
  divPayout: "Parte do lucro distribuída como provento (proventos de 12 meses ÷ lucro por ação). Entre 25% e 80% é saudável; acima de 100% a empresa paga mais do que lucra. Em units (ex.: TAEE11) fica sem dado, porque o Yahoo traz o lucro por ação e o provento por unit.",
  divRoe: "Retorno sobre o patrimônio (Yahoo Finance): lucro ÷ patrimônio líquido. Empresa com ROE alto gera caixa para pagar proventos.",
  divDivida: "Dívida líquida (dívida − caixa) ÷ EBITDA (Yahoo Finance). Até 2,5× é confortável; acima de 3,5× a dívida pode limitar os proventos. Não se aplica a bancos e seguradoras.",
  divEstabilidade: "Quanto os proventos mensais dos últimos 12 meses variam entre si (coeficiente de variação). Muito alta = paga quase o mesmo valor todo mês.",
  divSegmento: "Segmento do fundo no informe mensal da CVM.",
  vsIfix: "Desempenho do FII nos últimos 20 dias menos o do IFIX (medido pelo ETF XFIX11), em pontos percentuais, com os proventos descontados do histórico. Positivo = mais forte que os FIIs em geral.",
  fiiPvp: "Preço ÷ valor patrimonial da cota (último informe mensal da CVM). Abaixo de 1 = a cota custa menos que o patrimônio por cota. No swing de FIIs só entram fundos entre 0,70 e 1,15: abaixo de 0,70 o mercado costuma enxergar problema; acima de 1,15 está caro.",
  fiiDy: "Proventos pagos nos últimos 12 meses ÷ preço de agora (Yahoo Finance). Provento de FII é isento de IR para pessoa física. Só entram fundos com DY entre 8% e 20% (acima disso costuma ser pagamento não recorrente).",
  fiiPagamentos: "Quantos meses o fundo pagou provento nos últimos 12. Só entram fundos com pelo menos 10 pagamentos.",
  fiiVp12m: "Variação do valor patrimonial da cota em cerca de 12 meses (CVM). Queda maior que 10% tira o fundo do swing: sinal de perda de patrimônio.",
  fiiFiltro: "Filtro de qualidade obrigatório: liquidez ≥ R$ 1 mi/dia, P/VP entre 0,70 e 1,15, DY 12m entre 8% e 20%, pelo menos 10 pagamentos em 12 meses e VP/cota sem queda maior que 10%. Universo: FIIs para investidores em geral com patrimônio ≥ R$ 300 mi e ≥ 5 mil cotistas (CVM).",
  liquidez: "Volume financeiro médio negociado por dia (20 dias). Mais liquidez = mais fácil comprar e vender pelo preço visto.",
  volume: "Volume do último pregão comparado à média de 20 dias. Ex.: 1,5x = 50% acima do normal.",
  distMM20: "Distância do preço até a média de 20 dias. Muito acima (> 8%) indica ação esticada, com risco de recuo.",
  horizonte:
    "Prazo estimado pela IA para a operação. Se nem o stop nem o alvo forem atingidos nesse período, reavalie ou encerre.",
  ia: "Veredito da IA para o setup, dado com o fechamento do pregão anterior: não muda durante o dia. Confira a coluna Situação antes de comprar. Passe o mouse sobre cada veredito para ver o que fazer.",
  gatilho: "Condição objetiva que precisa acontecer antes de comprar. Sem o gatilho, não entre.",
  gestao: "Como conduzir a operação depois de entrar: onde subir o stop, quando realizar parcial etc.",
  ganhoRisco:
    "G/R (ganho/risco): quanto você pode ganhar até o alvo dividido por quanto pode perder até o stop, comprando ao preço considerado. Ex.: 2× = ganho possível de 2 reais para cada 1 real de risco. O sistema considera boa entrada a partir de 1,5×; abaixo de 1×, arrisca mais do que pode ganhar.",
  // Carteira
  cartPrecoMedio: "Média das suas compras, ponderada pela quantidade. Vender não muda o preço médio; quando a posição zera, a próxima compra começa um médio novo.",
  cartAgora: "Cotação do pregão com cerca de 15 minutos de atraso (Yahoo Finance). Atualiza a cada 5 minutos.",
  cartResultado: "Valor da posição agora menos o que você pagou (quantidade × preço médio). Em aberto até vender; não inclui corretagem nem impostos.",
  cartStop: "Preço em que o plano manda encerrar para limitar a perda. Vem do plano do swing ou da volatilidade (mínima de 10 dias ou 2× a oscilação média abaixo do preço). Vale colocar a ordem de stop na corretora.",
  cartAlvo1: "Primeira faixa de lucro: ganho de 2× o risco (preço − stop). Ao chegar aqui, o plano manda vender parte e subir o stop para o preço médio.",
  cartAlvo2: "Segunda faixa de lucro: ganho de 3× o risco. Ao chegar aqui, o plano está cumprido e manda vender o restante.",
  cartFaixas: "A barra vai do stop (esquerda, vermelho) ao alvo 2 (direita, verde). A bolinha é o preço de agora: quanto mais à direita, mais perto dos alvos; quanto mais à esquerda, mais perto do stop. Passe o mouse na barra de cada ação para ver os valores.",
  cartNaOperacao: "Pregões (dias úteis) e semanas desde a primeira compra, comparados com o prazo do plano (padrão de 15 pregões = 3 semanas).",
  tdSelic: "Taxa básica de juros definida pelo Copom (Banco Central). Vale até a próxima reunião e serve de referência para o Tesouro Selic e o CDI.",
  tdCdi: "Taxa média dos empréstimos entre bancos, quase igual à Selic. É a referência de CDBs e fundos de renda fixa: \"100% do CDI\".",
  tdIpca: "Inflação oficial acumulada nos últimos 12 meses (IBGE, via Banco Central). Os títulos IPCA+ pagam essa inflação mais a taxa fixa.",
  tdTaxa: "Rentabilidade anual que você trava ao comprar hoje e levar até o vencimento. No Tesouro Selic é o que se soma à Selic; no IPCA+, o que se soma à inflação; no Prefixado, a taxa total.",
  tdPreco: "Preço de 1 título inteiro (PU de compra) na manhã do dia indicado. Não é preciso comprar um inteiro: dá para comprar frações.",
  tdMinimo: "Investimento mínimo do Tesouro Direto: 1% do preço do título, com piso de R$ 30.",
  tdFaixa: "Menor e maior taxa de compra deste título nos últimos 12 meses.",
  tdSinal: "Compara a taxa de hoje com a média dos últimos 12 meses. Taxa acima da média é melhor para quem compra agora; para quem já tem o título, taxa subindo faz o preço cair se vender antes do vencimento. É só informação, não recomendação.",
  fechamento: "Resumo do último pregão, montado todo dia útil depois do fechamento da B3 (por volta das 18h30). Variações do dia do Ibovespa, IFIX, dólar, S&P 500 e Brent (Yahoo Finance) e as maiores altas e quedas entre as ações acompanhadas no painel. O texto é escrito pela IA usando só esses números: ela não calcula nem recomenda nada. O S&P 500 pode estar parcial se a bolsa americana ainda não tinha fechado.",
  cartCaixa: "Dinheiro parado na corretora segundo o sistema: aportes − retiradas + proventos − taxas + ajustes − compras + vendas. Confira com o saldo disponível da corretora para ver se está tudo lançado.",
  cartAportado: "Quanto você colocou na corretora menos o que retirou.",
  cartPatrimonio: "Caixa + valor de mercado das ações que você tem agora.",
  cartResultadoTotal: "Patrimônio menos o aportado líquido: quanto você ganhou ou perdeu no total, somando operações encerradas, posições em aberto, proventos e taxas lançados.",
  cartConferencia: "Digite o saldo disponível que aparece na corretora. O sistema compara com o caixa calculado; a diferença pode virar um ajuste registrado (fica no histórico e pode ser anulado).",
  cart52: "Menor e maior preço de fechamento dos últimos 12 meses (cerca de 250 pregões, Yahoo Finance). \"Nova máxima\" ou \"nova mínima\" quer dizer que o preço de agora passou do limite do ano; \"perto\" é a menos de 2%. Com os Avisos da carteira ligados, o app avisa quando a ação renova a máxima ou a mínima.",
  cartOrientacao: "O que o plano manda agora, nesta ordem de prioridade: stop atingido (vender) → alvo 2 (vender o restante) → alvo 1 (realizar parte) → momento de reforço (pode comprar mais) → prazo vencido (reavaliar: renovar o plano ou encerrar) → manter.",
  cartAcaoSugerida: "Como funciona a ação sugerida: stop ou alvo 2 → vender 100%; alvo 1 → vender cerca de metade (uma vez por ciclo) e subir o stop para o preço médio; momento de reforço → comprar até o tamanho do limite de 1% de risco (perda até o stop de no máximo 1% do patrimônio), dentro do caixa livre; perda até o stop acima de 1,5% do patrimônio → reduzir até o limite; nos outros casos, manter. Precisa do caixa lançado para calcular o tamanho. Regras fixas; não é recomendação.",
  prazoVencido: "O plano do swing tem prazo (15 pregões, cerca de 3 semanas). Se ele passa sem o preço chegar ao stop nem ao alvo, a tese não se confirmou no tempo previsto. O sistema gera sozinho a revisão do dia (o que mudou desde a compra e o risco de manter) e você decide: renovar o plano (faixas novas a partir do preço de hoje, prazo recomeça) ou encerrar a posição. Nada muda sem o seu clique.",
  // Terras raras
  reLeve: "Terras raras leves: do lantânio ao európio. Mais abundantes; incluem o neodímio e o praseodímio dos ímãs.",
  rePesada:
    "Terras raras pesadas: do gadolínio ao lutécio, mais o ítrio. Mais escassas e caras; incluem o disprósio e o térbio, que deixam os ímãs resistentes ao calor.",
  argilaIonica:
    "Depósito em que as terras raras ficam presas na argila e saem com uma lavagem química simples, sem moer rocha. Costuma ter mais terras raras pesadas. É o tipo dos projetos de Goiás e Minas Gerais.",
  monazita: "Mineral (areia) com terras raras leves e tório, que é radioativo. Exige licença nuclear para processar.",
  ndpr: "Óxido de neodímio e praseodímio, vendidos juntos. É o principal insumo dos ímãs de motores elétricos e define boa parte do valor de um projeto.",
  vinculo:
    "Como a empresa se liga ao elemento. Produz: mina em operação. Projeto: mina em estudo ou implantação. Processa: separa, refina ou fabrica ímãs e ligas. Usa: compra o material ou componentes feitos com ele.",
  aConferir:
    "A página da fonte não pôde ser aberta para conferir o que ela diz. A informação veio de um resumo de busca: confira antes de usar.",
  foraB3: "Empresa de fora da B3 (listada no exterior ou de capital fechado). Aparece para mostrar o ecossistema, mas não dá para comprar a ação pela B3.",
} as const;

const VERDICTS: Record<string, string> = {
  Operar:
    "Setup válido. Compre somente quando o gatilho de entrada acontecer, já com stop e alvo definidos.",
  Aguardar:
    "Ainda não compre. Espere o gatilho de entrada acontecer (ex.: fechar acima de um preço). Se não acontecer, não opere.",
  Evitar: "Não opere. O risco está maior que o potencial de ganho neste momento.",
};

/** Explicação do veredito, com o gatilho específico da ação quando houver. */
export function verdictHelp(veredito: string, gatilho?: string | null): string {
  const base = VERDICTS[veredito] ?? "Avaliação da IA sobre o setup.";
  return gatilho && veredito !== "Evitar" ? `${base}\nGatilho: ${gatilho}` : base;
}
