/**
 * Terras raras × empresas: tipos, validação da base curada e as duas visões
 * da aba (por elemento e por empresa).
 *
 * Regra: todo vínculo tem fonte (link, título e data). Vínculo que deixa de valer
 * ganha `revogadoEm` e sai da tela, mas fica no arquivo. Se a base tiver erro,
 * `loadRareEarths()` lança exceção e o build da web falha.
 *
 * Os tipos são puros e o app os importa via @shared.
 */
import { ELEMENTS, USE_LABELS, type RareEarthElement, type UseTag } from "./elementos";

export * from "./elementos";

export type LinkType = "produz" | "projeto" | "processa" | "usa";

export const LINK_TYPES: LinkType[] = ["produz", "projeto", "processa", "usa"];

export const LINK_LABELS: Record<LinkType, string> = {
  produz: "Produz / extrai",
  projeto: "Projeto / pesquisa",
  processa: "Processa / ímãs",
  usa: "Usa",
};

export type Source = { url: string; titulo: string; data: string };

export type Company = {
  id: string;
  nome: string;
  controladora?: string;
  ticker: string | null;
  bolsa: string;
  naB3: boolean;
  projeto: { nome: string; local: string; estagio: string } | null;
  resumo: string;
  fonte?: Source;
};

export type CompanyLink = {
  empresa: string;
  /** Símbolos. Vazio = a fonte não detalha os elementos. */
  elementos: string[];
  tipo: LinkType;
  detalhe: string;
  fonte: Source;
  /** false = a página da fonte não pôde ser aberta para conferir; aparece como "a conferir". */
  conferido: boolean;
  verificadoEm: string;
  revogadoEm?: string;
  /** Por que foi revogado (fica no histórico). */
  motivoRevogacao?: string;
};

export type RareEarthBase = {
  verificadoEm: string;
  empresas: Company[];
  vinculos: CompanyLink[];
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Lista os problemas da base. Vazia = base válida. */
export function validateBase(base: RareEarthBase): string[] {
  const errors: string[] = [];
  const symbols = new Set(ELEMENTS.map((e) => e.symbol));
  const ids = new Set<string>();
  const checkSource = (where: string, f: Source | undefined, required: boolean) => {
    if (!f) {
      if (required) errors.push(`${where}: sem fonte`);
      return;
    }
    if (!/^https:\/\//.test(f.url ?? "")) errors.push(`${where}: fonte sem link https`);
    if (!f.titulo?.trim()) errors.push(`${where}: fonte sem título`);
    if (!DATE.test(f.data ?? "")) errors.push(`${where}: fonte sem data aaaa-mm-dd`);
  };

  if (!DATE.test(base.verificadoEm)) errors.push("base: verificadoEm inválido");
  for (const c of base.empresas) {
    if (ids.has(c.id)) errors.push(`empresa ${c.id}: id repetido`);
    ids.add(c.id);
    if (c.naB3 && !c.ticker) errors.push(`empresa ${c.id}: na B3 sem ticker`);
    checkSource(`empresa ${c.id}`, c.fonte, false);
  }
  base.vinculos.forEach((v, i) => {
    const where = `vínculo ${i + 1} (${v.empresa})`;
    if (!ids.has(v.empresa)) errors.push(`${where}: empresa inexistente`);
    if (!LINK_TYPES.includes(v.tipo)) errors.push(`${where}: tipo inválido`);
    for (const s of v.elementos) if (!symbols.has(s)) errors.push(`${where}: elemento ${s} inexistente`);
    if (!v.detalhe?.trim()) errors.push(`${where}: sem detalhe`);
    checkSource(where, v.fonte, true);
    if (typeof v.conferido !== "boolean") errors.push(`${where}: sem "conferido"`);
    if (!DATE.test(v.verificadoEm ?? "")) errors.push(`${where}: verificadoEm inválido`);
    if (v.revogadoEm !== undefined && !DATE.test(v.revogadoEm)) errors.push(`${where}: revogadoEm inválido`);
    if (v.revogadoEm && !v.motivoRevogacao?.trim()) errors.push(`${where}: revogado sem motivoRevogacao`);
  });
  return errors;
}

/** Dados de mercado da análise diária, quando a ação da B3 está nela. */
export type Quote = { price: number | null; changePct: number | null; score: number | null };

/** Um vínculo pronto para a tela, com a empresa embutida. */
export type LinkRow = CompanyLink & { company: Company; quote: Quote | null };

export type ElementView = RareEarthElement & { links: LinkRow[] };
export type CompanyView = Company & { links: LinkRow[]; elementos: string[]; quote: Quote | null };

export type RareEarthData = {
  verificadoEm: string;
  elements: ElementView[];
  companies: CompanyView[];
  /** Vínculos cuja fonte não detalha os elementos. */
  unspecified: LinkRow[];
  notes: { baterias: string; brasil: string };
};

export type RareEarthFilters = {
  elemento: string | null;
  uso: UseTag | null;
  tipo: LinkType | null;
  soB3: boolean;
};

export const DEFAULT_RE_FILTERS: RareEarthFilters = { elemento: null, uso: null, tipo: null, soB3: false };

const TYPE_ORDER: Record<LinkType, number> = { produz: 0, projeto: 1, processa: 2, usa: 3 };

/** Monta as visões a partir da base (já validada) e das cotações por ticker. */
export function buildViews(
  base: RareEarthBase,
  quotes: Record<string, Quote>,
  notes: RareEarthData["notes"],
): RareEarthData {
  const byId = new Map(base.empresas.map((c) => [c.id, c]));
  const quoteOf = (c: Company) => (c.naB3 && c.ticker ? (quotes[c.ticker] ?? null) : null);
  const rows: LinkRow[] = base.vinculos
    .filter((v) => !v.revogadoEm)
    .map((v) => {
      const company = byId.get(v.empresa)!;
      return { ...v, company, quote: quoteOf(company) };
    })
    .sort((a, b) => TYPE_ORDER[a.tipo] - TYPE_ORDER[b.tipo] || a.company.nome.localeCompare(b.company.nome, "pt-BR"));

  const elements = [...ELEMENTS]
    .sort((a, b) => a.z - b.z)
    .map((e) => ({ ...e, links: rows.filter((r) => r.elementos.includes(e.symbol)) }));

  const companies = base.empresas
    .map((c) => {
      const links = rows.filter((r) => r.empresa === c.id);
      const elementos = ELEMENTS.filter((e) => links.some((l) => l.elementos.includes(e.symbol))).map((e) => e.symbol);
      return { ...c, links, elementos, quote: quoteOf(c) };
    })
    .filter((c) => c.links.length > 0)
    .sort((a, b) => Math.min(...a.links.map((l) => TYPE_ORDER[l.tipo])) - Math.min(...b.links.map((l) => TYPE_ORDER[l.tipo])) || a.nome.localeCompare(b.nome, "pt-BR"));

  return { verificadoEm: base.verificadoEm, elements, companies, unspecified: rows.filter((r) => r.elementos.length === 0), notes };
}

/** Aplica os filtros da tela. Mesmo código na web e no app. */
export function filterViews(data: RareEarthData, f: RareEarthFilters) {
  const keep = (r: LinkRow) => (!f.tipo || r.tipo === f.tipo) && (!f.soB3 || r.company.naB3);
  const elements = data.elements
    .filter((e) => (!f.elemento || e.symbol === f.elemento) && (!f.uso || e.tags.includes(f.uso)))
    .map((e) => ({ ...e, links: e.links.filter(keep) }));
  const visible = new Set(elements.map((e) => e.symbol));
  const elementFiltered = Boolean(f.elemento || f.uso);
  const companies = data.companies
    .map((c) => {
      const links = c.links.filter(
        (l) => keep(l) && (!elementFiltered || l.elementos.some((s) => visible.has(s))),
      );
      return { ...c, links };
    })
    .filter((c) => c.links.length > 0);
  const unspecified = elementFiltered ? [] : data.unspecified.filter(keep);
  return { elements, companies, unspecified };
}

const LINK_TYPE_SET = new Set<string>(LINK_TYPES);

/** Lê os filtros da URL (web) ou do estado (app). */
export function readReFilters(get: (k: string) => string | null | undefined): RareEarthFilters {
  const tipo = get("tipo");
  const uso = get("uso");
  const elemento = get("elemento");
  return {
    elemento: elemento && ELEMENTS.some((e) => e.symbol === elemento) ? elemento : null,
    uso: uso && uso in USE_LABELS ? (uso as UseTag) : null,
    tipo: tipo && LINK_TYPE_SET.has(tipo) ? (tipo as LinkType) : null,
    soB3: get("b3") === "1",
  };
}

export function reFiltersQuery(f: RareEarthFilters) {
  const p = new URLSearchParams();
  if (f.elemento) p.set("elemento", f.elemento);
  if (f.uso) p.set("uso", f.uso);
  if (f.tipo) p.set("tipo", f.tipo);
  if (f.soB3) p.set("b3", "1");
  const s = p.toString();
  return s ? `?${s}` : "";
}
