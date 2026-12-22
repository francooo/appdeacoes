/**
 * Atualiza o catálogo de códigos da B3 usado na busca (web/src/lib/b3-tickers.json).
 *
 * Fonte: lista pública da brapi.dev (sem chave), com ações, units, FIIs, Fiagros,
 * FI-Infra e ETFs. BDRs ficam de fora. Rode de vez em quando (novas listagens são raras):
 *   node web/scripts/update-tickers.mjs
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "lib", "b3-tickers.json");

const TYPES = {
  stock: "acao",
  unit: "unit",
  fii: "fii",
  "fi-agro": "fiagro",
  "fi-infra": "fiinfra",
  etf: "etf",
  fip: "fundo",
  fidc: "fundo",
};

/** Nomes longos de fundos ficam legíveis na lista de sugestões. */
function cleanName(name, code) {
  let n = String(name ?? "").replace(/\s+/g, " ").trim();
  if (!n || n === code) return null;
  n = n
    .replace(/\s*-?\s*RESPONSABILIDADE LIMITADA/gi, "")
    .replace(/FUNDO DE INVESTIMENTO IMOBILI[ÁA]RIO/gi, "FII")
    .replace(/FUNDO DE INVESTIMENTO NAS CADEIAS PRODUTIVAS AGROINDUSTRIAIS/gi, "FIAGRO")
    .replace(/FUNDO DE [ÍI]NDICE/gi, "ETF")
    .replace(/CLASSE DE [ÍI]NDICE/gi, "ETF")
    .replace(/\s+-\s*$/, "")
    .trim();
  return n || null;
}

const all = [];
for (let page = 1; page < 10; page++) {
  const res = await fetch(`https://brapi.dev/api/quote/list?limit=2000&page=${page}`);
  if (!res.ok) throw new Error(`brapi respondeu ${res.status} na página ${page}`);
  const data = await res.json();
  all.push(...(data.stocks ?? []));
  if (!data.hasNextPage) break;
}

const byCode = new Map();
all
  // Mercado fracionário (PETR4F) vira o código do lote padrão; a lista às vezes só traz o fracionário.
  .map((s) => {
    const c = String(s.stock ?? "").toUpperCase().replace(/(\d)F$/, "$1");
    return { c, n: cleanName(s.name, s.stock) ?? cleanName(s.name, c), t: TYPES[s.subType ?? s.type] };
  })
  .filter((s) => /^[A-Z0-9]{4}\d{1,2}$/.test(s.c) && s.t)
  // fica o registro com nome (o do fracionário às vezes vem sem)
  .forEach((s) => {
    if (!byCode.get(s.c)?.n) byCode.set(s.c, s);
  });
const tickers = [...byCode.values()].sort((a, b) => a.c.localeCompare(b.c));

if (tickers.length < 500) throw new Error(`Só ${tickers.length} códigos: a lista parece incompleta, nada foi gravado.`);
writeFileSync(OUT, JSON.stringify(tickers) + "\n");
const count = tickers.reduce((m, t) => ({ ...m, [t.t]: (m[t.t] ?? 0) + 1 }), {});
console.log(`${tickers.length} códigos gravados em ${OUT}`, count);
