"""
Fatos relevantes e comunicados da CVM das ações da carteira e do swing, com resumo da IA.

Fonte oficial e gratuita: CVM Dados Abertos.
  - IPE (ipe_cia_aberta_AAAA.zip): todos os documentos eventuais das companhias
    abertas (fato relevante, comunicado ao mercado, aviso aos acionistas...), com o
    link do PDF. A CVM atualiza o arquivo uma vez por dia (de madrugada).
  - FCA (fca_cia_aberta_AAAA.zip): liga o CNPJ da companhia ao código de negociação.

Passos:
  1. ações a acompanhar: códigos com posição aberta em portfolio_trades (só o código,
     nenhum dado do usuário sai do banco) + as indicações da última varredura do swing;
  2. código → CNPJ pela FCA (mesmo prefixo vale: PETR3 e PETR4 são a Petrobras);
  3. documentos dessas companhias entregues nos últimos 7 dias, nas categorias abaixo;
  4. grava em cvm_documents (só insere; nada é apagado);
  5. resume os documentos novos: baixa o PDF, extrai o texto (pypdf) e pede à Groq
     3 a 5 frases em pt-BR, sem recomendação. PDF escaneado ou erro: fica só o link.

Uso:
    DATABASE_URL=... GROQ_API_KEY=... python b3/cvm_documents.py [--dry-run] [--days N] [CODIGO ...]
"""
from __future__ import annotations

import csv
import html
import io
import json
import os
import re
import sys
import time
import urllib.request
import zipfile
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_FILE = ROOT / "db" / "schema.sql"
BASE = "https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC"
CATEGORIES = {"Fato Relevante", "Comunicado ao Mercado", "Aviso aos Acionistas", "Relatório Proventos"}
MAX_SUMMARIES = int(os.environ.get("CVM_MAX_SUMMARIES", 30))
MAX_PDF_BYTES = 10 * 1024 * 1024
MAX_PAGES = 20
MAX_CHARS = 14000
MODELS = [m.strip() for m in os.environ.get(
    "GROQ_MODELS", "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",") if m.strip()]
UA = {"User-Agent": "Mozilla/5.0 (appdeacoes-cvm/1.0)"}

SYSTEM = (
    "Você resume documentos que companhias abertas brasileiras enviam à CVM (fato relevante, comunicado ao "
    "mercado, aviso aos acionistas). Escreva em português do Brasil, 3 a 5 frases curtas e objetivas: o que "
    "aconteceu, os números e datas citados (valores, proventos, data com, data de pagamento) e o que muda para "
    "o acionista. Use SOMENTE o texto recebido; se algo não estiver no texto, não diga. Não recomende comprar "
    'nem vender e não faça previsões. Responda em JSON: {"resumo": "..."}'
)


# ----------------------------------------------------------------------------- download

def _clean(v: str | None) -> str | None:
    """Assunto vem às vezes com entidades HTML duplas ("D&ampapos;Oeste")."""
    s = (v or "").strip()
    for _ in range(3):
        s = html.unescape(s.replace("&ampapos", "&apos;").replace("&amp;", "&"))
    return re.sub(r"\s+", " ", s).strip() or None


def _get(url: str, timeout: int = 120, limit: int | None = None) -> bytes:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read(limit + 1 if limit else -1)
    if limit and len(data) > limit:
        raise RuntimeError("arquivo grande demais")
    return data


def _csv_rows(zip_bytes: bytes, name_contains: str) -> list[dict]:
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
        name = next((n for n in z.namelist() if name_contains in n), None)
        if not name:
            return []
        text = z.read(name).decode("latin-1")
    return list(csv.DictReader(io.StringIO(text), delimiter=";"))


def _zip(kind: str, year: int) -> bytes | None:
    try:
        return _get(f"{BASE}/{kind}/DADOS/{kind.lower()}_cia_aberta_{year}.zip")
    except Exception as e:  # noqa: BLE001 - ano sem arquivo (ex.: janeiro) não derruba
        print(f"  {kind} {year}: indisponível ({str(e)[:80]})")
        return None


def ticker_map(years: list[int]) -> dict[str, tuple[str, str]]:
    """Código de negociação → (CNPJ, nome). O ano mais recente prevalece."""
    out: dict[str, tuple[str, str]] = {}
    for y in sorted(years):
        z = _zip("FCA", y)
        if not z:
            continue
        for r in _csv_rows(z, "valor_mobiliario"):
            code = (r.get("Codigo_Negociacao") or "").strip().upper()
            if re.fullmatch(r"[A-Z]{4}\d{1,2}", code) and not (r.get("Data_Fim_Negociacao") or "").strip():
                out[code] = (r["CNPJ_Companhia"].strip(), (r.get("Nome_Empresarial") or "").strip())
    return out


def resolve(codes: list[str], tmap: dict[str, tuple[str, str]]) -> dict[str, list[str]]:
    """CNPJ → códigos acompanhados. Código ausente na FCA usa outro do mesmo prefixo (PETR4 → PETR3)."""
    by_prefix: dict[str, str] = {}
    for c, (cnpj, _) in tmap.items():
        by_prefix.setdefault(c[:4], cnpj)
    out: dict[str, list[str]] = {}
    for c in codes:
        cnpj = tmap.get(c, (None,))[0] or by_prefix.get(c[:4])
        if cnpj:
            out.setdefault(cnpj, []).append(c)
        else:
            print(f"  {c}: sem CNPJ na FCA (FII, BDR ou código novo); ignorado")
    return out


def documents(years: list[int], cnpjs: set[str], since: date) -> list[dict]:
    docs = []
    for y in sorted(set(years)):
        z = _zip("IPE", y)
        if not z:
            continue
        for r in _csv_rows(z, "ipe_cia_aberta"):
            if r.get("Categoria", "").strip() not in CATEGORIES or r.get("CNPJ_Companhia", "").strip() not in cnpjs:
                continue
            try:
                entrega = date.fromisoformat(r["Data_Entrega"].strip())
            except ValueError:
                continue
            if entrega >= since and r.get("Protocolo_Entrega") and r.get("Link_Download"):
                docs.append(r)
    return docs


# ----------------------------------------------------------------------------- resumo

def pdf_text(url: str) -> str | None:
    try:
        data = _get(url, timeout=60, limit=MAX_PDF_BYTES)
    except Exception as e:  # noqa: BLE001
        print(f"    PDF não baixou: {str(e)[:100]}")
        return None
    if not data.startswith(b"%PDF"):
        print("    o link não devolveu um PDF")
        return None
    from pypdf import PdfReader

    try:
        reader = PdfReader(io.BytesIO(data))
        parts = []
        for page in reader.pages[:MAX_PAGES]:
            parts.append(page.extract_text() or "")
            if sum(len(p) for p in parts) > MAX_CHARS:
                break
    except Exception as e:  # noqa: BLE001
        print(f"    PDF ilegível: {str(e)[:100]}")
        return None
    text = re.sub(r"[ \t]+", " ", "\n".join(parts)).strip()
    return text[:MAX_CHARS] if len(text) > 200 else None  # menos que isso: provavelmente escaneado


def summarize(client, doc: dict, text: str) -> tuple[str | None, str | None]:
    from openai import APIStatusError, RateLimitError

    prompt = (
        f"Companhia: {doc['empresa']} ({', '.join(doc['codigos'])}). Categoria: {doc['categoria']}. "
        f"Assunto informado à CVM: {doc['assunto'] or 'n/d'}. Entregue em {doc['data_entrega']}.\n\n"
        f"Texto do documento:\n{text}"
    )
    for model in MODELS:
        for _ in range(3):
            try:
                resp = client.chat.completions.create(
                    model=model,
                    messages=[{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}],
                    response_format={"type": "json_object"},
                    temperature=0.1,
                    max_completion_tokens=1200,
                    extra_body={"reasoning_effort": "low"},
                )
                txt = (json.loads(resp.choices[0].message.content).get("resumo") or "").strip()
                return (txt[:1500], model) if txt else (None, None)
            except RateLimitError as e:
                wait = float(e.response.headers.get("retry-after", 20)) if e.response is not None else 20
                print(f"    limite da Groq em {model}; aguardando {wait:.0f}s…")
                time.sleep(min(wait, 60) + 1)
            except (APIStatusError, json.JSONDecodeError) as e:
                print(f"    erro em {model}: {str(e)[:160]}")
                break
    return None, None


# ----------------------------------------------------------------------------- principal

def tracked_codes(cur) -> list[str]:
    cur.execute(
        """SELECT code FROM portfolio_trades WHERE revoked_at IS NULL GROUP BY code
           HAVING sum(CASE WHEN side = 'compra' THEN qty ELSE -qty END) > 0"""
    )
    codes = {r[0] for r in cur.fetchall()}
    cur.execute(
        """SELECT code FROM swing_picks
           WHERE run_id = (SELECT id FROM swing_runs ORDER BY created_at DESC LIMIT 1)"""
    )
    codes |= {r[0] for r in cur.fetchall()}
    return sorted(codes)


def main() -> int:
    args = [a for a in sys.argv[1:]]
    dry = "--dry-run" in args
    days = 7
    if "--days" in args:
        days = int(args[args.index("--days") + 1])
    forced = [a.upper() for a in args if re.fullmatch(r"[A-Za-z]{4}\d{1,2}", a)]

    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        print("ERRO: defina a variável DATABASE_URL", file=sys.stderr)
        return 1
    import psycopg

    today = date.today()
    years = [today.year] if today.month > 1 else [today.year - 1, today.year]
    with psycopg.connect(url) as conn, conn.cursor() as cur:
        if not dry:
            cur.execute(SCHEMA_FILE.read_text(encoding="utf-8"))
            conn.commit()
        codes = forced or tracked_codes(cur)
        print(f"[cvm] {len(codes)} ações acompanhadas: {', '.join(codes)}")
        if not codes:
            return 0
        tmap = ticker_map([today.year - 1, today.year])
        by_cnpj = resolve(codes, tmap)
        names = {cnpj: name for _, (cnpj, name) in tmap.items()}
        raw = documents(years, set(by_cnpj), today - timedelta(days=days))
        docs = []
        for r in raw:
            cnpj = r["CNPJ_Companhia"].strip()
            docs.append({
                "protocolo": r["Protocolo_Entrega"].strip(),
                "versao": int(r.get("Versao") or 1),
                "cnpj": cnpj,
                "empresa": (r.get("Nome_Companhia") or names.get(cnpj) or "").strip(),
                "codigos": by_cnpj[cnpj],
                "categoria": r["Categoria"].strip(),
                "tipo": (r.get("Tipo") or "").strip() or None,
                "especie": (r.get("Especie") or "").strip() or None,
                "assunto": _clean(r.get("Assunto")),
                "data_referencia": (r.get("Data_Referencia") or "").strip() or None,
                "data_entrega": r["Data_Entrega"].strip(),
                "link": r["Link_Download"].strip(),
            })
        print(f"[cvm] {len(docs)} documentos nos últimos {days} dias")
        for d in sorted(docs, key=lambda x: x["data_entrega"], reverse=True)[:10]:
            print(f"  {d['data_entrega']} {'/'.join(d['codigos'])} · {d['categoria']} · {(d['assunto'] or '')[:70]}")

        if dry:
            if docs and os.environ.get("GROQ_API_KEY"):
                d = sorted(docs, key=lambda x: x["data_entrega"], reverse=True)[0]
                text = pdf_text(d["link"])
                print(f"  exemplo: texto extraído {len(text) if text else 0} caracteres")
            return 0

        for d in docs:
            cur.execute(
                """INSERT INTO cvm_documents (protocolo, versao, cnpj, empresa, codigos, categoria, tipo, especie,
                       assunto, data_referencia, data_entrega, link)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                   ON CONFLICT (protocolo, versao) DO UPDATE SET codigos = EXCLUDED.codigos""",
                (d["protocolo"], d["versao"], d["cnpj"], d["empresa"], d["codigos"], d["categoria"], d["tipo"],
                 d["especie"], d["assunto"], d["data_referencia"], d["data_entrega"], d["link"]),
            )
        conn.commit()

        key = os.environ.get("GROQ_API_KEY", "").strip()
        if not key:
            print("[cvm] sem GROQ_API_KEY: documentos gravados sem resumo")
            return 0
        from openai import OpenAI

        client = OpenAI(api_key=key, base_url="https://api.groq.com/openai/v1", timeout=120, max_retries=0)
        cur.execute(
            """SELECT protocolo, versao, empresa, codigos, categoria, assunto, data_entrega::text, link
               FROM cvm_documents
               WHERE resumo IS NULL AND resumo_tentativas < 3 AND data_entrega >= %s
               ORDER BY data_entrega DESC LIMIT %s""",
            (today - timedelta(days=days), MAX_SUMMARIES),
        )
        pending = [dict(zip(("protocolo", "versao", "empresa", "codigos", "categoria", "assunto", "data_entrega", "link"), r))
                   for r in cur.fetchall()]
        ok = 0
        for i, d in enumerate(pending):
            text = pdf_text(d["link"])
            resumo, model = summarize(client, d, text) if text else (None, None)
            cur.execute(
                """UPDATE cvm_documents SET resumo = %s, resumo_model = %s,
                       resumido_em = CASE WHEN %s::text IS NULL THEN NULL ELSE now() END,
                       resumo_tentativas = resumo_tentativas + 1
                   WHERE protocolo = %s AND versao = %s""",
                (resumo, model, resumo, d["protocolo"], d["versao"]),
            )
            conn.commit()
            ok += bool(resumo)
            print(f"  [{i + 1}/{len(pending)}] {'/'.join(d['codigos'])} {d['categoria']}: {'resumo ok' if resumo else 'sem resumo'}")
            time.sleep(3)
        print(f"[cvm] {ok} resumos gravados")
    return 0


if __name__ == "__main__":
    sys.exit(main())
