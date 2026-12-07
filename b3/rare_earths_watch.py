"""
Busca semanal de novidades sobre terras raras no Brasil.

Só SUGERE mudanças na base curada (web/src/lib/terras-raras/vinculos.json):
o workflow abre um Pull Request e nada vai para o ar sem o merge de uma pessoa.

1. Busca notícias da última semana: Tavily (se houver TAVILY_API_KEY) ou o RSS
   público do Google News (sem chave).
2. Pede ao modelo da Groq só uma extração estruturada (empresa, elementos, tipo,
   detalhe e qual notícia sustenta). Nada de conhecimento próprio do modelo.
3. Valida: a fonte tem de ser uma das notícias buscadas (link real), os elementos
   e tipos têm de existir, e o vínculo não pode repetir um que já está na base.
4. Grava as sugestões no JSON (sempre com "conferido": false) e escreve o texto
   do Pull Request.

Uso:
    python b3/rare_earths_watch.py [--pr-body caminho.md]
Sai com código 0 mesmo sem novidade; o workflow só abre PR se o JSON mudou.

Lê apenas notícias públicas. Não usa DATABASE_URL, dado pessoal ou de cliente.
"""
from __future__ import annotations

import argparse
import datetime as dt
import email.utils
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

from openai import APIStatusError, OpenAI, RateLimitError

ROOT = Path(__file__).resolve().parent.parent
BASE_FILE = ROOT / "web" / "src" / "lib" / "terras-raras" / "vinculos.json"
ELEMENTS_FILE = ROOT / "web" / "src" / "lib" / "terras-raras" / "elementos.ts"

DAYS = int(os.environ.get("RE_WATCH_DAYS", 8))
MAX_NEWS = int(os.environ.get("RE_WATCH_MAX_NEWS", 40))
MODELS = [m.strip() for m in os.environ.get(
    "GROQ_MODELS", "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",") if m.strip()]
TYPES = {"produz", "projeto", "processa", "usa"}
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
UA = "Mozilla/5.0 (compatible; analise-de-acoes/1.0)"

GENERAL_QUERIES = [
    "terras raras Brasil mineração",
    "terras raras projeto Goiás OR \"Minas Gerais\" OR Bahia",
    "ímãs de terras raras Brasil",
    "rare earths Brazil project",
    "B3 terras raras empresa",
]


# ----------------------------------------------------------------------------- base

def load_base() -> dict:
    return json.loads(BASE_FILE.read_text(encoding="utf-8"))


def save_base(base: dict) -> None:
    """JSON com 2 espaços e listas de textos numa linha (diffs curtos no PR)."""
    text = json.dumps(base, ensure_ascii=False, indent=2)
    text = re.sub(
        r"\[\s*((?:\"[^\"\n]*\"\s*,\s*)*\"[^\"\n]*\")\s*\]",
        lambda m: "[" + ", ".join(s.strip() for s in m.group(1).split(",")) + "]",
        text,
    )
    text = re.sub(r"\[\s+\]", "[]", text)
    BASE_FILE.write_text(text + "\n", encoding="utf-8")


def element_symbols() -> set[str]:
    src = ELEMENTS_FILE.read_text(encoding="utf-8")
    return set(re.findall(r'symbol:\s*"([A-Z][a-z]?)"', src))


# ----------------------------------------------------------------------------- busca

def _get(url: str, data: bytes | None = None, headers: dict | None = None, timeout: int = 20) -> bytes:
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:  # noqa: S310 - URLs fixas (Tavily/Google News)
        return r.read()


def search_tavily(query: str, key: str) -> list[dict]:
    body = json.dumps({"query": query, "topic": "news", "days": DAYS, "max_results": 8}).encode()
    raw = _get("https://api.tavily.com/search", body,
               {"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    out = []
    for r in json.loads(raw).get("results", []):
        date = _iso_date(r.get("published_date"))
        out.append({"title": r.get("title") or "", "url": r.get("url") or "",
                    "date": date, "snippet": (r.get("content") or "")[:500]})
    return out


def search_google_news(query: str) -> list[dict]:
    q = urllib.parse.quote(f"{query} when:{DAYS}d")
    raw = _get(f"https://news.google.com/rss/search?q={q}&hl=pt-BR&gl=BR&ceid=BR:pt-419")
    out = []
    for item in ET.fromstring(raw).iter("item"):
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        source = (item.findtext("source") or "").strip()
        out.append({"title": title, "url": link, "date": _iso_date(item.findtext("pubDate")),
                    "snippet": f"Veículo: {source}" if source else ""})
    return out


def _iso_date(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return email.utils.parsedate_to_datetime(value).date().isoformat()
    except (TypeError, ValueError):
        pass
    m = re.match(r"(\d{4}-\d{2}-\d{2})", value)
    return m.group(1) if m else None


def gather_news(base: dict) -> list[dict]:
    names = [c["nome"] for c in base["empresas"]]
    queries = GENERAL_QUERIES + [f"\"{n}\" terras raras" for n in names]
    tavily_keys = [k.strip() for k in re.split(r"[,\s]+", os.environ.get("TAVILY_API_KEY", "")
                                                 or os.environ.get("TAVILY_API_KEYS", "")) if k.strip()]
    known = {v["fonte"]["url"] for v in base["vinculos"]} | {
        c["fonte"]["url"] for c in base["empresas"] if c.get("fonte")}
    seen: dict[str, dict] = {}
    for q in queries:
        results = None
        for attempt in range(3):
            try:
                results = search_tavily(q, tavily_keys[0]) if tavily_keys else search_google_news(q)
                break
            except urllib.error.HTTPError as e:
                if e.code != 429 or attempt == 2:
                    print(f"  busca falhou ({q}): HTTP {e.code}")
                    break
                time.sleep(15 * (attempt + 1))  # limite de requisições: espera e tenta de novo
            except Exception as e:  # noqa: BLE001 - uma busca que falha não derruba as outras
                print(f"  busca falhou ({q}): {str(e)[:120]}")
                break
        if results is None:
            continue
        for r in results:
            if r["url"].startswith("https://") and r["url"] not in known and r["url"] not in seen and r["title"]:
                seen[r["url"]] = r
        time.sleep(3)
    news = sorted(seen.values(), key=lambda r: r["date"] or "", reverse=True)[:MAX_NEWS]
    print(f"{len(news)} notícias novas ({'Tavily' if tavily_keys else 'Google News'})")
    return news


# ----------------------------------------------------------------------------- IA

SYSTEM = """Você ajuda a manter uma base de vínculos entre empresas e terras raras no BRASIL.
Recebe a base atual e uma lista numerada de notícias. Responda SOMENTE com JSON.

Regras:
- Use apenas o que está escrito nas notícias. Não use conhecimento próprio. Na dúvida, não sugira.
- Só vale vínculo com o Brasil: mina, projeto, processamento ou uso de terras raras no país, ou empresa listada na B3.
- Tipos: "produz" (mina em operação vendendo), "projeto" (pesquisa ou mina em implantação),
  "processa" (separação, refino, ligas ou ímãs), "usa" (compra o material ou componentes feitos com ele).
- Mineradora que assina contrato de VENDA ou fornecimento (offtake) continua "projeto" ou "produz": NUNCA "usa".
  "usa" é só para quem COMPRA para fabricar (motores, turbinas, eletrônicos).
- Notícia sobre empresa que JÁ ESTÁ na base (licença, autuação, venda da empresa, financiamento, contrato,
  início de produção, disputa judicial) vira "novo_estagio", com o estágio atualizado em uma frase.
- Números (toneladas, valores, datas) só se estiverem escritos na notícia; na dúvida, omita o número.
- Elementos: só símbolos da lista dada. Se a notícia não diz quais, use [].
- Não repita vínculo que já está na base (mesma empresa e mesmo tipo), a não ser para mudar o estágio do projeto.
- "detalhe": 1 a 2 frases em português do Brasil, factuais, sem recomendação de investimento.
- Cada sugestão aponta o número da notícia que a sustenta ("noticia").

Formato:
{"sugestoes": [
  {"acao": "novo_vinculo", "empresa": "<id existente ou null>",
   "nova_empresa": null | {"id": "kebab-case", "nome": "...", "ticker": null | "XXXX3", "bolsa": "B3" | "Exterior" | "Fechada",
                           "naB3": true|false, "projeto": null | {"nome": "...", "local": "Cidade (UF)", "estagio": "..."}, "resumo": "..."},
   "elementos": ["Nd"], "tipo": "projeto", "detalhe": "...", "noticia": 3},
  {"acao": "novo_estagio", "empresa": "<id existente>", "estagio": "...", "noticia": 5},
  {"acao": "revogar", "empresa": "<id existente>", "tipo": "projeto", "motivo": "...", "noticia": 7}
]}
Sem novidade relevante: {"sugestoes": []}."""


def ask_ai(base: dict, news: list[dict], symbols: set[str]) -> list[dict]:
    client = OpenAI(api_key=os.environ["GROQ_API_KEY"], base_url="https://api.groq.com/openai/v1",
                    timeout=120, max_retries=0)
    compact = {
        "elementos_validos": sorted(symbols),
        "empresas": [{"id": c["id"], "nome": c["nome"], "ticker": c.get("ticker"), "bolsa": c["bolsa"],
                      "projeto": c.get("projeto")} for c in base["empresas"]],
        "vinculos": [{"empresa": v["empresa"], "tipo": v["tipo"], "elementos": v["elementos"]}
                     for v in base["vinculos"] if not v.get("revogadoEm")],
    }
    listing = "\n".join(f"[{i}] {n['date'] or 's/ data'} · {n['title']}\n    {n['snippet']}" for i, n in enumerate(news))
    prompt = f"Base atual:\n{json.dumps(compact, ensure_ascii=False)}\n\nNotícias:\n{listing}"
    for model in MODELS:
        for _ in range(3):
            try:
                resp = client.chat.completions.create(
                    model=model,
                    messages=[{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}],
                    response_format={"type": "json_object"},
                    temperature=0.1,
                    max_completion_tokens=4000,
                    extra_body={"reasoning_effort": "low"},
                )
                data = json.loads(resp.choices[0].message.content)
                print(f"IA: {model}")
                return data.get("sugestoes") or []
            except RateLimitError as e:
                wait = float(e.response.headers.get("retry-after", 20)) if e.response is not None else 20
                print(f"  limite da Groq em {model}; aguardando {wait:.0f}s…")
                time.sleep(min(wait, 60) + 1)
            except (APIStatusError, json.JSONDecodeError) as e:
                print(f"  erro em {model}: {str(e)[:160]}")
                break
    raise RuntimeError("Nenhum modelo da Groq respondeu.")


# ----------------------------------------------------------------------------- aplicar

def apply(base: dict, suggestions: list[dict], news: list[dict], symbols: set[str]) -> list[str]:
    """Aplica as sugestões válidas na base. Devolve as linhas do texto do PR."""
    today = dt.date.today().isoformat()
    ids = {c["id"]: c for c in base["empresas"]}
    lines: list[str] = []

    def source_of(s: dict) -> dict | None:
        i = s.get("noticia")
        if not isinstance(i, int) or not 0 <= i < len(news):
            return None
        n = news[i]
        return {"url": n["url"], "titulo": n["title"][:200], "data": n["date"] or today}

    for s in suggestions:
        fonte = source_of(s)
        if not fonte:
            print(f"  descartada (sem notícia válida): {str(s)[:120]}")
            continue
        acao = s.get("acao")
        ref = f"[{fonte['titulo']}]({fonte['url']}) ({fonte['data']})"
        if fonte["url"].startswith("https://news.google.com/"):
            ref += " (link do Google News: abra no navegador e, se confirmar, troque pelo link do artigo)"

        if acao == "novo_vinculo":
            emp = s.get("empresa")
            nova = s.get("nova_empresa")
            if emp not in ids:
                if not isinstance(nova, dict) or not nova.get("nome") or not nova.get("resumo"):
                    print(f"  descartada (empresa inválida): {str(s)[:120]}")
                    continue
                emp = re.sub(r"[^a-z0-9-]", "", (nova.get("id") or nova["nome"]).lower().replace(" ", "-"))[:40]
                if not emp or emp in ids:
                    print(f"  descartada (id de empresa inválido ou repetido): {emp}")
                    continue
                na_b3 = bool(nova.get("naB3")) and bool(nova.get("ticker"))
                company = {"id": emp, "nome": nova["nome"], "ticker": nova.get("ticker") or None,
                           "bolsa": "B3" if na_b3 else (nova.get("bolsa") or "Exterior"), "naB3": na_b3,
                           "projeto": nova.get("projeto") if isinstance(nova.get("projeto"), dict) else None,
                           "resumo": nova["resumo"]}
                base["empresas"].append(company)
                ids[emp] = company
                lines.append(f"- **Empresa nova:** {company['nome']} ({company['bolsa']}). Fonte: {ref}")
            tipo = s.get("tipo")
            elementos = [e for e in (s.get("elementos") or []) if e in symbols]
            if tipo not in TYPES or not (s.get("detalhe") or "").strip():
                print(f"  descartada (tipo/detalhe inválido): {str(s)[:120]}")
                continue
            if tipo == "usa" and ids[emp].get("projeto"):
                print(f"  descartada (mineradora com projeto não vira 'usa'): {emp}")
                continue
            dup = any(v["empresa"] == emp and v["tipo"] == tipo and not v.get("revogadoEm")
                      and set(v["elementos"]) >= set(elementos) for v in base["vinculos"])
            if dup:
                print(f"  descartada (já existe): {emp} {tipo} {elementos}")
                continue
            base["vinculos"].append({"empresa": emp, "elementos": elementos, "tipo": tipo,
                                     "detalhe": s["detalhe"].strip(), "fonte": fonte,
                                     "conferido": False, "verificadoEm": today})
            el = " · ".join(elementos) or "elementos não detalhados"
            lines.append(f"- **Vínculo novo:** {ids[emp]['nome']}, {tipo}, {el}. {s['detalhe'].strip()} Fonte: {ref}")

        elif acao == "novo_estagio":
            c = ids.get(s.get("empresa"))
            est = (s.get("estagio") or "").strip()
            if not c or not c.get("projeto") or not est or est == c["projeto"].get("estagio"):
                continue
            old = c["projeto"].get("estagio")
            c["projeto"]["estagio"] = est
            c["fonte"] = fonte
            lines.append(f"- **Estágio:** {c['nome']}: \"{old}\" → \"{est}\". Fonte: {ref}")

        elif acao == "revogar":
            emp, tipo = s.get("empresa"), s.get("tipo")
            hits = [v for v in base["vinculos"] if v["empresa"] == emp and v["tipo"] == tipo and not v.get("revogadoEm")]
            if not hits or not (s.get("motivo") or "").strip():
                continue
            for v in hits:
                v["revogadoEm"] = today
                v["motivoRevogacao"] = s["motivo"].strip()
            lines.append(f"- **Revogar:** {ids[emp]['nome']}, {tipo}. Motivo: {s['motivo'].strip()} Fonte: {ref}")
    return lines


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pr-body", help="arquivo onde gravar o texto do Pull Request")
    args = ap.parse_args()

    os.environ["GROQ_API_KEY"] = os.environ.get("GROQ_API_KEY", "").strip()
    if not os.environ["GROQ_API_KEY"]:
        print("ERRO: defina a variável GROQ_API_KEY", file=sys.stderr)
        return 1

    base = load_base()
    symbols = element_symbols()
    news = gather_news(base)
    if not news:
        print("Sem notícias novas.")
        return 0
    suggestions = ask_ai(base, news, symbols)
    lines = apply(base, suggestions, news, symbols)
    if not lines:
        print("Nenhuma sugestão válida.")
        return 0

    save_base(base)
    print(f"{len(lines)} sugestões gravadas em {BASE_FILE.relative_to(ROOT)}")
    if args.pr_body:
        Path(args.pr_body).write_text("\n".join([
            "Sugestões da busca semanal de terras raras. **Nada vai para o ar sem o merge.**",
            "",
            "Antes de aprovar, abra cada fonte e confira. Se a fonte confirmar, troque `\"conferido\": false` por `true`",
            "no vínculo. Se não confirmar, apague a sugestão neste branch ou feche o PR.",
            "",
            *lines,
            "",
            f"Notícias lidas: {len(news)} (últimos {DAYS} dias). Gerado por `b3/rare_earths_watch.py`.",
        ]) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
