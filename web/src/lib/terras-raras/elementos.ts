/**
 * Os 17 elementos de terras raras: o que são e para que servem.
 * Texto educativo e estável (química e usos industriais), não depende de empresa.
 * Código puro, sem imports: a web e o app usam o mesmo arquivo.
 */

export type ElementGroup = "leve" | "pesada" | "outra";

export type UseTag =
  | "imas"
  | "veiculos"
  | "eolica"
  | "baterias"
  | "eletronicos"
  | "catalisadores"
  | "optica"
  | "saude"
  | "defesa"
  | "ligas";

export const USE_LABELS: Record<UseTag, string> = {
  imas: "Ímãs permanentes",
  veiculos: "Carros elétricos",
  eolica: "Energia eólica",
  baterias: "Baterias",
  eletronicos: "Eletrônicos e telas",
  catalisadores: "Catalisadores",
  optica: "Óptica e lasers",
  saude: "Saúde",
  defesa: "Defesa e aeroespacial",
  ligas: "Ligas metálicas",
};

export type RareEarthElement = {
  symbol: string;
  name: string;
  /** Número atômico, só para ordenar. */
  z: number;
  group: ElementGroup;
  /** Uma frase: para que serve. */
  summary: string;
  /** Usos principais, do mais importante para o menos. */
  uses: string[];
  tags: UseTag[];
  /** Por que importa na transição energética ou na indústria. */
  why: string;
};

export const GROUP_LABELS: Record<ElementGroup, string> = {
  leve: "Terra rara leve",
  pesada: "Terra rara pesada",
  outra: "Associada às terras raras",
};

/**
 * Agrupamento usual: leves do lantânio ao európio; pesadas do gadolínio ao
 * lutécio, mais o ítrio. O escândio costuma ficar à parte. Há fontes que
 * classificam de outro jeito (o gadolínio, por exemplo, às vezes entra nas leves).
 */
export const ELEMENTS: RareEarthElement[] = [
  {
    symbol: "Sc", name: "Escândio", z: 21, group: "outra",
    summary: "Deixa ligas de alumínio mais leves e resistentes.",
    uses: ["Ligas alumínio-escândio para aviões e peças de alto desempenho", "Células a combustível de óxido sólido"],
    tags: ["ligas", "defesa"],
    why: "Pouco usado hoje porque é caro e escasso; a demanda cresce com aviação e células a combustível.",
  },
  {
    symbol: "Y", name: "Ítrio", z: 39, group: "pesada",
    summary: "Base de lasers, LEDs e cerâmicas técnicas.",
    uses: ["Lasers YAG (indústria e medicina)", "Fósforos de LEDs e telas", "Zircônia estabilizada (cerâmicas, próteses dentárias)", "Supercondutores"],
    tags: ["optica", "eletronicos", "saude"],
    why: "Costuma ser o elemento mais abundante nas argilas iônicas, como as do Brasil.",
  },
  {
    symbol: "La", name: "Lantânio", z: 57, group: "leve",
    summary: "Catalisador do refino de petróleo e componente de baterias NiMH.",
    uses: ["Catalisadores de craqueamento (FCC) em refinarias", "Baterias de níquel-hidreto metálico (NiMH) de carros híbridos", "Lentes ópticas de alto índice"],
    tags: ["catalisadores", "baterias", "optica"],
    why: "Um dos mais abundantes e baratos; é o principal elo entre terras raras e baterias, mas nas de NiMH, não nas de lítio.",
  },
  {
    symbol: "Ce", name: "Cério", z: 58, group: "leve",
    summary: "Pó de polimento de vidro e catalisador automotivo.",
    uses: ["Polimento de vidros, telas e lentes", "Catalisadores de escapamento", "Aditivo em vidros e ligas"],
    tags: ["catalisadores", "eletronicos", "ligas"],
    why: "O mais abundante de todos; costuma sobrar na produção, o que pesa no preço do concentrado.",
  },
  {
    symbol: "Pr", name: "Praseodímio", z: 59, group: "leve",
    summary: "Par do neodímio nos ímãs mais fortes que existem.",
    uses: ["Ímãs NdFeB (o par NdPr)", "Ligas de magnésio para aviação", "Corante de vidros e cerâmicas"],
    tags: ["imas", "veiculos", "eolica", "ligas"],
    why: "Vendido junto com o neodímio como óxido NdPr; é um dos dois elementos que definem o valor de um projeto.",
  },
  {
    symbol: "Nd", name: "Neodímio", z: 60, group: "leve",
    summary: "Principal metal dos ímãs permanentes de motores elétricos e turbinas.",
    uses: ["Ímãs NdFeB de motores de carros elétricos", "Geradores de turbinas eólicas", "Fones, alto-falantes, discos rígidos e robôs", "Lasers Nd:YAG"],
    tags: ["imas", "veiculos", "eolica", "eletronicos", "defesa"],
    why: "É o elemento de maior demanda em valor; a China domina o refino e a fabricação dos ímãs.",
  },
  {
    symbol: "Pm", name: "Promécio", z: 61, group: "leve",
    summary: "Radioativo e quase inexistente na natureza.",
    uses: ["Baterias nucleares de nicho e pesquisa"],
    tags: [],
    why: "Não é minerado: só é obtido em reatores. Aparece aqui para completar a lista.",
  },
  {
    symbol: "Sm", name: "Samário", z: 62, group: "leve",
    summary: "Ímãs samário-cobalto, que aguentam altas temperaturas.",
    uses: ["Ímãs SmCo de mísseis, satélites e motores de alta temperatura", "Medicina nuclear"],
    tags: ["imas", "defesa", "saude"],
    why: "Considerado estratégico para defesa; cadeia ainda mais concentrada que a do neodímio.",
  },
  {
    symbol: "Eu", name: "Európio", z: 63, group: "leve",
    summary: "Dá a cor em telas e LEDs.",
    uses: ["Fósforos vermelho e azul de telas e lâmpadas", "Marcas de segurança em cédulas"],
    tags: ["eletronicos", "optica"],
    why: "A troca de lâmpadas fluorescentes por LED reduziu a demanda.",
  },
  {
    symbol: "Gd", name: "Gadolínio", z: 64, group: "pesada",
    summary: "Contraste de ressonância magnética.",
    uses: ["Contraste em exames de ressonância", "Barras de controle de reatores nucleares", "Aditivo de ímãs e ligas"],
    tags: ["saude", "imas"],
    why: "Uso médico estável; também entra em ímãs.",
  },
  {
    symbol: "Tb", name: "Térbio", z: 65, group: "pesada",
    summary: "Faz os ímãs de motor aguentarem o calor.",
    uses: ["Aditivo de ímãs NdFeB de alta temperatura (carros elétricos, eólica)", "Fósforo verde de telas", "Ligas magnetostritivas (sonares, atuadores)"],
    tags: ["imas", "veiculos", "eolica", "defesa"],
    why: "Raro e caro: poucos quilos por tonelada de minério valem muito. Junto com o disprósio, é o que diferencia as argilas iônicas.",
  },
  {
    symbol: "Dy", name: "Disprósio", z: 66, group: "pesada",
    summary: "Mantém a força do ímã quando o motor esquenta.",
    uses: ["Aditivo de ímãs NdFeB de motores de carros elétricos e turbinas", "Ligas magnetostritivas", "Iluminação de alta intensidade"],
    tags: ["imas", "veiculos", "eolica", "defesa"],
    why: "Sem ele, o ímã perde força acima de cerca de 100 °C. Quase todo o refino está na China, o que torna os projetos fora dela estratégicos.",
  },
  {
    symbol: "Ho", name: "Hólmio", z: 67, group: "pesada",
    summary: "Concentra campos magnéticos muito fortes.",
    uses: ["Peças polares de ímãs de alto campo", "Lasers cirúrgicos (urologia)"],
    tags: ["imas", "saude", "optica"],
    why: "Mercado pequeno e especializado.",
  },
  {
    symbol: "Er", name: "Érbio", z: 68, group: "pesada",
    summary: "Amplifica o sinal da internet nas fibras ópticas.",
    uses: ["Amplificadores de fibra óptica (EDFA)", "Lasers dermatológicos", "Corante rosa de vidros"],
    tags: ["optica", "eletronicos", "saude"],
    why: "Essencial para as redes de telecomunicação de longa distância.",
  },
  {
    symbol: "Tm", name: "Túlio", z: 69, group: "pesada",
    summary: "Lasers médicos e raio-X portátil.",
    uses: ["Lasers cirúrgicos", "Fontes de raio-X portáteis"],
    tags: ["saude", "optica"],
    why: "Um dos mais raros; uso de nicho.",
  },
  {
    symbol: "Yb", name: "Itérbio", z: 70, group: "pesada",
    summary: "Lasers de fibra industriais e relógios atômicos.",
    uses: ["Lasers de fibra para corte e solda", "Relógios atômicos", "Aditivo de aços"],
    tags: ["optica", "ligas"],
    why: "Uso crescente em manufatura com laser.",
  },
  {
    symbol: "Lu", name: "Lutécio", z: 71, group: "pesada",
    summary: "Detectores de PET e tratamento de câncer.",
    uses: ["Cristais detectores de tomografia PET", "Radiofármaco lutécio-177 contra câncer", "Catalisadores de refino"],
    tags: ["saude", "catalisadores"],
    why: "O mais caro dos lantanídeos; demanda puxada pela medicina nuclear.",
  },
];

/** Notas gerais que a tela mostra junto da lista de elementos. */
export const RARE_EARTH_NOTES = {
  baterias:
    "As baterias de lítio dos carros elétricos não usam terras raras. O elo é o motor: os ímãs de neodímio, praseodímio, disprósio e térbio. Nas baterias, as terras raras aparecem nas de níquel-hidreto metálico (NiMH), comuns em híbridos.",
  brasil:
    "O Brasil tem uma das maiores reservas do mundo. Há dois tipos principais de depósito: as argilas iônicas (Goiás, Minas Gerais, Bahia), ricas em elementos para ímãs e mais fáceis de processar, e a monazita, areia que também contém tório.",
} as const;
