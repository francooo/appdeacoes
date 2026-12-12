import "server-only";

/**
 * Notícias recentes para o assistente. Tavily se houver TAVILY_API_KEY; senão o RSS
 * público do Google News (mesmo esquema de b3/rare_earths_watch.py). Sempre com o
 * link da fonte; o texto da notícia não é guardado. Falha vira { erro }.
 */

type NewsItem = { titulo: string; veiculo: string | null; data: string | null; link: string; resumo?: string };

const cache = new Map<string, { at: number; value: NewsItem[] }>();
const TTL = 15 * 60_000;

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();

const isoDay = (v: string | null | undefined) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

async function tavily(query: string, days: number, key: string): Promise<NewsItem[]> {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, topic: "news", days, max_results: 6 }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Tavily ${res.status}`);
  const body = (await res.json()) as { results?: { title?: string; url?: string; published_date?: string; content?: string }[] };
  return (body.results ?? [])
    .filter((r) => r.url && r.title)
    .map((r) => ({
      titulo: r.title!,
      veiculo: (() => {
        try {
          return new URL(r.url!).hostname.replace(/^www\./, "");
        } catch {
          return null;
        }
      })(),
      data: isoDay(r.published_date),
      link: r.url!,
      resumo: (r.content ?? "").slice(0, 280),
    }));
}

async function googleNews(query: string, days: number): Promise<NewsItem[]> {
  const q = encodeURIComponent(`${query} when:${days}d`);
  const res = await fetch(`https://news.google.com/rss/search?q=${q}&hl=pt-BR&gl=BR&ceid=BR:pt-419`, {
    headers: { "User-Agent": "analise-de-acoes/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google News ${res.status}`);
  const xml = await res.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  const tag = (block: string, name: string) => {
    const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(block);
    return m ? decode(m[1]) : null;
  };
  return items.slice(0, 6).flatMap((it) => {
    const titulo = tag(it, "title");
    const link = tag(it, "link");
    if (!titulo || !link) return [];
    return [{ titulo, veiculo: tag(it, "source"), data: isoDay(tag(it, "pubDate")), link }];
  });
}

export async function searchNews(rawQuery: unknown, rawDays: unknown) {
  const query = String(rawQuery ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (query.length < 2) return { erro: "Informe o assunto da busca (ex.: Vale minério, Selic Copom)." };
  const days = Math.min(30, Math.max(1, Math.round(Number(rawDays) || 7)));
  const key = `${query.toLowerCase()}|${days}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return { consulta: query, dias: days, noticias: hit.value };

  const tavilyKey = process.env.TAVILY_API_KEY?.split(/[,\s]+/).find(Boolean);
  try {
    const news = tavilyKey ? await tavily(query, days, tavilyKey).catch(() => googleNews(query, days)) : await googleNews(query, days);
    cache.set(key, { at: Date.now(), value: news });
    return {
      consulta: query,
      dias: days,
      noticias: news,
      aviso: news.length ? "Cite o veículo e a data; não afirme nada que não esteja nos títulos/resumos." : "Nenhuma notícia encontrada no período.",
    };
  } catch {
    return { erro: "Busca de notícias indisponível agora." };
  }
}
